import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEYS, KEY_COUNT, LAYOUT_WIDTH } from '../src/shared/layout.js';
import { EFFECTS, computeFrame, hexToRgb, rgbToHex } from '../src/shared/effects.js';
import { fitRect, rgbaToRgb565, rgb565ToRgba, reduceFrames } from '../src/shared/display.js';
import { defaultProfile, normalizeProfile, parseProfile, serializeProfile } from '../src/shared/profile.js';
import { ACTIONS, isValidAction } from '../src/shared/keycodes.js';
import { MockDevice } from '../src/device/mockDevice.js';
import { RealDeviceReadOnly } from '../src/device/realDevice.js';
import { WriteBlockedError } from '../src/device/deviceApi.js';
import { parseReportDescriptor } from '../src/device/hidDescriptor.js';

test('düzen: 68 tuş, benzersiz kimlikler, X68 geometrisi (15u ana blok + sağ grup)', () => {
  assert.equal(KEY_COUNT, 68);
  assert.equal(new Set(KEYS.map((k) => k.id)).size, 68);
  assert.equal(LAYOUT_WIDTH, 17.25);
  assert.deepEqual([0, 1, 2, 3, 4].map((y) => KEYS.filter((k) => k.y === y).length), [16, 16, 13, 13, 10]);
  for (let y = 0; y < 5; y++) {
    const row = KEYS.filter((k) => k.y === y).sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) assert.ok(row[i].x >= row[i - 1].x + row[i - 1].w - 1e-9, `satır ${y} çakışma: ${row[i].id}`);
    const main = row.filter((k) => k.x < 15 && !['left', 'down', 'right'].includes(k.id));
    if (y < 4) assert.equal(main.reduce((s, k) => s + k.w, 0), 15, `satır ${y} ana blok`);
  }
  assert.deepEqual(['ins', 'pgup', 'del', 'pgdn'].map((id) => KEYS.find((k) => k.id === id)).map((k) => [k.x, k.y]), [[15.25, 0], [16.25, 0], [15.25, 1], [16.25, 1]]);
});

test('her tuşun varsayılan kodu geçerli bir eylem', () => {
  for (const k of KEYS) assert.ok(isValidAction(k.code), k.code);
  assert.equal(new Set(ACTIONS.map((a) => a.code)).size, ACTIONS.length);
});

