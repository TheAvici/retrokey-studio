// Klavye ekranı (1.06" renkli TFT) ile ilgili saf yardımcılar.
// UYARI: Çözünürlük ve görüntü biçimi resmi kaynaklarda bulunamadı. Varsayılan
// değerler tahmindir ve Ayarlar > Ekran bölümünden değiştirilebilir.

export const DISPLAY_DEFAULTS = {
  width: 160,
  height: 80,
  maxFrames: 60,       // GIF için en çok kare (tahmin)
  minFrameDelay: 40,   // ms (25 fps)
  pixelFormat: 'rgb565le',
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
  const step = list.length / maxFrames;
  const picked = [];
  for (let i = 0; i < maxFrames; i++) picked.push({ ...list[Math.floor(i * step)] });
  const each = Math.round(total / maxFrames);
  picked.forEach((f) => (f.delay = Math.max(minDelay, each)));
  return picked;
}

/** Bir görüntünün cihaza gönderilecek toplam bayt boyutu. */
export function payloadSize(width, height, frameCount = 1) {
  return width * height * 2 * frameCount;
}
