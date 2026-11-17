// Evision paket kurucu testleri. Saf fonksiyonlar; hiçbir cihaz açılmaz, hiçbir şey gönderilmez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ev from '../src/device/protocol/evision.js';

const hex = (p) => ev.toHex(p);
// AEON Striker donanımından okunmuş profil 0 kaydı (re/spec/11). X68'in değil, test verisi.
const SAMPLE_RECORD = Uint8Array.from([0x00, 0x08, 0x03, 0x01, 0x00, 0x00, 0x80, 0x00, 0xff, 0x06, 0, 0, 0, 0, 0, 0, 0, 0, 0x03, 0x00, 0xff, 0x00, 0x00, 0, 0, 0]);

test('protokol: paket 64 bayt, rapor ID 4, sağlama toplamı doğru', () => {
  const p = ev.buildPacket(ev.CMD.WRITE_CONFIG, { offset: 0x0119, data: [0xff, 0x80, 0x01] });
  assert.equal(p.length, 64);
  assert.equal(p[0], 0x04);
  assert.equal(ev.checksum16(p), 0x06 + 3 + 0x19 + 0x01 + 0xff + 0x80 + 0x01);
  assert.ok(ev.verifyChecksum(p));
  p[20] ^= 1;
  assert.equal(ev.verifyChecksum(p), false);
});

test('protokol: bilinen paketler AEON donanım yakalamalarıyla aynı', () => {
  assert.equal(hex(ev.buildBeginConfig().subarray(0, 8)), '04 01 00 01 00 00 00 00');
  assert.equal(hex(ev.buildEndConfig().subarray(0, 4)), '04 02 00 02');
  assert.equal(hex(ev.buildReadConfig(0, 1)[0].subarray(0, 8)), '04 06 00 05 01 00 00 00');
  assert.equal(hex(ev.buildReadInfo()[0].subarray(0, 5)), '04 25 00 03 22');
});

test('protokol: sağlama toplamı 16 bitte taşar', () => {
  const p = ev.buildPacket(0xff, { data: new Array(56).fill(0xff) });
  assert.equal(ev.checksum16(p), (0xff + 56 + 56 * 0xff) & 0xffff);
  assert.ok(ev.verifyChecksum(p));
});

test('protokol: 56 baytlık parçalama, ofsetler ve uzunluklar', () => {
  const parts = ev.buildWriteChunks(ev.CMD.WRITE_KEYMAP, new Uint8Array(300).fill(7));
  assert.deepEqual(parts.map((p) => p[4]), [56, 56, 56, 56, 56, 20]);
  assert.deepEqual(parts.map((p) => p[5] | (p[6] << 8)), [0, 56, 112, 168, 224, 280]);
  assert.ok(parts.every((p) => p.length === 64 && ev.verifyChecksum(p)));
  const reads = ev.buildReadKeyTable(128); // 384 bayt
  assert.equal(reads.length, 7);
  assert.equal(reads.at(-1)[4], 384 - 6 * 56);
  assert.ok(reads.every((p) => p.subarray(8).every((x) => x === 0)), 'okuma paketlerinde veri boş');
  assert.throws(() => ev.buildPacket(1, { data: new Array(57).fill(0) }), RangeError);
});

test('protokol: salt-okunur deneme yalnızca 0x05 içerir, BEGIN/END yok', () => {
  const probe = ev.buildReadOnlyProbe();
  assert.ok(probe.every((p) => ev.isReadOnlyCommand(p[3])));
  assert.deepEqual(probe.map((p) => [p[3], p[4]]), [[0x05, 1], [0x05, 26]]);
  assert.equal(ev.isReadOnlyCommand(ev.CMD.WRITE_CONFIG), false);
});

test('protokol: profil kaydı oku-değiştir-yaz, bilinmeyen baytlar korunur', () => {
  const d = ev.decodeProfileRecord(SAMPLE_RECORD);
  assert.equal(d.mode, ev.MODE.RIPPLES);
  assert.equal(d.speed, 3);
  assert.deepEqual(d.color, [0x80, 0x00, 0xff]);
  const rec = ev.encodeProfileRecord(SAMPLE_RECORD, { mode: ev.MODE.STATIC, color: [0, 255, 0], speed: 1, pollingRate: 125 });
  assert.equal(rec[1], 0x06);
  assert.equal(rec[3], 3); // 4 - 1
  assert.equal(rec[22], 3);
  assert.equal(rec[9], 0x06, 'bayt 9 korunur');
  assert.equal(rec[20], 0xff, 'bayt 20 korunur');
  assert.throws(() => ev.encodeProfileRecord(null, { mode: 6 }), RangeError);
  assert.throws(() => ev.encodeProfileRecord(SAMPLE_RECORD, { brightness: 5 }), RangeError);
  assert.throws(() => ev.encodeProfileRecord(SAMPLE_RECORD, { pollingRate: 333 }), RangeError);
});

