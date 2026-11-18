// X68 AYAR BLOĞU YAZICISI — uygulamanın klavyeye YAZAN tek yeri.
// =============================================================================
//  Kullanıcı onayı (2026-11-19): ayar bloğu yazmaları serbest; riskli komutlar ayrıca sorulur.
//  Bu dosya YALNIZCA şu paketleri gönderebilir (assertSettingsWritePacket):
//    01 BAŞLA (boş), 06 AYAR YAZ (0x00–0x3F içinde), 02 BİTİR (boş).
//  Tuş tablosu (09/27), makro (15), tuş renkleri (0B), ekran/flash (21), fabrika ayarı, firmware: YOK.
//  Yalnızca KABLOLU bağlantıda çalışır (alıcıdan okunan blok eksik olduğu için 2.4G'de yazılmaz).
//  Akış: iki okuma (aynı olmalı) → hedef blok (yalnızca değişen alanlar) → yaz → geri oku → doğrula.
// =============================================================================
import { buildReadChunks, CMD, PACKET_LEN, HEADER_LEN, REPORT_ID, checksum16 } from './protocol/evision.js';
import { PARAMS_LEN } from './protocol/x68Params.js';
import { applyLighting, applySettings, applyClock, diffBlocks, planBlockWrite } from './protocol/x68Write.js';
import { assertReadOnlyPacket, isEchoReply, findConfigInterface, X68_WIRED_PID, tryLockDevice, unlockDevice } from './x68Reader.js';

const REPLY_TIMEOUT_MS = 2000;
/** Firmware'in RTC bayrağı: yazmadan sonra kendiliğinden değişebilir, doğrulamada yok sayılır. */
const IGNORE_ON_VERIFY = new Set([0x29]);

/** İzin listesi: boş 01/02 ya da blok içinde 06. */
export function assertSettingsWritePacket(p) {
  const base = p instanceof Uint8Array && p.length === PACKET_LEN && p[0] === REPORT_ID && (p[1] | (p[2] << 8)) === checksum16(p);
  const empty = base && p.subarray(4).every((x) => x === 0);
  const session = empty && (p[3] === CMD.BEGIN || p[3] === CMD.END);
  const len = p[4], off = p[5] | (p[6] << 8);
  const write06 = base && p[3] === CMD.WRITE_CONFIG && len >= 1 && len <= PACKET_LEN - HEADER_LEN && p[7] === 0
    && off + len <= PARAMS_LEN && p.subarray(HEADER_LEN + len).every((x) => x === 0);
  if (!session && !write06) throw new Error('İzin verilmeyen yazma paketi: yalnızca ayar bloğu (01/06/02) yazılabilir');
  return p;
}

const hex = (a) => Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(' ');

async function exchange(h, p, log, label) {
  log({ dir: 'out', text: `${label} · ${hex(p.subarray(0, 8))}`, bytes: PACKET_LEN });
  await h.write(Array.from(p));
  const t0 = Date.now();
  while (Date.now() - t0 < REPLY_TIMEOUT_MS) {
    const r = await h.read(200);
    if (r && isEchoReply(p, r)) { log({ dir: 'in', text: `${label} onaylandı`, bytes: r.length }); return true; }
  }
  log({ dir: 'in', text: `${label} yanıt yok (yeniden gönderilmedi)`, bytes: 0 });
  return false;
}

async function readBlock(h) {
  const out = [];
  for (const p of buildReadChunks(CMD.READ_CONFIG, PARAMS_LEN, 0).map(assertReadOnlyPacket)) {
    await h.write(Array.from(p));
    const t0 = Date.now();
    let reply = null;
    while (Date.now() - t0 < REPLY_TIMEOUT_MS) {
      const r = await h.read(200);
      if (r && isEchoReply(p, r)) { reply = r; break; }
    }
    if (!reply) throw new Error('Klavyeden yanıt gelmedi (okuma)');
    out.push(...reply.subarray(HEADER_LEN, HEADER_LEN + p[4]));
  }
  return Uint8Array.from(out);
}

