// X68 tuş tablosu çevirici testleri. Cihaz açılmaz, paket gönderilmez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeAction, decodeTriple, slotMapFromTable, applyLayer, planTableRead, planTableWrite, TABLE_LEN, KEY_CMD, tripleHex, X68_FACTORY_TABLE } from '../src/device/protocol/x68Keymap.js';
import { ACTIONS } from '../src/shared/keycodes.js';
import { KEYS } from '../src/shared/layout.js';
import { verifyChecksum, buildPacket } from '../src/device/protocol/evision.js';
import { assertReadOnlyPacket } from '../src/device/x68Reader.js';

test('tuş kodları: VGN HUB biçimiyle aynı', () => {
  assert.deepEqual(encodeAction('KeyA'), [0x20, 0, 0x04]);
  assert.deepEqual(encodeAction('Escape'), [0x20, 0, 41]);
  assert.deepEqual(encodeAction('ShiftRight'), [0x20, 0x20, 0]);
  assert.deepEqual(encodeAction('ControlLeft'), [0x20, 0x01, 0]);
  assert.deepEqual(encodeAction('VolumeMute'), [0x30, 0xe2, 0]);
  assert.deepEqual(encodeAction('MyComputer'), [0x30, 0x94, 0x01]);
  assert.deepEqual(encodeAction('Fn'), [0xa0, 0x01, 0x00]);
  assert.equal(decodeTriple([0xf0, 0xff, 0x01]), 'Fn');
  assert.equal(decodeTriple([0x10, 0, 0x04]), 'KeyA');
  assert.deepEqual(encodeAction('Disabled'), [0, 0, 0]);
  assert.equal(encodeAction('MouseLeft'), null);
  assert.equal(encodeAction('BrightnessUp'), null);
  const macros = [{ id: 'm1' }, { id: 'm2' }];
  assert.deepEqual(encodeAction('Macro:m2', macros), [0x70, 1, 0]);
  assert.equal(encodeAction('Macro:yok', macros), null);
  assert.equal(tripleHex([0x20, 0, 4]), '20 00 04');
});

test('tuş kodları: kodlanabilen her eylem geri çözülür', () => {
  let n = 0;
  for (const a of ACTIONS) {
    const tr = encodeAction(a.code);
    if (!tr) continue;
    assert.equal(decodeTriple(tr), a.code, a.code);
    n++;
  }
  assert.ok(n > 90, `kodlanabilen eylem sayısı: ${n}`);
});

function factoryTable() {
  // 68 tuşu karışık yuvalara yerleştir (gerçek klavyede sıra bilinmiyor)
  const t = new Uint8Array(TABLE_LEN);
  KEYS.forEach((k, i) => t.set(encodeAction(k.code), ((i * 37) % 120) * 3));
  t.set([0xf0, 0x21, 0x00], 125 * 3); // tanınmayan özel kod
  return t;
}

test('tuş kodları: fabrika tablosundan yuva eşlemesi çıkarılır', () => {
  const { slotOf, unknownSlots, missingKeys } = slotMapFromTable(factoryTable());
  assert.equal(Object.keys(slotOf).length, 68);
  assert.deepEqual(missingKeys, []);
  assert.deepEqual(unknownSlots, [125]);
  assert.equal(slotOf.esc, 0);
});

test('tuş kodları: katman uygulanır, bilinmeyenler atlanır', () => {
  const base = factoryTable();
  const { slotOf } = slotMapFromTable(base);
  const { table, skipped } = applyLayer(base, { a: 'KeyB', caps: 'ControlLeft', w: 'MouseLeft', hayali: 'KeyA' }, slotOf);
  assert.deepEqual(Array.from(table.subarray(slotOf.a * 3, slotOf.a * 3 + 3)), [0x20, 0, 0x05]);
  assert.deepEqual(Array.from(table.subarray(slotOf.caps * 3, slotOf.caps * 3 + 3)), [0x20, 0x01, 0]);
  assert.deepEqual(skipped.map((s) => s.id).sort(), ['hayali', 'w']);
  assert.deepEqual(Array.from(base.subarray(slotOf.a * 3, slotOf.a * 3 + 3)), [0x20, 0, 0x04], 'girdi değişmez');
});

test('tuş kodları: yazma planı 01, 7 × 09, 02 — Fn katmanı 27', () => {
  const t = factoryTable();
  const pk = planTableWrite(t);
  assert.deepEqual(pk.map((p) => p[3]), [1, 9, 9, 9, 9, 9, 9, 9, 2]);
  assert.deepEqual(pk.slice(1, 8).map((p) => [p[4], p[5] | (p[6] << 8)]), [[56, 0], [56, 56], [56, 112], [56, 168], [56, 224], [56, 280], [48, 336]]);
  for (const p of pk) assert.ok(verifyChecksum(p));
  const joined = pk.slice(1, 8).flatMap((p) => Array.from(p.subarray(8, 8 + p[4])));
  assert.deepEqual(joined, Array.from(t));
  assert.ok(planTableWrite(t, 'fn').slice(1, 8).every((p) => p[3] === KEY_CMD.FN_WRITE));
});

test('tuş kodları: 08 okuma izinli (onay 2026-11-19); 09 yazma, Fn 26/27 ve tablo dışı okuma reddedilir', () => {
  const rd = planTableRead();
  assert.equal(rd.length, 7);
  for (const p of rd) assert.doesNotThrow(() => assertReadOnlyPacket(p));
  for (const p of planTableRead('fn')) assert.throws(() => assertReadOnlyPacket(p), /İzin verilmeyen/);
  for (const p of planTableWrite(factoryTable())) assert.throws(() => assertReadOnlyPacket(p), /İzin verilmeyen/);
  for (const p of planTableWrite(factoryTable(), 'fn')) assert.throws(() => assertReadOnlyPacket(p), /İzin verilmeyen/);
  assert.throws(() => assertReadOnlyPacket(buildPacket(0x08, { offset: 380, length: 8 })), /İzin verilmeyen/);
  assert.throws(() => assertReadOnlyPacket(buildPacket(0x08, { length: 8, data: [1] })), /İzin verilmeyen/);
});

test('tuş kodları: modülde G/Ç yok', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/device/protocol/x68Keymap.js', import.meta.url), 'utf8');
  const code = src.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.doesNotMatch(code, /node-hid|HIDAsync|\.write\(|sendFeatureReport|require\(/);
});

test('tuş kodları: gerçek X68 fabrika tablosundan 68 tuşun yuvası bulunur', () => {
  const { slotOf, missingKeys } = slotMapFromTable(X68_FACTORY_TABLE);
  assert.deepEqual(missingKeys, []);
  assert.equal(Object.keys(slotOf).length, 68);
  assert.deepEqual([slotOf.esc, slotOf.ins, slotOf.del, slotOf.pgup, slotOf.pgdn, slotOf.fn, slotOf.space], [16, 30, 46, 62, 63, 90, 85]);
});
