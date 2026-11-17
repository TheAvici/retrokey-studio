// Tarayıcı tarafı görüntü işleme: resim/GIF çözme, ekran boyutuna sığdırma, renk ayarı, RGB565 taklidi.
// Saf hesaplar src/shared/display.js içinde; burası yalnızca canvas / ImageDecoder kullanan kısımdır.
import {
  DISPLAY_DEFAULTS, MAX_UPLOAD_BYTES, fitRect, sniffImageType, mayBeAnimated, pickFrameIndices,
  reduceFrames, adjustPixels, quantizeRgb565, rotatedSize, formatBytes,
} from '../../shared/display.js';

/** Bellekte tutulacak kaynak karelerin en uzun kenarı (ayar değişince yeniden işlemek için yeterli). */
const MAX_SOURCE_EDGE_STILL = 1600;
const MAX_SOURCE_EDGE_ANIM = 640;

export class ImageError extends Error {}

function bitmapOpts(w, h, maxEdge) {
  const k = Math.min(1, maxEdge / Math.max(w, h));
  return k < 1 ? { resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: 'high' } : undefined;
}

/** Büyük kaynakları belleği yormayacak boyuta indirir. */
async function toSourceBitmap(src, w, h, maxEdge) {
  const opts = bitmapOpts(w, h, maxEdge);
  return opts ? createImageBitmap(src, opts) : createImageBitmap(src);
}

const normDelay = (us) => {
  // Tarayıcılarla aynı kural: 0 veya çok kısa GIF gecikmeleri 100 ms sayılır.
  const ms = us == null ? 0 : us / 1000;
  return ms < 20 ? 100 : Math.round(ms);
};

/**
 * Dosyayı çözer.
 * @param {File|Blob} file
 * @param {{maxFrames?:number, onProgress?:(done:number,total:number)=>void, signal?:{cancelled:boolean}}} opts
 * @returns {Promise<{name,type,animated,width,height,frames:{bitmap:ImageBitmap,delay:number}[],
 *   originalFrameCount:number, fileSize:number, note:string|null}>}
 */
export async function decodeImageFile(file, { maxFrames = DISPLAY_DEFAULTS.maxFrames, onProgress, signal } = {}) {
  if (!file) throw new ImageError('Dosya yok');
  if (file.size > MAX_UPLOAD_BYTES) throw new ImageError(`Dosya çok büyük (${formatBytes(file.size)}). En çok ${formatBytes(MAX_UPLOAD_BYTES)} olabilir.`);
  if (file.size === 0) throw new ImageError('Dosya boş');
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf, 0, Math.min(buf.byteLength, 4096));
  const type = sniffImageType(head);
  if (!type) throw new ImageError('Desteklenmeyen dosya. PNG, JPEG, GIF, WebP veya BMP seçin.');
  const name = String(file.name || 'gorsel').slice(0, 120);
  const base = { name, type, fileSize: file.size, note: null };

  if (mayBeAnimated(head) && typeof window.ImageDecoder === 'function') {
    let supported = true;
    try { supported = await window.ImageDecoder.isTypeSupported(type); } catch { /* varsay */ }
    if (supported) {
      const res = await decodeAnimated(buf, type, maxFrames, onProgress, signal).catch((e) => {
        if (e instanceof ImageError) throw e;
        console.warn('ImageDecoder başarısız, ilk kareye düşülüyor', e);
        return null;
      });
      if (res) return { ...base, ...res };
    }
  }

  // Durağan görüntü (ya da çözücü yoksa animasyonun ilk karesi)
  let bmp;
  try { bmp = await createImageBitmap(new Blob([buf], { type })); }
  catch { throw new ImageError('Görüntü çözülemedi. Dosya bozuk olabilir.'); }
  const { width, height } = bmp;
  let bitmap = bmp;
  const opts = bitmapOpts(width, height, MAX_SOURCE_EDGE_STILL);
  if (opts) { bitmap = await createImageBitmap(bmp, opts); bmp.close(); }
  const animatedLost = type === 'image/gif' && typeof window.ImageDecoder !== 'function';
  return {
    ...base, animated: false, width, height, originalFrameCount: 1,
    frames: [{ bitmap, delay: 100 }],
    note: animatedLost ? 'Bu sistemde animasyon çözücü yok; yalnızca ilk kare alındı.' : null,
  };
}