/**
 * Profilin ışık ve klavye ayarlarını X68'e yazar (yalnızca değişen baytlar).
 * @param {object} HID node-hid
 * @param {{lighting?:object, settings?:object, block?:ArrayLike<number>}} what
 *   lighting/settings verilirse okunan bloğa uygulanır; block verilirse (yedekten geri yükleme) o yazılır
 *   (upto verilirse yalnızca ilk `upto` bayt).
 * @param {{log?:Function, onBackup?:(before:Uint8Array)=>Promise<void>|void}} [opts]
 * @returns {Promise<{changed:boolean, diff:object[], before:string, after:string, verified:boolean}>}
 */
export async function writeX68Settings(HID, what, { log = () => {}, onBackup } = {}) {
  if (!tryLockDevice()) throw new Error('Klavyeyle başka bir işlem sürüyor');
  let h;
  try {
    const devices = await HID.devicesAsync();
    const dev = findConfigInterface(devices);
    if (!dev || dev.productId !== X68_WIRED_PID) {
      throw new Error('Klavyeye yazmak için kabloyla bağlayın (2.4G üzerinden yazma kapalı).');
    }
    h = await HID.HIDAsync.open(dev.path);
    for (let i = 0; i < 8; i++) { const r = await h.read(15); if (!r || !r.length) break; }

    // 1) iki okuma aynı olmalı
    const b1 = await readBlock(h);
    const b2 = await readBlock(h);
    if (hex(b1) !== hex(b2)) throw new Error('Klavyeden iki okuma farklı geldi; yazma yapılmadı.');

    // 2) hedef blok
    let target;
    if (what.block) {
      const src = Uint8Array.from(what.block);
      if (src.length !== PARAMS_LEN) throw new Error('Geri yüklenecek blok 64 bayt olmalı');
      // upto < 64: yalnızca baştaki alanlar geri yüklenir (2.4G yedeklerinde 0x20–0x3F eksik gelir)
      const upto = Math.max(1, Math.min(PARAMS_LEN, what.upto ?? PARAMS_LEN));
      target = Uint8Array.from(b1);
      target.set(src.subarray(0, upto), 0);
    } else {
      target = b1;
      if (what.lighting) target = applyLighting(target, what.lighting);
      if (what.settings) target = applySettings(target, what.settings);
      if (what.clock) {
        const now = typeof what.clock === 'function' ? what.clock : () => new Date();
        target = applyClock(target, now());
        // Firmware saati yalnızca saniye ya da dakika değişince yazar: aynıysa bir saniye bekle
        if (target[0x23] === b1[0x23] && target[0x24] === b1[0x24]) {
          await new Promise((r) => setTimeout(r, 1100));
          target = applyClock(target, now());
        }
      }
    }
    const diff = diffBlocks(b1, target);
    if (!diff.length) return { changed: false, diff, before: hex(b1), after: hex(b1), verified: true };

    // 3) yedek (çağıran kaydeder) ve paketlerin denetimi
    await onBackup?.(b1);
    const packets = planBlockWrite(target).map(assertSettingsWritePacket);
    const [begin, w1, w2, end] = packets;
    if (packets.length !== 4 || begin[3] !== CMD.BEGIN || end[3] !== CMD.END) throw new Error('Beklenmeyen paket planı');

    // 4) yaz: BAŞLA → AYAR × 2 → BİTİR (BAŞLA onaylandıysa BİTİR her durumda bir kez gönderilir)
    let ok = await exchange(h, begin, log, '01 BAŞLA');
    if (ok) {
      for (const [p, label] of [[w1, '06 AYAR YAZ 56 @0x00'], [w2, '06 AYAR YAZ 8 @0x38']]) {
        if (!(await exchange(h, p, log, label))) { ok = false; break; }
      }
      if (!(await exchange(h, end, log, '02 BİTİR'))) ok = false;
    }
    await new Promise((r) => setTimeout(r, 150));

    // 5) geri oku ve doğrula
    const after = await readBlock(h);
    const mismatch = diffBlocks(target, after).filter((d) => !IGNORE_ON_VERIFY.has(d.offset));
    const verified = ok && mismatch.length === 0;
    if (!verified) {
      throw Object.assign(new Error(`Yazma doğrulanamadı (${mismatch.length} bayt farklı). Yedek kaydedildi; Cihaz sayfasından geri dönebilirsiniz.`), { code: 'WRITE_VERIFY_FAILED' });
    }
    return { changed: true, diff, before: hex(b1), after: hex(after), verified };
  } finally {
    unlockDevice();
    try { await h?.close(); } catch { /* yoksay */ }
  }
}
