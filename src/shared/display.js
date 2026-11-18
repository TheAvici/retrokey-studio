// Klavye ekranı (1.06" renkli TFT) ile ilgili saf yardımcılar.
// UYARI: Çözünürlük ve görüntü biçimi resmi kaynaklarda bulunamadı. Varsayılan
// değerler tahmindir ve Ayarlar > Ekran bölümünden değiştirilebilir.

export const DISPLAY_DEFAULTS = {
  width: 160,
  height: 96,         // X68 LCD 160×96 (açık kaynak X68 projesi, MIT)
  maxFrames: 8,        // X68'e yüklenen GIF en çok 8 kare (aynı kaynak)
  minFrameDelay: 50,   // ms (cihaz 50–5000 ms kare süresi kabul ediyor)
  pixelFormat: 'rgb565be', // satır satır, büyük uçlu
};

export const DISPLAY_MODES = [
  { id: 'status', name: 'Durum (bağlantı, pil, kilitler)' },
  { id: 'clock', name: 'Saat' },
  { id: 'date', name: 'Tarih ve saat' },
  { id: 'image', name: 'Resim' },
  { id: 'gif', name: 'Animasyon (GIF)' },
  { id: 'off', name: 'Kapalı' },
];

export const FIT_MODES = [
  { id: 'cover', name: 'Doldur (kırp)' },
  { id: 'contain', name: 'Sığdır (kenar boşluğu)' },
  { id: 'stretch', name: 'Uzat' },
];

/**
 * Kaynak görüntünün hedef ekrana nasıl çizileceğini hesaplar.
 * @returns {{sx,sy,sw,sh,dx,dy,dw,dh}} canvas drawImage parametreleri
 */
export function fitRect(srcW, srcH, dstW, dstH, mode = 'cover') {
  if (srcW <= 0 || srcH <= 0) throw new Error('Geçersiz kaynak boyutu');
  if (mode === 'stretch') return { sx: 0, sy: 0, sw: srcW, sh: srcH, dx: 0, dy: 0, dw: dstW, dh: dstH };
  const sr = srcW / srcH, dr = dstW / dstH;
  if (mode === 'contain') {
    const k = sr > dr ? dstW / srcW : dstH / srcH;
    const dw = Math.round(srcW * k), dh = Math.round(srcH * k);
    return { sx: 0, sy: 0, sw: srcW, sh: srcH, dx: Math.floor((dstW - dw) / 2), dy: Math.floor((dstH - dh) / 2), dw, dh };
  }
  // cover
  let sw = srcW, sh = srcH;
  if (sr > dr) sw = Math.round(srcH * dr); else sh = Math.round(srcW / dr);
  return { sx: Math.floor((srcW - sw) / 2), sy: Math.floor((srcH - sh) / 2), sw, sh, dx: 0, dy: 0, dw: dstW, dh: dstH };
}

/** RGBA (Uint8ClampedArray/Uint8Array) → RGB565 bayt dizisi. */
export function rgbaToRgb565(rgba, littleEndian = true) {
  const n = rgba.length / 4;
  const out = new Uint8Array(n * 2);
  for (let i = 0; i < n; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    const v = ((r & 0xf8) << 8) | ((g & 0xfc) << 3) | (b >> 3);
    if (littleEndian) { out[i * 2] = v & 0xff; out[i * 2 + 1] = v >> 8; }
    else { out[i * 2] = v >> 8; out[i * 2 + 1] = v & 0xff; }
  }
  return out;
}

/** RGB565 → RGBA (önizleme: cihazda görüneceği renk kaybını göstermek için). */
export function rgb565ToRgba(buf, littleEndian = true) {
  const n = buf.length / 2;
  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const v = littleEndian ? buf[i * 2] | (buf[i * 2 + 1] << 8) : (buf[i * 2] << 8) | buf[i * 2 + 1];
    const r = (v >> 11) & 31, g = (v >> 5) & 63, b = v & 31;
    out[i * 4] = (r << 3) | (r >> 2); out[i * 4 + 1] = (g << 2) | (g >> 4);
    out[i * 4 + 2] = (b << 3) | (b >> 2); out[i * 4 + 3] = 255;
  }
  return out;
}

/** GIF karelerini cihaz sınırlarına indirger (eşit aralıklı seçim + gecikme birleştirme). */
export function reduceFrames(frames, maxFrames = DISPLAY_DEFAULTS.maxFrames, minDelay = DISPLAY_DEFAULTS.minFrameDelay) {
  if (!frames.length) return [];
  let list = frames.map((f) => ({ ...f, delay: Math.max(minDelay, f.delay || 100) }));
  if (list.length <= maxFrames) return list;
  const total = list.reduce((s, f) => s + f.delay, 0);
  const picked = pickFrameIndices(list.length, maxFrames).map((i) => ({ ...list[i] }));
  const each = Math.round(total / maxFrames);
  picked.forEach((f) => (f.delay = Math.max(minDelay, each)));
  return picked;
}

/** Bir görüntünün cihaza gönderilecek toplam bayt boyutu. */
export function payloadSize(width, height, frameCount = 1) {
  return width * height * 2 * frameCount;
}

/** En çok `maxFrames` kare kalacak şekilde eşit aralıklı seçilecek kare sıraları (reduceFrames ile aynı seçim). */
export function pickFrameIndices(count, maxFrames = DISPLAY_DEFAULTS.maxFrames) {
  if (count <= 0) return [];
  if (count <= maxFrames) return Array.from({ length: count }, (_, i) => i);
  const step = count / maxFrames;
  return Array.from({ length: maxFrames }, (_, i) => Math.floor(i * step));
}

