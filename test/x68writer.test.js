// Ayar bloğu yazıcısı testleri: sahte HID (bellekte klavye). Gerçek cihaz açılmaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeX68Settings, assertSettingsWritePacket } from '../src/device/x68Writer.js';
import { buildPacket, CMD } from '../src/device/protocol/evision.js';
import { decodeParams } from '../src/device/protocol/x68Params.js';

// 2026-11-19 kablolu okunan gerçek blok (4 satır × 16 bayt)
const REAL = [
  '00 07 03 00 00 ff aa aa b5 00 00 00 00 00 00 00',
  '00 00 00 00 ff 00 00 00 00 00 00 00 00 00 00 00',
  '00 02 00 16 05 00 03 18 11 00 64 00 00 00 00 00',
  'ff ff ff ff ff ff ff ff ff ff ff ff ff ff ff ff',
].join(' ').replace(/ /g, '');

function fakeKeyboard({ wired = true, echo = true, corruptWrite = false } = {}) {
  const mem = Uint8Array.from(Buffer.from(REAL, 'hex'));
  const written = [];
  let session = false, pending = null;
  const queue = [];
  const dev = {
    async read() { return queue.shift(); },
    async write(arr) {
      const p = Uint8Array.from(arr); written.push(p);
      if (!echo && p[3] !== 0x05) return arr.length;
      const r = Buffer.alloc(64); r.set(p.subarray(0, 8));
      if (p[3] === 0x05) r.set(mem.subarray(p[5], p[5] + p[4]), 8);
      if (p[3] === 0x01) { session = true; pending = Uint8Array.from(mem); }
      if (p[3] === 0x06 && session) pending.set(p.subarray(8, 8 + p[4]), p[5]);
      if (p[3] === 0x02 && session) { if (!corruptWrite) mem.set(pending); session = false; }
      queue.push(r); return arr.length;
    },
    async close() { dev.closed = true; },
  };
  const list = [{ vendorId: 0x320f, productId: 0x5088, usagePage: 0xff1c, usage: 0x92, path: 'dongle' }];
  if (wired) list.unshift({ vendorId: 0x320f, productId: 0x5055, usagePage: 0xff1c, usage: 0x92, path: 'wired' });
  return { mem, written, dev, devicesAsync: async () => list, HIDAsync: { open: async () => dev } };
}

test('yazıcı: rengi değiştirir, yalnızca 01/06/06/02 gönderir, geri okuyup doğrular', async () => {
  const kb = fakeKeyboard();
  let backup = null;
  const r = await writeX68Settings(kb, { lighting: { effect: 'static', color: '#ff0000', multicolor: false, brightness: 100 } }, { onBackup: (b) => { backup = b; } });
  assert.equal(r.changed, true); assert.equal(r.verified, true);
  assert.equal(decodeParams(kb.mem).color, '#ff0000');
  assert.equal(decodeParams(kb.mem).modeName, 'Sürekli Açık');
  assert.ok(backup && backup.length === 64);
  const cmds = kb.written.map((p) => p[3]).filter((c) => c !== 0x05);
  assert.deepEqual(cmds, [0x01, 0x06, 0x06, 0x02]);
  assert.equal(kb.dev.closed, true);
});

test('yazıcı: değişiklik yoksa hiçbir yazma paketi göndermez', async () => {
  const kb = fakeKeyboard();
  const d = decodeParams(Uint8Array.from(Buffer.from(REAL, 'hex')));
  const r = await writeX68Settings(kb, { settings: { winLock: d.winLock } });
  assert.equal(r.changed, false);
  assert.ok(kb.written.every((p) => p[3] === 0x05));
});

test('yazıcı: 2.4G üzerinden yazmaz', async () => {
  const kb = fakeKeyboard({ wired: false });
  await assert.rejects(writeX68Settings(kb, { lighting: { effect: 'static', color: '#00ff00' } }), /kabloyla/);
  assert.equal(kb.written.length, 0);
});

test('yazıcı: doğrulama tutmazsa hata verir', async () => {
  const kb = fakeKeyboard({ corruptWrite: true });
  await assert.rejects(writeX68Settings(kb, { lighting: { effect: 'static', color: '#0000ff' } }), /doğrulanamadı/);
});

test('yazıcı: yedekten blok geri yükleme', async () => {
  const kb = fakeKeyboard();
  const orig = Uint8Array.from(kb.mem);
  await writeX68Settings(kb, { lighting: { effect: 'static', color: '#123456' } });
  const r = await writeX68Settings(kb, { block: orig });
  assert.equal(r.verified, true);
  assert.deepEqual(Uint8Array.from(kb.mem), orig);
});

test('yazıcı: izin listesi yalnızca ayar bloğu yazma paketlerini kabul eder', () => {
  assertSettingsWritePacket(buildPacket(CMD.BEGIN));
  assertSettingsWritePacket(buildPacket(CMD.END));
  assertSettingsWritePacket(buildPacket(CMD.WRITE_CONFIG, { data: new Array(56).fill(1) }));
  assertSettingsWritePacket(buildPacket(CMD.WRITE_CONFIG, { offset: 56, data: new Array(8).fill(1) }));
  const bad = [
    buildPacket(0x09, { data: [1, 2, 3] }), buildPacket(0x27, { data: [1] }), buildPacket(0x15, { data: [0xaa, 0x55] }),
    buildPacket(0x0b, { data: [1] }), buildPacket(0x21, { data: [1] }), buildPacket(0x0d), buildPacket(0x05, { length: 8 }),
    buildPacket(CMD.WRITE_CONFIG, { offset: 60, data: new Array(8).fill(1) }), buildPacket(CMD.BEGIN, { data: [1] }),
  ];
  for (const p of bad) assert.throws(() => assertSettingsWritePacket(p), /İzin verilmeyen/);
});

test('yazıcı: 2.4G yedeğinden kısmi geri yükleme yalnızca ilk 32 baytı yazar', async () => {
  const kb = fakeKeyboard();
  const backup = Uint8Array.from(kb.mem); backup[0x06] = 0x11; backup[0x23] = 0x00; backup[0x30] = 0x00; // 2.4G'den gelmiş gibi
  await writeX68Settings(kb, { block: backup, upto: 32 });
  assert.equal(kb.mem[0x06], 0x11, 'ışık alanı geri yüklendi');
  assert.equal(kb.mem[0x23], 0x16, 'saat korunur');
  assert.equal(kb.mem[0x30], 0xff, '0x30 korunur');
});

test('yazıcı: saat eşitleme 0x23–0x28 alanlarını BCD yazar', async () => {
  const kb = fakeKeyboard();
  const when = new Date(2026, 10, 19, 14, 37, 52); // 19 Kasım 2026 Perşembe
  const r = await writeX68Settings(kb, { clock: () => when });
  assert.equal(r.verified, true);
  assert.deepEqual(Array.from(kb.mem.subarray(0x23, 0x29)), [0x52, 0x37, 0x14, 0x04, 0x19, 0x11]);
  assert.equal(kb.mem[0x06], 0xaa, 'ışık alanlarına dokunulmaz');
});
