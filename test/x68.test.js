// X68 ayar bloğu çözümleyici ve salt-okuma okuyucusu. Gerçek cihaz AÇILMAZ; sahte HID kullanılır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeParams, paramsToProfilePatch } from '../src/device/protocol/x68Params.js';
import { readX68Params, readX68Battery, readX68KeyTable, assertReadOnlyPacket, isEchoReply } from '../src/device/x68Reader.js';
import { buildPacket, CMD } from '../src/device/protocol/evision.js';

// 2026-11-18'de gerçek X68'den okunan blok (docs/yedekler)
const REAL = '0001040200ffffffff0000000000000000000000ff00000000000000000000000000001605000318110064000000000000000000000000000000000000000000';
const realBytes = () => Uint8Array.from(Buffer.from(REAL, 'hex'));

test('x68: gerçek blok çözümlenir (dalga + çok renk + en yüksek parlaklık)', () => {
  const d = decodeParams(realBytes());
  assert.equal(d.hex, REAL);
  assert.equal(d.modeByte, 1);
  assert.equal(d.modeName, 'Akışı Takip Et');
  assert.equal(d.lightOn, true);
  assert.equal(d.nkro, true);
  assert.equal(d.sleepMinutes, null);
  assert.deepEqual(d.screen, { mode: 0, frames: 0, periodMs: 100 });
  assert.equal(d.effect, 'flow');
  assert.equal(d.multicolor, true);
  assert.equal(d.brightnessLevel, 4);
  assert.equal(d.speedLevel, 2);
  assert.equal(d.winLock, false);
  assert.equal(d.pollingRate, 1000);
  assert.deepEqual(d.clock, { second: 16, minute: 5, hour: 0, weekday: 3, day: 18, month: 11 });
  assert.throws(() => decodeParams(new Uint8Array(10)), RangeError);
  assert.deepEqual(d.verified.sort(), ['brightnessLevel', 'color', 'modeByte', 'multicolor', 'speedLevel', 'winLock']);
});

test('x68: 2.4G alıcıdan okunan blok (Sabit, #5E01D2)', () => {
  // 2026-11-18, VGN HUB'da mor sabit renk ayarlandıktan sonra alıcıdan okundu
  const hex = '00060401000' + '05e01d2' + '00'.repeat(11) + 'ff' + '00'.repeat(35) + 'ff'.repeat(8);
  const d = decodeParams(Uint8Array.from(Buffer.from(hex, 'hex')));
  assert.equal(d.modeName, 'Sürekli Açık');
  assert.equal(d.effect, 'static');
  assert.equal(d.multicolor, false);
  assert.equal(d.color, '#5e01d2');
  assert.equal(d.speedLevel, 3);
  assert.equal(paramsToProfilePatch(d).lighting.color, '#5e01d2');
});

test('x68: profile aktarım yaması', () => {
  const p = paramsToProfilePatch(decodeParams(realBytes()));
  assert.deepEqual(p.lighting, { effect: 'flow', brightness: 100, speed: 3, direction: 'right', multicolor: true });
  assert.deepEqual(p.settings, { winLock: false, pollingRate: 1000, nkro: true });
  const b = realBytes(); b[1] = 0x06; b[5] = 0; b[6] = 0x12; b[7] = 0x34; b[8] = 0x56;
  const s = paramsToProfilePatch(decodeParams(b));
  assert.equal(s.lighting.effect, 'static');
  assert.equal(s.lighting.color, '#123456');
});

test('x68: VGN HUB bayt haritası (kapalı, uyku, 6KRO, WASD, Mac)', () => {
  const b = realBytes();
  b[0x1c] = 1; b[0x0d] = 44; b[0x0e] = 1; b[0x14] = 0; b[0x13] = 1; b[0x1b] = 1; b[0x16] = 3;
  const d = decodeParams(b);
  assert.equal(d.lightOn, false);
  assert.equal(d.effect, 'off');
  assert.equal(d.sleepMinutes, 5);
  assert.equal(d.nkro, false);
  assert.equal(d.wasdSwap, true);
  assert.equal(d.macMode, true);
  assert.equal(d.pollingRate, 125);
  assert.deepEqual(paramsToProfilePatch(d).settings, { winLock: false, pollingRate: 125, nkro: false, sleepMinutes: 5 });
  const off = realBytes(); off[1] = 0x14;
  assert.equal(decodeParams(off).modeName, 'Kapalı');
  const never = realBytes(); never[0x0d] = 0xff; never[0x0e] = 0xff;
  assert.equal(decodeParams(never).sleepMinutes, 0);
});

test('x68: izin listesi yalnızca blok içi 05 okumalarını kabul eder', () => {
  assertReadOnlyPacket(buildPacket(CMD.READ_CONFIG, { length: 56 }));
  assertReadOnlyPacket(buildPacket(CMD.READ_CONFIG, { offset: 56, length: 8 }));
  assert.equal(Array.from(assertReadOnlyPacket(buildPacket(CMD.GET_BATTERY)).subarray(0, 8)).map((b) => b.toString(16).padStart(2, '0')).join(' '), '04 1a 00 1a 00 00 00 00');
  const bad = [
    buildPacket(CMD.WRITE_CONFIG, { data: [1, 2, 3] }),
    buildPacket(CMD.BEGIN),
    buildPacket(CMD.END),
    buildPacket(CMD.READ_INFO, { length: 34 }),
    buildPacket(CMD.READ_CONFIG, { offset: 60, length: 8 }), // blok dışına taşar
    buildPacket(CMD.READ_CONFIG, { length: 0 }),
    buildPacket(CMD.GET_BATTERY, { length: 1 }),
    buildPacket(CMD.GET_BATTERY, { data: [1] }),
  ];
  for (const p of bad) assert.throws(() => assertReadOnlyPacket(p), /İzin verilmeyen/);
  const tampered = buildPacket(CMD.READ_CONFIG, { length: 8 }); tampered[20] = 1;
  assert.throws(() => assertReadOnlyPacket(tampered), /İzin verilmeyen/);
});