test('protokol: ışık modu oturumu BEGIN, 0x06 (26 bayt @0), END', () => {
  const pk = ev.buildSetLedMode({ baseRecord: SAMPLE_RECORD, mode: ev.MODE.BREATH, brightness: 4, color: [255, 0, 0] });
  assert.deepEqual(pk.map((p) => p[3]), [0x01, 0x06, 0x02]);
  assert.equal(pk[1][4], 26);
  assert.equal(pk[1][8 + 1], ev.MODE.BREATH);
  assert.ok(pk.every(ev.verifyChecksum));
});

test('protokol: tuş başına renk, grup ofseti ve parlaklık ölçekleme', () => {
  const colors = [];
  colors[0] = [255, 0, 0];
  colors[127] = [0, 0, 255];
  const pk = ev.buildPerKeyColors(colors, { slotCount: 128, group: 1 });
  const data = pk.slice(1, -1);
  assert.equal(data.length, 7); // 384 / 56
  assert.equal(data[0][5] | (data[0][6] << 8), 0x200);
  assert.deepEqual([...data[0].subarray(8, 11)], [255, 0, 0]);
  assert.deepEqual([...data[6].subarray(8 + 381 - 336, 8 + 384 - 336)], [0, 0, 255]);
  assert.deepEqual([...ev.encodeColorBuffer([[200, 100, 50]], 1, 128)], [100, 50, 25]);
  const frame = ev.buildDirectFrame(colors, { slotCount: 128 });
  assert.ok(frame.every((p) => p[3] === ev.CMD.STREAM_COLORS), 'canlı kare oturumsuz');
});

test('protokol: tuş ataması ve tuş haritası', () => {
  assert.deepEqual(ev.keyAssignment(0x29), [0x20, 0, 0x29]);
  assert.deepEqual(ev.keyAssignment(0x06, ev.MOD.LCTRL), [0x20, 0x01, 0x06]);
  assert.deepEqual(ev.consumerAssignment(0x0192), [0x30, 0x92, 0x01]);
  assert.deepEqual(ev.macroAssignment(2, 2), [0x70, 2, 2]);
  assert.deepEqual(ev.macroAssignment(1, 0, 5), [0x71, 1, 5]);
  assert.deepEqual(ev.fnKeyAssignment(), [0xa0, 1, 0]);
  const map = [];
  map[5] = ev.keyAssignment(0x04);
  const buf = ev.encodeKeymap(map, 128);
  assert.equal(buf.length, 384);
  assert.deepEqual([...buf.subarray(15, 18)], [0x20, 0, 0x04]);
  const pk = ev.buildKeymap(map, { slotCount: 128 });
  assert.deepEqual(pk.map((p) => p[3]), [0x01, 0x03, 0x09, 0x09, 0x09, 0x09, 0x09, 0x09, 0x09, 0x02]);
  assert.throws(() => ev.encodeKeymap(Object.assign([], { 200: [0x20, 0, 4] }), 128), RangeError);
});

test('protokol: makro bloğu düzeni ve sınır', () => {
  const blob = ev.encodeMacroBlob([[
    { delay: 10, type: ev.MACRO_EVENT.KEY, code: 0x04, down: true },
    { delay: 10, type: ev.MACRO_EVENT.KEY, code: 0x04, down: false },
  ]]);
  assert.equal(blob.length, 16 + 6 + 8);
  assert.equal(hex(blob), 'aa 55 1e 00 01 00 00 00 00 00 00 00 00 00 00 00 12 00 02 00 00 00 0a 00 8a 04 0a 00 0a 04');
  const pk = ev.buildMacros([[{ delay: 1, type: 10, code: 4, down: true }]]);
  assert.deepEqual(pk.map((p) => p[3]), [0x01, 0x03, 0x15, 0x02]);
  assert.throws(() => ev.buildMacros([new Array(20).fill({ delay: 1, type: 10, code: 4, down: true })], { capacity: 64 }), RangeError);
});

test('protokol: yanıt çözümleme', () => {
  const r = new Uint8Array(64);
  r[3] = 0x05; r[7] = 0x00; r[8] = 0x2a;
  assert.deepEqual(ev.parseReply(r, { expectCmd: 0x05, length: 1 }), { cmd: 5, status: 0, ok: true, data: Uint8Array.from([0x2a]) });
  r[7] = 0xff;
  assert.equal(ev.parseReply(r).ok, false);
  r[7] = 0; r[3] = 0x06;
  assert.equal(ev.parseReply(r, { expectCmd: 0x05 }).ok, false);
});

test('protokol: modül G/Ç içermez (node-hid, write, feature yok)', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/device/protocol/evision.js', import.meta.url), 'utf8');
  const code = src.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.doesNotMatch(code, /node-hid|require\(|sendFeatureReport|getFeatureReport|\.write\(|import\s/);
});
