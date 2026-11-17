import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  reduceFrames, pickFrameIndices, sniffImageType, mayBeAnimated, adjustPixels, quantizeRgb565,
  totalDuration, frameIndexAt, rotatedSize, formatBytes, payloadSize, MAX_UPLOAD_BYTES,
} from '../src/shared/display.js';

const bytes = (...parts) => Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));

test('ekran: kare seçimi reduceFrames ile aynı sıraları verir', () => {
  assert.deepEqual(pickFrameIndices(0, 10), []);
  assert.deepEqual(pickFrameIndices(3, 10), [0, 1, 2]);
  const idx = pickFrameIndices(200, 50);
  assert.equal(idx.length, 50);
  assert.equal(new Set(idx).size, 50);
  assert.ok(idx.every((v, i) => i === 0 || v > idx[i - 1]));
  const frames = Array.from({ length: 200 }, (_, i) => ({ i, delay: 50 }));
  assert.deepEqual(reduceFrames(frames, 50, 40).map((f) => f.i), idx);
  // toplam süre korunur
  assert.equal(totalDuration(reduceFrames(frames, 50, 40)), 200 * 50);
});

test('ekran: dosya türü baytlardan bulunur', () => {
  assert.equal(sniffImageType(bytes('GIF89a', [1, 0, 1, 0])), 'image/gif');
  assert.equal(sniffImageType(bytes('GIF87a')), 'image/gif');
  assert.equal(sniffImageType(bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
  assert.equal(sniffImageType(bytes([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(sniffImageType(bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8 ')), 'image/webp');
  assert.equal(sniffImageType(bytes('BM', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), 'image/bmp');
  assert.equal(sniffImageType(bytes('%PDF-1.4')), null);
  assert.equal(sniffImageType(new Uint8Array(2)), null);
});

test('ekran: hareketli biçim tespiti (GIF, WebP VP8X, APNG)', () => {
  assert.equal(mayBeAnimated(bytes('GIF89a')), true);
  const webpAnim = bytes('RIFF', [0, 0, 0, 0], 'WEBP', 'VP8X', [10, 0, 0, 0], [0x02, 0, 0, 0]);
  const webpStill = bytes('RIFF', [0, 0, 0, 0], 'WEBP', 'VP8X', [10, 0, 0, 0], [0x10, 0, 0, 0]);
  assert.equal(mayBeAnimated(webpAnim), true);
  assert.equal(mayBeAnimated(webpStill), false);
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const chunk = (name, len) => [[0, 0, 0, len], name, new Array(len + 4).fill(0)];
  const apng = bytes(sig, ...chunk('IHDR', 13), ...chunk('acTL', 8), ...chunk('IDAT', 2));
  const png = bytes(sig, ...chunk('IHDR', 13), ...chunk('IDAT', 2), ...chunk('acTL', 8));
  assert.equal(mayBeAnimated(apng), true);
  assert.equal(mayBeAnimated(png), false);
  assert.equal(mayBeAnimated(bytes([0xff, 0xd8, 0xff, 0xe0])), false);
});

test('ekran: parlaklık/karşıtlık/doygunluk', () => {
  const px = () => Uint8ClampedArray.from([100, 150, 200, 128]);
  assert.deepEqual([...adjustPixels(px(), {})], [100, 150, 200, 128]);
  const bright = adjustPixels(px(), { brightness: 20 });
  assert.deepEqual([...bright], [151, 201, 251, 128]);
  const full = adjustPixels(px(), { brightness: 100 });
  assert.deepEqual([...full.slice(0, 3)], [255, 255, 255]);
  const gray = adjustPixels(px(), { saturation: -100 });
  assert.equal(gray[0], gray[1]); assert.equal(gray[1], gray[2]);
  const hi = adjustPixels(px(), { contrast: 50 });
  assert.ok(hi[0] < 100 && hi[2] > 200 && hi[3] === 128);
  const lo = adjustPixels(px(), { contrast: -100 });
  assert.ok(Math.abs(lo[0] - 128) <= 1 && Math.abs(lo[2] - 128) <= 1);
  // Uint8Array'de de taşma olmaz
  const u = adjustPixels(Uint8Array.from([250, 5, 0, 255]), { brightness: 50 });
  assert.equal(u[0], 255);
  assert.ok(Math.abs(u[1] - 132.5) <= 1 && Math.abs(u[2] - 127.5) <= 1);
});

test('ekran: RGB565 taklidi ve titreşim (dithering)', () => {
  const pure = Uint8ClampedArray.from([255, 0, 0, 10, 0, 255, 0, 20, 0, 0, 0, 0]);
  assert.deepEqual([...quantizeRgb565(pure, 3)], [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 0, 255]);
  const w = 8, n = 64;
  const flat = new Uint8ClampedArray(n * 4).fill(100);
  const plain = quantizeRgb565(flat, w);
  const dith = quantizeRgb565(flat, w, { dither: true });
  const mean = (a, ch) => { let s = 0; for (let i = ch; i < a.length; i += 4) s += a[i]; return s / n; };
  assert.ok(Math.abs(mean(plain, 0) - 100) >= 1, 'titreşimsiz bantlaşma beklenir');
  assert.ok(Math.abs(mean(dith, 0) - 100) < Math.abs(mean(plain, 0) - 100));
  assert.ok(Math.abs(mean(dith, 0) - 100) <= 1.5 && Math.abs(mean(dith, 1) - 100) <= 1.5);
  // uç değerler titreşimle bozulmaz
  const ends = Uint8ClampedArray.from([0, 0, 0, 255, 255, 255, 255, 255]);
  assert.deepEqual([...quantizeRgb565(ends, 2, { dither: true })], [0, 0, 0, 255, 255, 255, 255, 255]);
  assert.ok([...dith].every((v, i) => i % 4 !== 3 || v === 255));
  assert.equal(flat[0], 100, 'girdi değişmez');
});

test('ekran: kare zamanlama, döndürme, boyut biçimi', () => {
  const frames = [{ delay: 100 }, { delay: 50 }, { delay: 250 }];
  assert.equal(totalDuration(frames), 400);
  assert.equal(frameIndexAt(frames, 0), 0);
  assert.equal(frameIndexAt(frames, 99), 0);
  assert.equal(frameIndexAt(frames, 100), 1);
  assert.equal(frameIndexAt(frames, 160), 2);
  assert.equal(frameIndexAt(frames, 400), 0);
  assert.equal(frameIndexAt(frames, -1), 2);
  assert.equal(frameIndexAt([], 10), -1);
  assert.deepEqual(rotatedSize(300, 100, 90), { width: 100, height: 300 });
  assert.deepEqual(rotatedSize(300, 100, 180), { width: 300, height: 100 });
  assert.deepEqual(rotatedSize(300, 100, 270), { width: 100, height: 300 });
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(payloadSize(160, 80, 1)), '25,0 KB');
  assert.equal(formatBytes(MAX_UPLOAD_BYTES), '25,00 MB');
  assert.equal(formatBytes(NaN), '—');
});
