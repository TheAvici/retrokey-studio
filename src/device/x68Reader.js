// X68'i OKUYAN tek yer. Kullanıcı onayıyla (2026-11-18, PROTOKOL §10–12).
//
// Gönderilebilenler YALNIZCA şunlar:
//  - `05` (READ_CONFIG) okuma paketleri, ayar bloğu (0x00–0x3F) içinde, veri alanı boş;
//  - `1A` pil sorgusu (uzunluk/ofset/veri sıfır).
// assertReadOnlyPacket bunun dışındaki her paketi reddeder.
// BEGIN/END, 06 yazma, feature report, firmware: bu dosyada YOK ve eklenmez.
// Yanıt gelmezse paket yeniden GÖNDERİLMEZ.
import { buildReadChunks, buildPacket, CMD, PACKET_LEN, HEADER_LEN, REPORT_ID, checksum16 } from './protocol/evision.js';
import { PARAMS_LEN, decodeParams, paramsToProfilePatch } from './protocol/x68Params.js';

export const X68_WIRED_PID = 0x5055;
export const X68_DONGLE_PID = 0x5088;
export const CONFIG_USAGE_PAGE = 0xff1c;
export const CONFIG_USAGE = 0x92;
const REPLY_TIMEOUT_MS = 2000;

/** İzin listesi: ayar bloğu içinde verisiz 05 okuma paketi ya da boş 1A pil sorgusu. */
export function assertReadOnlyPacket(p) {
  const base = p instanceof Uint8Array && p.length === PACKET_LEN && p[0] === REPORT_ID
    && p.subarray(HEADER_LEN).every((x) => x === 0)
    && (p[1] | (p[2] << 8)) === checksum16(p);
  const read05 = base && p[3] === CMD.READ_CONFIG && p[4] >= 1 && p[4] <= PACKET_LEN - HEADER_LEN
    && p[7] === 0 && (p[5] | (p[6] << 8)) + p[4] <= PARAMS_LEN;
  const battery = base && p[3] === CMD.GET_BATTERY && p[4] === 0 && p[5] === 0 && p[6] === 0 && p[7] === 0;
  if (!read05 && !battery) throw new Error('İzin verilmeyen paket: yalnızca 05 okuma ve 1A pil sorgusu gönderilebilir');
  return p;
}

/** Pil sorgusu paketi: 04 1A 00 1A 00 00 00 00 | 00×56. */
export const batteryPacket = () => assertReadOnlyPacket(buildPacket(CMD.GET_BATTERY));

/** Yanıt, gönderilen paketin ilk 8 baytını aynen yansıtıyor mu? (X68'de gözlenen davranış) */
export const isEchoReply = (packet, reply) => !!reply && reply.length >= HEADER_LEN + packet[4]
  && packet.subarray(0, HEADER_LEN).every((b, i) => reply[i] === b);

/** Yapılandırma kanalı MI_01 Col04 (0xFF1C/0x92): önce kablolu, yoksa 2.4G alıcı. */
export function findConfigInterface(devices) {
  const pick = (pid) => devices.find((d) => d.vendorId === 0x320f && d.productId === pid
    && d.usagePage === CONFIG_USAGE_PAGE && d.usage === CONFIG_USAGE);
  return pick(X68_WIRED_PID) || pick(X68_DONGLE_PID) || null;
}

const hex = (a) => Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(' ');
let busy = false;

/**
 * 64 baytlık ayar bloğunu okur (iki 05 paketi: 56 + 8).
 * @param {object} HID node-hid modülü (testte sahtesi verilir)
 * @param {{log?: (e:{dir:'in'|'out',text:string,bytes:number}) => void}} [opts]
 */
