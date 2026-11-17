import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slugify as storeSlugify } from '../src/main/profileStore.js';
import { slugify, nameTaken, uniqueName, countRemapped, hex, hexDump, shortenPath } from '../src/renderer/lib/pageHelpers.js';
import { defaultProfile } from '../src/shared/profile.js';

test('sayfa yardımcıları: slugify ana süreçteki kuralla aynı', () => {
  for (const n of ['Varsayılan', 'Oyun Profili 2', 'ÇĞİÖŞÜ çğıöşü', '  ---  ', 'a'.repeat(60), 'Yazı/İş']) {
    assert.equal(slugify(n), storeSlugify(n), n);
  }
});

test('sayfa yardımcıları: ad çakışması ve benzersiz ad', () => {
  const profiles = [{ id: 'oyun', name: 'Oyun' }, { id: 'oyun-2', name: 'Oyun (2)' }];
  assert.equal(nameTaken('OYUN', profiles), true);
  assert.equal(nameTaken('Oyun', profiles, 'oyun'), false);
  assert.equal(nameTaken('Yazı', profiles), false);
  assert.equal(uniqueName('Oyun', profiles), 'Oyun (3)');
  assert.equal(uniqueName('Yeni', profiles), 'Yeni');
  const long = uniqueName('x'.repeat(40), [{ id: 'x'.repeat(40) }]);
  assert.ok(long.length <= 40 && long.endsWith(' (2)'));
});

test('sayfa yardımcıları: atanmış tuş sayısı', () => {
  const p = defaultProfile();
  assert.equal(countRemapped(p), 0);
  p.keymap.base.a = 'KeyB';
  p.keymap.fn.s = 'KeyC';
  assert.equal(countRemapped(p), 2);
});

test('sayfa yardımcıları: hex, hex dökümü, yol kısaltma', () => {
  assert.equal(hex(0xff60), '0xFF60');
  assert.equal(hex(6, 2), '0x06');
  assert.equal(hex(undefined), '—');
  const bytes = Array.from({ length: 20 }, (_, i) => i + 0x41);
  const lines = hexDump(bytes).split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('0000  41 42'));
  assert.ok(lines[0].endsWith('ABCDEFGHIJKLMNOP'));
  assert.ok(lines[1].startsWith('0010  51 52 53 54'));
  assert.equal(hexDump([]), '');
  const p = '\\\\?\\hid#vid_320f&pid_5055&mi_02#7&abcdef&0&0000#{4d1e55b2-f16f-11cf-88cb-001111000030}';
  const s = shortenPath(p, 30);
  assert.equal(s.length, 30);
  assert.ok(s.includes('…'));
  assert.equal(shortenPath('kisa', 30), 'kisa');
});