test('efektler: her efekt 68 geçerli renk üretir', () => {
  for (const e of EFFECTS) {
    for (const multicolor of [false, true]) {
      const p = defaultProfile();
      for (const t of [0, 1.234, 9.87]) {
        const frame = computeFrame({ ...p.lighting, effect: e.id, multicolor }, KEYS, t, [{ index: 5, time: 1 }]);
        assert.equal(frame.length, 68);
        for (const c of frame) assert.match(c, /^#[0-9a-f]{6}$/);
      }
    }
  }
  const off = computeFrame({ effect: 'off' }, KEYS, 0);
  assert.ok(off.every((c) => c === '#000000'));
  assert.equal(rgbToHex(hexToRgb('#e0662b')), '#e0662b');
});

test('ekran: fitRect cover/contain/stretch', () => {
  const c = fitRect(400, 400, 160, 80, 'cover');
  assert.equal(c.sw / c.sh, 2);
  assert.deepEqual([c.dw, c.dh], [160, 80]);
  const k = fitRect(400, 400, 160, 80, 'contain');
  assert.deepEqual([k.dw, k.dh, k.dx], [80, 80, 40]);
  const s = fitRect(10, 30, 160, 80, 'stretch');
  assert.deepEqual([s.dw, s.dh], [160, 80]);
});

test('ekran: RGB565 gidiş-dönüş', () => {
  const rgba = Uint8Array.from([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]);
  const enc = rgbaToRgb565(rgba);
  assert.deepEqual([...enc.slice(0, 2)], [0x00, 0xf8]);
  const back = rgb565ToRgba(enc);
  assert.deepEqual([...back], [...rgba]);
  assert.deepEqual([...rgbaToRgb565(rgba, false).slice(0, 2)], [0xf8, 0x00]);
});

test('ekran: kare azaltma', () => {
  const frames = Array.from({ length: 200 }, () => ({ delay: 20 }));
  const r = reduceFrames(frames, 50, 40);
  assert.equal(r.length, 50);
  assert.ok(r.every((f) => f.delay >= 40));
});

test('profil: gidiş-dönüş ve doğrulama', () => {
  const p = defaultProfile('Test');
  const { profile, warnings } = parseProfile(serializeProfile(p));
  assert.deepEqual(profile, p);
  assert.equal(warnings.length, 0);
  const bad = normalizeProfile({ name: 'x', lighting: { effect: 'yok', speed: 99, color: 'kırmızı' }, keymap: { base: { a: 'Hayali', fn: 'KeyA' } }, settings: { pollingRate: 7 } });
  assert.equal(bad.profile.lighting.effect, 'flow');
  assert.equal(bad.profile.lighting.speed, 5);
  assert.equal(bad.profile.keymap.base.a, 'KeyA');
  assert.equal(bad.profile.keymap.base.fn, 'Fn');
  assert.equal(bad.profile.settings.pollingRate, 1000);
  assert.ok(bad.warnings.length >= 3);
  assert.throws(() => parseProfile('{bozuk'), /JSON/);
  assert.throws(() => normalizeProfile({ format: 'baska' }), /profili değil/);
});

test('profil: makro eylemi tuşa atanabilir', () => {
  const macros = [{ id: 'm1', name: 'Selam', steps: [{ type: 'down', code: 'KeyH' }, { type: 'delay', ms: 30 }, { type: 'up', code: 'KeyH' }] }];
  const { profile } = normalizeProfile({ macros, keymap: { base: { f: 'Macro:m1' } } });
  assert.equal(profile.keymap.base.f, 'Macro:m1');
  const { profile: p2 } = normalizeProfile({ keymap: { base: { f: 'Macro:yok' } } });
  assert.equal(p2.keymap.base.f, 'KeyF');
});

test('mock cihaz: uygula ve günlüğe yaz', async () => {
  const dev = new MockDevice({ latencyMs: 0 });
  const logs = [];
  dev.on('log', (e) => logs.push(e));
  const p = defaultProfile('Mock');
  p.lighting.effect = 'custom';
  p.macros = [{ id: 'abc', name: 'M', repeat: 'once', count: 1, steps: [{ type: 'down', code: 'KeyA' }] }];
  p.keymap.base.q = 'Macro:abc';
  await dev.applyProfile(p);
  const st = await dev.getState();
  assert.equal(st.lighting.effect, 'custom');
  assert.equal(st.keymap.base.q, 'Macro:abc');
  assert.ok(logs.length >= 5);
  const info = await dev.getInfo();
  assert.equal(info.kind, 'mock');
  await dev.dispose();
});

test('GÜVENLİK: gerçek cihazda tüm yazma yolları kilitli', async () => {
  const real = new RealDeviceReadOnly([{ vendorId: 0x320f, productId: 0x5055, product: 'SUBOR X68' }]);
  for (const m of ['applyLighting', 'applyKeymap', 'applyMacros', 'applyDisplay', 'applySettings', 'syncTime', 'factoryReset', 'applyProfile']) {
    await assert.rejects(() => real[m]({}), WriteBlockedError, m);
  }
  assert.equal((await real.getInfo()).writable, false);
});

test('HID tanımlayıcı çözümleyici', () => {
  // Vendor sayfa 0xFF00, rapor ID 6, 64 bayt giriş + 64 bayt feature
  const desc = [0x06, 0x00, 0xff, 0x09, 0x01, 0xa1, 0x01, 0x85, 0x06, 0x75, 0x08, 0x95, 0x40,
    0x09, 0x02, 0x81, 0x02, 0x09, 0x03, 0xb1, 0x02, 0xc0];
  const r = parseReportDescriptor(desc);
  assert.equal(r.collections[0].usagePage, 0xff00);
  assert.deepEqual(r.reports.map((x) => [x.type, x.id, x.bytes]), [['input', 6, 64], ['feature', 6, 64]]);
});

test('efektler: X68 ile aynı 20 mod, benzersiz numaralar, protokol tablosuyla eşleşir', async () => {
  const { EFFECT_TO_MODE } = await import('../src/device/protocol/evision.js');
  assert.equal(EFFECTS.length, 20);
  assert.deepEqual(EFFECTS.map((e) => e.mode).sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i + 1));
  for (const e of EFFECTS) assert.equal(EFFECT_TO_MODE[e.id], e.mode, e.id);
  // VGN HUB yetenekleri: birkaç örnek
  const by = Object.fromEntries(EFFECTS.map((e) => [e.id, e]));
  assert.deepEqual([by.static.speed, by.static.direction, by.static.color], [false, false, true]);
  assert.deepEqual([by.judgement.color, by.judgement.multicolor, by.judgement.speed], [false, false, true]);
  assert.equal(by.flow.direction, true);
  assert.equal(by.off.brightness, false);
});

test('profil: eski efekt kimlikleri X68 modlarına çevrilir', () => {
  const r = normalizeProfile({ name: 'eski', lighting: { effect: 'rainbow', brightness: 80, direction: 'up' } });
  assert.equal(r.profile.lighting.effect, 'flow');
  assert.equal(r.profile.lighting.multicolor, true);
  assert.equal(r.profile.lighting.brightness, 75);
  assert.equal(r.profile.lighting.direction, 'left');
  assert.equal(r.warnings.length, 0);
  assert.equal(normalizeProfile({ lighting: { effect: 'fire' } }).profile.lighting.effect, 'darkwave');
  assert.equal(normalizeProfile({ lighting: { effect: 'wave', multicolor: true } }).profile.lighting.multicolor, false);
});

test('yenilikler listesi yüklenir ve sürüm package.json ile aynı', async () => {
  const { CHANGELOG, LATEST_VERSION } = await import('../src/shared/changelog.js');
  const { readFile } = await import('node:fs/promises');
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(LATEST_VERSION, pkg.version);
  assert.ok(CHANGELOG.every((v) => v.items.length && v.items.every((t) => typeof t === 'string')));
});