export async function readX68Params(HID, { log = () => {} } = {}) {
  if (busy) throw new Error('Okuma zaten sürüyor');
  busy = true; // ilk await'ten ÖNCE: iki okuma aynı anda başlayamasın
  let h;
  try {
    const dev = findConfigInterface(await HID.devicesAsync());
    if (!dev) throw new Error('X68 bulunamadı. Klavyeyi kabloyla ya da 2.4G alıcıyla bağlayın.');
    const packets = buildReadChunks(CMD.READ_CONFIG, PARAMS_LEN, 0).map(assertReadOnlyPacket);
    h = await HID.HIDAsync.open(dev.path);
    for (let i = 0; i < 8; i++) { const r = await h.read(15); if (!r || !r.length) break; } // eski raporları boşalt
    const block = [];
    for (const p of packets) {
      log({ dir: 'out', text: `05 OKU ${p[4]} bayt @0x${p[5].toString(16).padStart(2, '0')} · ${hex(p.subarray(0, 8))}`, bytes: PACKET_LEN });
      await h.write(Array.from(p));
      const t0 = Date.now();
      let reply = null;
      while (Date.now() - t0 < REPLY_TIMEOUT_MS) {
        const r = await h.read(200);
        if (r && isEchoReply(p, r)) { reply = r; break; }
      }
      if (!reply) throw new Error('Klavyeden yanıt gelmedi (paket yeniden gönderilmedi)');
      const data = Array.from(reply.subarray(HEADER_LEN, HEADER_LEN + p[4]));
      log({ dir: 'in', text: `05 YANIT ${hex(data.slice(0, 12))}${data.length > 12 ? ' …' : ''}`, bytes: reply.length });
      block.push(...data);
    }
    const decoded = decodeParams(block);
    // Pil (isteğe bağlı): yanıt gelmezse okuma yine başarılı sayılır, paket yeniden gönderilmez.
    let battery = null;
    const bp = batteryPacket();
    log({ dir: 'out', text: `1A PİL · ${hex(bp.subarray(0, 8))}`, bytes: PACKET_LEN });
    await h.write(Array.from(bp));
    const t1 = Date.now();
    while (Date.now() - t1 < 1000) {
      const r = await h.read(200);
      if (r && isEchoReply(bp, r)) {
        if (r[HEADER_LEN] <= 100) battery = { level: r[HEADER_LEN], flag: r[HEADER_LEN + 1] };
        log({ dir: 'in', text: `1A YANIT ${hex(r.subarray(HEADER_LEN, HEADER_LEN + 4))}`, bytes: r.length });
        break;
      }
    }
    const mode = dev.productId === X68_WIRED_PID ? 'kablolu' : '2.4G';
    return { time: Date.now(), product: dev.product || 'X68', mode, battery, decoded, patch: paramsToProfilePatch(decoded) };
  } finally {
    busy = false;
    try { await h?.close(); } catch { /* yoksay */ }
  }
}

/**
 * Yalnızca pil yüzdesini okur (tek 1A sorgusu). Yanıt gelmezse null döner; tekrar göndermez.
 * @returns {Promise<{level:number, flag:number, mode:string, time:number}|null>}
 */
export async function readX68Battery(HID, { log = () => {} } = {}) {
  if (busy) throw new Error('Okuma zaten sürüyor');
  busy = true; // ilk await'ten ÖNCE
  let h;
  try {
    const dev = findConfigInterface(await HID.devicesAsync());
    if (!dev) throw new Error('X68 bulunamadı. Klavyeyi kabloyla ya da 2.4G alıcıyla bağlayın.');
    const bp = batteryPacket();
    h = await HID.HIDAsync.open(dev.path);
    for (let i = 0; i < 8; i++) { const r = await h.read(15); if (!r || !r.length) break; }
    log({ dir: 'out', text: `1A PİL · ${hex(bp.subarray(0, 8))}`, bytes: PACKET_LEN });
    await h.write(Array.from(bp));
    const t0 = Date.now();
    while (Date.now() - t0 < 1000) {
      const r = await h.read(200);
      if (r && isEchoReply(bp, r)) {
        log({ dir: 'in', text: `1A YANIT ${hex(r.subarray(HEADER_LEN, HEADER_LEN + 4))}`, bytes: r.length });
        if (r[HEADER_LEN] > 100) return null;
        return { level: r[HEADER_LEN], flag: r[HEADER_LEN + 1], mode: dev.productId === X68_WIRED_PID ? 'kablolu' : '2.4G', time: Date.now() };
      }
    }
    return null; // klavye kapalı ya da uykuda olabilir (alıcı takılı ama klavye yanıt vermiyor)
  } finally {
    busy = false;
    try { await h?.close(); } catch { /* yoksay */ }
  }
}