/** Yükleme sınırı: ekrana gidecek görüntüler için yeterince büyük, belleği zorlamayacak kadar küçük. */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const ascii = (b, at, n) => String.fromCharCode(...b.slice(at, at + n));

/**
 * Dosyanın ilk baytlarından görüntü türünü bulur (uzantıya güvenmez).
 * @param {Uint8Array} b
 * @returns {'image/gif'|'image/png'|'image/jpeg'|'image/webp'|'image/bmp'|null}
 */
export function sniffImageType(b) {
  if (!b || b.length < 4) return null;
  if (b.length >= 6 && (ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a')) return 'image/gif';
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 3) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'image/webp';
  if (b.length >= 14 && b[0] === 0x42 && b[1] === 0x4d) return 'image/bmp';
  return null;
}

/** Hareketli olabilecek biçim mi? (GIF, animasyonlu WebP, APNG) — kesin kare sayısını çözücü verir. */
export function mayBeAnimated(b) {
  const type = sniffImageType(b);
  if (type === 'image/gif') return true;
  if (type === 'image/webp') return b.length > 20 && ascii(b, 12, 4) === 'VP8X' && (b[20] & 0x02) !== 0;
  if (type === 'image/png') {
    // APNG: acTL parçası IDAT'tan önce gelir.
    let i = 8;
    while (i + 8 <= b.length) {
      const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
      const name = ascii(b, i + 4, 4);
      if (name === 'acTL') return true;
      if (name === 'IDAT' || name === 'IEND') return false;
      i += 12 + len;
    }
  }
  return false;
}

/**
 * Parlaklık / karşıtlık / doygunluk ayarı (her biri -100..100). Yerinde değiştirir, alfa korunur.
 * @param {Uint8ClampedArray|Uint8Array} data RGBA
 */
export function adjustPixels(data, { brightness = 0, contrast = 0, saturation = 0 } = {}) {
  if (!brightness && !contrast && !saturation) return data;
  const b = brightness * 2.55;
  const c = Math.max(-254, Math.min(254, contrast * 2.55));
  const f = (259 * (c + 255)) / (255 * (259 - c));
  const s = 1 + saturation / 100;
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  for (let i = 0; i < data.length; i += 4) {
    let r = f * (data[i] - 128) + 128 + b;
    let g = f * (data[i + 1] - 128) + 128 + b;
    let bl = f * (data[i + 2] - 128) + 128 + b;
    if (s !== 1) {
      const y = 0.299 * r + 0.587 * g + 0.114 * bl;
      r = y + (r - y) * s; g = y + (g - y) * s; bl = y + (bl - y) * s;
    }
    data[i] = clamp(r); data[i + 1] = clamp(g); data[i + 2] = clamp(bl);
  }
  return data;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * Cihazın RGB565 renk derinliğini taklit eder: RGBA → RGB565 → RGBA (alfa 255 olur).
 * dither=true ise 4x4 Bayer düzenli titreşim uygulanır (renk geçişlerindeki bantlaşmayı azaltır).
 * @returns {Uint8ClampedArray} yeni dizi
 */
export function quantizeRgb565(rgba, width, { dither = false, littleEndian = true } = {}) {
  let src = rgba;
  if (dither) {
    src = new Uint8ClampedArray(rgba.length);
    const w = Math.max(1, width | 0);
    // Eşik 0..1 aralığında; 5/6 bitlik düzeye ölçeklenip yuvarlanır, sonra kesmeli dönüştürücüye
    // tam düzey değeri (q << 3 / q << 2) verilir.
    const q = (v, levels, t) => Math.min(levels, Math.floor((v * levels) / 255 + t));
    for (let p = 0, i = 0; i < rgba.length; i += 4, p++) {
      const t = (BAYER4[((Math.floor(p / w) & 3) << 2) | (p % w & 3)] + 0.5) / 16;
      src[i] = q(rgba[i], 31, t) << 3;
      src[i + 1] = q(rgba[i + 1], 63, t) << 2;
      src[i + 2] = q(rgba[i + 2], 31, t) << 3;
      src[i + 3] = 255;
    }
  }
  return rgb565ToRgba(rgbaToRgb565(src, littleEndian), littleEndian);
}

/** Toplam animasyon süresi (ms). */
export function totalDuration(frames) {
  return (frames || []).reduce((s, f) => s + (f.delay || 0), 0);
}

/** t (ms) anında gösterilecek kare sırası (döngülü). */
export function frameIndexAt(frames, t) {
  if (!frames?.length) return -1;
  const total = totalDuration(frames);
  if (total <= 0) return 0;
  let r = ((t % total) + total) % total;
  for (let i = 0; i < frames.length; i++) {
    if (r < frames[i].delay) return i;
    r -= frames[i].delay;
  }
  return frames.length - 1;
}

/** 0/90/180/270 dönüşten sonra kaynak boyutu. */
export function rotatedSize(w, h, rotation = 0) {
  return ((rotation % 360) + 360) % 180 === 90 ? { width: h, height: w } : { width: w, height: h };
}

/** Bayt sayısını Türkçe biçimde gösterir: "512 B", "25,0 KB", "1,25 MB". */
export function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(n / 1024 / 1024).toFixed(2).replace('.', ',')} MB`;
}
