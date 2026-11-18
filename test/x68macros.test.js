// X68 makro bloğu çevirici testleri. Cihaz açılmaz, paket gönderilmez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { macroToEvents, encodeMacros, planMacroWrite, macroRepeatByte } from '../src/device/protocol/x68Macros.js';
import { encodeAction } from '../src/device/protocol/x68Keymap.js';
import { verifyChecksum } from '../src/device/protocol/evision.js';
import { assertReadOnlyPacket } from '../src/device/x68Reader.js';

const m1 = { id: 'm1', name: 'Kopyala', repeat: 'once', count: 1, steps: [
  { type: 'down', code: 'ControlLeft' }, { type: 'delay', ms: 20 }, { type: 'down', code: 'KeyC' }, { type: 'delay', ms: 30 },
  { type: 'up', code: 'KeyC' }, { type: 'up', code: 'ControlLeft' }, { type: 'down', code: 'VolumeUp' }, { type: 'down', code: 'MouseLeft' },
] };

test('makro: adımlar X68 olaylarına çevrilir, gecikmeler önceki olaya eklenir', () => {
  const { events, skipped } = macroToEvents(m1);
  assert.deepEqual(events.map((e) => [e.type, e.code, e.down, e.delay]), [
    [10, 0xe0, true, 20], [10, 0x06, true, 30], [10, 0x06, false, 0], [10, 0xe0, false, 0], [1, 1, true, 0],
  ]);
  assert.deepEqual(skipped, ['VolumeUp']);
});

test('makro: blok biçimi ve boyutu', () => {
  const r = encodeMacros([m1, { id: 'm2', steps: [{ type: 'down', code: 'KeyA' }, { type: 'up', code: 'KeyA' }] }]);
  assert.equal(r.blob[0], 0xaa); assert.equal(r.blob[1], 0x55);
  assert.equal(r.bytes, 16 + 6 * 2 + 4 * (5 + 2));
  assert.equal(r.blob[2] | (r.blob[3] << 8), r.bytes);
  assert.equal(r.blob[4], 2);
  assert.equal(r.perMacro.m1.events, 5);
  assert.ok(r.fits);
});

test('makro: yazma planı 01, 15…, 02 ve okuyucu reddeder', () => {
  const pk = planMacroWrite([m1]);
  assert.equal(pk[0][3], 1); assert.equal(pk[pk.length - 1][3], 2);
  assert.ok(pk.slice(1, -1).every((p) => p[3] === 0x15));
  for (const p of pk) { assert.ok(verifyChecksum(p)); assert.throws(() => assertReadOnlyPacket(p), /İzin verilmeyen/); }
});

test('makro: tuşa atamada tekrar baytı', () => {
  assert.equal(macroRepeatByte({ repeat: 'once' }), 0);
  assert.equal(macroRepeatByte({ repeat: 'count', count: 5 }), 5);
  assert.equal(macroRepeatByte({ repeat: 'toggle' }), 255);
  assert.deepEqual(encodeAction('Macro:b', [{ id: 'a', repeat: 'once' }, { id: 'b', repeat: 'count', count: 3 }]), [0x70, 1, 3]);
});

test('makro: modülde G/Ç yok', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/device/protocol/x68Macros.js', import.meta.url), 'utf8');
  const code = src.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.doesNotMatch(code, /node-hid|HIDAsync|\.write\(|sendFeatureReport|require\(/);
});