async function decodeAnimated(buf, type, maxFrames, onProgress, signal) {
  const dec = new window.ImageDecoder({ data: buf, type, preferAnimation: true });
  try {
    await dec.tracks.ready;
    await dec.completed.catch(() => {});
    const track = dec.tracks.selectedTrack;
    const count = Math.max(1, track?.frameCount || 1);
    const keep = new Set(pickFrameIndices(count, maxFrames));
    const list = [];
    let width = 0, height = 0;
    for (let i = 0; i < count; i++) {
      if (signal?.cancelled) throw new ImageError('İptal edildi');
      let result;
      try { result = await dec.decode({ frameIndex: i, completeFramesOnly: true }); }
      catch (e) { if (i === 0) throw e; break; } // bozuk kuyruk: çözülebilen kareler yeter
      const frame = result.image;
      try {
        if (!width) { width = frame.displayWidth; height = frame.displayHeight; }
        const bitmap = keep.has(i) ? await toSourceBitmap(frame, width, height, MAX_SOURCE_EDGE_ANIM) : null;
        list.push({ bitmap, delay: normDelay(frame.duration) });
      } finally { frame.close(); }
      onProgress?.(i + 1, count);
    }
    if (!list.length) throw new Error('kare yok');
    // Kesik dosyalarda seçilmemiş karelere denk gelebilir: eksikleri at.
    let frames = reduceFrames(list, maxFrames);
    if (frames.some((f) => !f.bitmap)) frames = reduceFrames(list.filter((f) => f.bitmap), maxFrames);
    const animated = frames.length > 1;
    return { animated, width, height, frames, originalFrameCount: list.length };
  } finally {
    dec.close();
  }
}

/** Kaynak karelerin belleğini bırakır. */
export function releaseSource(source) {
  for (const f of source?.frames || []) { try { f.bitmap?.close(); } catch { /* yok */ } }
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/**
 * Yeniden kullanılabilir çizim alanları.
 */
export function createWorkspace() {
  return { rot: canvas(1, 1), layer: canvas(1, 1), out: canvas(1, 1) };
}

/**
 * Tek kareyi ekran boyutuna işler.
 * @param {ImageBitmap} bitmap
 * @param {{width,height,fit,background,rotation,brightness,contrast,saturation,dither}} o
 * @returns {{orig:ImageData, dev:ImageData}} orig: ayarlı tam renk, dev: RGB565 taklidi
 */
export function renderFrame(bitmap, o, ws = createWorkspace()) {
  const W = o.width, H = o.height;
  // 1) Döndürme
  let src = bitmap;
  const rot = ((o.rotation || 0) % 360 + 360) % 360;
  if (rot) {
    const { width: rw, height: rh } = rotatedSize(bitmap.width, bitmap.height, rot);
    const c = ws.rot; c.width = rw; c.height = rh;
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, rw, rh);
    g.translate(rw / 2, rh / 2);
    g.rotate((rot * Math.PI) / 180);
    g.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    g.setTransform(1, 0, 0, 1, 0, 0);
    src = c;
  }
  // 2) Sığdırma (saydam katmana), 3) renk ayarı yalnızca görüntüye
  const r = fitRect(src.width, src.height, W, H, o.fit || 'cover');
  const layer = ws.layer; layer.width = W; layer.height = H;
  const lg = layer.getContext('2d', { willReadFrequently: true });
  lg.clearRect(0, 0, W, H);
  lg.imageSmoothingEnabled = true;
  lg.imageSmoothingQuality = 'high';
  lg.drawImage(src, r.sx, r.sy, r.sw, r.sh, r.dx, r.dy, r.dw, r.dh);
  if (o.brightness || o.contrast || o.saturation) {
    const id = lg.getImageData(0, 0, W, H);
    adjustPixels(id.data, o);
    lg.putImageData(id, 0, 0);
  }
  // 4) Arka plan rengi üzerine bindir
  const out = ws.out; out.width = W; out.height = H;
  const og = out.getContext('2d', { willReadFrequently: true });
  og.fillStyle = o.background || '#000000';
  og.fillRect(0, 0, W, H);
  og.drawImage(layer, 0, 0);
  const orig = og.getImageData(0, 0, W, H);
  // 5) Cihaz renk derinliği
  const dev = new ImageData(quantizeRgb565(orig.data, W, { dither: !!o.dither }), W, H);
  return { orig, dev };
}

/** ImageData → "data:image/png;base64,..." */
export function imageDataToPng(img, ws = createWorkspace()) {
  const c = ws.out; c.width = img.width; c.height = img.height;
  c.getContext('2d').putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

/**
 * Bütün kaynak kareleri işler.
 * @returns {{orig:ImageData, dev:ImageData, dataUrl:string, delay:number}[]}
 */
export function processSource(source, opts) {
  const ws = createWorkspace();
  return source.frames.map((f) => {
    const { orig, dev } = renderFrame(f.bitmap, opts, ws);
    return { orig, dev, dataUrl: imageDataToPng(dev, ws), delay: f.delay };
  });
}

/** dataUrl listesini <img> olarak yükler (kaynak bellekte yoksa önizleme için). */
export function loadImages(urls) {
  return Promise.all(urls.map((u) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = u;
  })));
}
