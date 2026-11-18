// Yazma PLANI testleri. Hiçbir cihaz açılmaz, hiçbir paket gönderilmez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLighting, applySettings, applyProfile, diffBlocks, planBlockWrite, describePackets } from '../src/device/protocol/x68Write.js';
import { decodeParams, paramsToProfilePatch } from '../src/device/protocol/x68Params.js';
import { verifyChecksum } from '../src/device/protocol/evision.js';
import { assertReadOnlyPacket } from '../src/device/x68Reader.js';
import { defaultProfile } from '../src/shared/profile.js';

// 2026-11-18 kablolu okunan gerçek blok
const REAL = '0001040200ffffffff0000000000000000000000ff00000000000000000000000000001605000318110064000000000000000000000000000000000000000000';
const real = () => Uint8Array.from(Buffer.from(REAL, 'hex'));

test('yazma planı: sabit renk yalnızca ilgili baytları değiştirir', () => {
  const before = real();
  const after = applyLighting(before, { effect: 'static', color: '#5e01d2', multicolor: false, brightness: 100, speed: 3, direction: 'right' });
  assert.deepEqual(before, real(), 'girdi değişmemeli');
  const d = decodeParams(after);
  assert.equal(d.modeName, 'Sürekli Açık');
  assert.equal(d.color, '#5e01d2');
  assert.equal(d.multicolor, false);
  const changed = diffBlocks(before, after).map((x) => x.offset);
  assert.deepEqual(changed, [0x01, 0x05, 0x06, 0x07, 0x08]);
  // saat, ekran ve bilinmeyen baytlar korunur
  assert.deepEqual(after.subarray(0x09), before.subarray(0x09));
});

test('yazma planı: okunan ayarlar geri uygulanınca hiçbir şey değişmez', () => {
  const d = decodeParams(real());
  const patch = paramsToProfilePatch(d);
  const after = applySettings(applyLighting(real(), { ...defaultProfile().lighting, ...patch.lighting }), patch.settings);
  assert.deepEqual(diffBlocks(real(), after), []);
});

test('yazma planı: hız, yön, parlaklık, kapalı, ayarlar', () => {
  const b = applyLighting(real(), { effect: 'flow', multicolor: true, brightness: 50, speed: 5, direction: 'left' });
  const d = decodeParams(b);
  assert.equal(d.brightnessLevel, 2);
  assert.equal(d.speedLevel, 4);
  assert.equal(d.direction, 1);
  assert.equal(b[0x05], 0xff, 'renkli mod açıkken mevcut değer korunur');
  const off = decodeParams(applyLighting(real(), { effect: 'off' }));
  assert.equal(off.modeName, 'Kapalı');
  assert.equal(off.lightOn, false);
  const withSleep = () => { const x = real(); x[0x0d] = 60; return x; }; // uyku ayarlı bir klavye
  const s = decodeParams(applySettings(withSleep(), { winLock: true, pollingRate: 250, nkro: false, sleepMinutes: 10 }));
  assert.deepEqual([s.winLock, s.pollingRate, s.nkro, s.sleepMinutes], [true, 250, false, 10]);
  const never = decodeParams(applySettings(withSleep(), { sleepMinutes: 0 }));
  assert.equal(never.sleepMinutes, 0);
  const full = applyProfile(real(), defaultProfile());
  assert.equal(full.length, 64);
});

test('yazma planı: 01, 06 (56 @0), 06 (8 @0x38), 02 — sağlama toplamları doğru', () => {
  const block = applyLighting(real(), { effect: 'static', color: '#123456' });
  const pk = planBlockWrite(block);
  assert.deepEqual(pk.map((p) => [p[3], p[4], p[5]]), [[1, 0, 0], [6, 56, 0], [6, 8, 56], [2, 0, 0]]);
  for (const p of pk) assert.ok(verifyChecksum(p));
  assert.deepEqual([...pk[1].subarray(8, 64), ...pk[2].subarray(8, 16)], [...block]);
  const rows = describePackets(pk);
  assert.deepEqual(rows.map((r) => r.name), ['BAŞLA', 'AYAR YAZ', 'AYAR YAZ', 'BİTİR']);
});

test('yazma planı: okuyucunun izin listesi bu paketlerin hiçbirini kabul etmez', () => {
  for (const p of planBlockWrite(real())) assert.throws(() => assertReadOnlyPacket(p), /İzin verilmeyen/);
});

test('yazma planı: modülde G/Ç yok', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/device/protocol/x68Write.js', import.meta.url), 'utf8');
  const code = src.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.doesNotMatch(code, /node-hid|HIDAsync|\.write\(|sendFeatureReport|require\(/);
});

test('yazma planı: profile aktarılan ayarlar + varsayılan profil uyku süresini değiştirmez', () => {
  const d = decodeParams(real());
  const patch = paramsToProfilePatch(d);
  const p = defaultProfile();
  Object.assign(p.lighting, patch.lighting);
  Object.assign(p.settings, patch.settings); // uyku bilinmediği için profil 5 dk kalır
  assert.deepEqual(diffBlocks(real(), applyProfile(real(), p)), []);
  // klavyede uyku ayarlıysa değişiklik yazılır
  const b = real(); b[0x0d] = 60; b[0x0e] = 0;
  assert.equal(decodeParams(applySettings(b, { sleepMinutes: 10 })).sleepMinutes, 10);
});

test('yazma planı: bayrakla kapalı ışıklar "Kapalı" seçilince kayıtlı mod korunur', () => {
  const b = real(); b[0x1c] = 1; // mod 0x01, ışıklar bayrakla kapalı
  assert.equal(decodeParams(b).effect, 'off');
  assert.deepEqual(diffBlocks(b, applyLighting(b, { effect: 'off' })), []);
  const on = applyLighting(b, { effect: 'breath', color: '#ff0000', speed: 3, brightness: 100 });
  assert.equal(on[0x1c], 0);
  assert.equal(on[0x01], 0x05);
});