function fakeHid({ reply = true } = {}) {
  const written = [];
  const queue = [];
  const block = realBytes();
  const dev = {
    async read() { return queue.shift(); },
    async write(arr) {
      const p = Uint8Array.from(arr);
      written.push(p);
      if (!reply) return arr.length;
      const r = Buffer.alloc(64);
      r.set(p.subarray(0, 8));
      if (p[3] === 0x1a) { r[8] = 87; r[9] = 1; } else r.set(block.subarray(p[5], p[5] + p[4]), 8);
      queue.push(r);
      return arr.length;
    },
    async close() { dev.closed = true; },
  };
  return {
    written, dev,
    devicesAsync: async () => [
      { vendorId: 0x320f, productId: 0x5055, usagePage: 0x0c, usage: 1, path: 'col03' },
      { vendorId: 0x320f, productId: 0x5055, usagePage: 0xff1c, usage: 0x92, path: 'col04', product: 'SUBOR X68' },
    ],
    HIDAsync: { open: async (path) => { assert.equal(path, 'col04'); return dev; } },
  };
}

test('x68: okuyucu tam iki 05 paketi gönderir ve bloğu birleştirir', async () => {
  const hid = fakeHid();
  const logs = [];
  const res = await readX68Params(hid, { log: (e) => logs.push(e) });
  assert.equal(hid.written.length, 3);
  assert.deepEqual(hid.written.map((p) => [p[3], p[4], p[5]]), [[5, 56, 0], [5, 8, 56], [0x1a, 0, 0]]);
  assert.deepEqual(res.battery, { level: 87, flag: 1 });
  assert.equal(res.decoded.hex, REAL);
  assert.equal(res.patch.lighting.effect, 'flow');
  assert.equal(hid.dev.closed, true);
  assert.equal(logs.filter((l) => l.dir === 'out').length, 3);
});

test('x68: yanıt yoksa yeniden göndermez ve hata verir', async () => {
  const hid = fakeHid({ reply: false });
  await assert.rejects(readX68Params(hid), /yanıt gelmedi/);
  assert.equal(hid.written.length, 1);
  assert.equal(hid.dev.closed, true);
});

test('x68: kablolu X68 yoksa hiçbir şey açılmaz', async () => {
  const hid = { devicesAsync: async () => [], HIDAsync: { open: () => assert.fail('açılmamalı') } };
  await assert.rejects(readX68Params(hid), /bulunamadı/);
});

test('x68: yankı eşleşmesi', () => {
  const p = buildPacket(CMD.READ_CONFIG, { length: 8 });
  const r = new Uint8Array(64); r.set(p.subarray(0, 8));
  assert.equal(isEchoReply(p, r), true);
  r[3] = 6;
  assert.equal(isEchoReply(p, r), false);
  assert.equal(isEchoReply(p, null), false);
});

test('x68: okuyucu dosyasında yazma komutu yok', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/device/x68Reader.js', import.meta.url), 'utf8');
  const code = src.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.doesNotMatch(code, /WRITE_|BEGIN|CMD\.END|sendFeatureReport|getFeatureReport/);
});

test('x68: yalnızca pil okuma tek 1A paketi gönderir', async () => {
  const hid = fakeHid();
  const b = await readX68Battery(hid);
  assert.equal(hid.written.length, 1);
  assert.equal(hid.written[0][3], 0x1a);
  assert.equal(b.level, 87);
  assert.equal(b.mode, 'kablolu');
  assert.equal(hid.dev.closed, true);
  const silent = fakeHid({ reply: false });
  assert.equal(await readX68Battery(silent), null);
  assert.equal(silent.written.length, 1, 'yanıt yoksa tekrar göndermez');
});

test('x68: aynı anda iki okuma başlatılamaz (ikincisi hemen reddedilir)', async () => {
  const hid = fakeHid();
  const a = readX68Params(hid);
  await assert.rejects(readX68Battery(hid), /zaten sürüyor/);
  await a;
  assert.equal(hid.written.length, 3, 'yalnızca ilk okumanın paketleri gönderildi');
  const b = await readX68Battery(hid); // ilk bitince yenisi çalışır
  assert.equal(b.level, 87);
});

test('x68: tuş tablosu okuması yalnızca 08 paketleri gönderir (kablolu 7 × 56/48)', async () => {
  const hid = fakeHid();
  const r = await readX68KeyTable(hid);
  assert.ok(hid.written.every((p) => p[3] === 0x08 && p.subarray(8).every((x) => x === 0)));
  assert.equal(hid.written.length, 7);
  assert.equal(r.bytes.length, 384);
  assert.equal(r.complete, true);
  const silent = fakeHid({ reply: false });
  const r2 = await readX68KeyTable(silent);
  assert.equal(silent.written.length, 1, 'yanıt yoksa durur, yeniden göndermez');
  assert.equal(r2.complete, false);
});
