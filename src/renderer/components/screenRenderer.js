// Klavye ekranının önizlemesini bir canvas'a çizer (cihaz çözünürlüğünde, piksel piksel).
const imgCache = new Map();
let cacheOwner = null;
function loadImg(url, owner) {
  if (owner !== cacheOwner) { imgCache.clear(); cacheOwner = owner; } // kare dizisi değişti: eski görüntüleri bırak
  let e = imgCache.get(url);
  if (!e) {
    e = { img: new Image(), ready: false };
    e.img.onload = () => { e.ready = true; };
    e.img.src = url;
    imgCache.set(url, e);
    if (imgCache.size > 200) imgCache.delete(imgCache.keys().next().value);
  }
  return e.ready ? e.img : null;
}

const DAYS = ['PAZ', 'PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT'];
const pad = (n) => String(n).padStart(2, '0');

export class ScreenRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.start = performance.now();
  }

  resize(w, h) {
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  /** @param {object} display profile.display  @param {object} info cihaz bilgisi */
  draw(display, info, now = performance.now()) {
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    const br = (display?.brightness ?? 80) / 100;
    const mode = display?.mode || 'status';
    const d = new Date();
    const fg = '#f3ead6', accent = '#e0662b', dim = '#8d8676';
    const font = (px) => `${Math.round(px)}px Pixel, monospace`;
    ctx.textBaseline = 'middle';

    if (mode === 'off') return;
    if (mode === 'image' || mode === 'gif') {
      const frames = display.frames || [];
      if (!frames.length) {
        ctx.fillStyle = dim; ctx.font = font(H * 0.22); ctx.textAlign = 'center';
        ctx.fillText('RESİM YOK', W / 2, H / 2);
      } else {
        let idx = 0;
        if (mode === 'gif' && frames.length > 1) {
          const total = frames.reduce((s, f) => s + f.delay, 0);
          let t = (now - this.start) % total;
          while (t >= frames[idx].delay) { t -= frames[idx].delay; idx++; }
        }
        const img = loadImg(frames[idx].dataUrl, frames);
        if (img) ctx.drawImage(img, 0, 0, W, H);
      }
    } else if (mode === 'clock') {
      let hh = d.getHours();
      const ampm = hh >= 12 ? 'PM' : 'AM';
      if (!display.clock24h) hh = hh % 12 || 12;
      const colon = d.getSeconds() % 2 ? ':' : ' ';
      ctx.textAlign = 'center'; ctx.fillStyle = fg; ctx.font = font(H * 0.62);
      ctx.fillText(`${pad(hh)}${colon}${pad(d.getMinutes())}`, W / 2, H * 0.46);
      ctx.fillStyle = accent; ctx.font = font(H * 0.2);
      ctx.fillText(display.clock24h ? `${pad(d.getSeconds())} SN` : ampm, W / 2, H * 0.86);
    } else if (mode === 'date') {
      ctx.textAlign = 'center';
      ctx.fillStyle = accent; ctx.font = font(H * 0.22);
      ctx.fillText(`${DAYS[d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`, W / 2, H * 0.22);
      ctx.fillStyle = fg; ctx.font = font(H * 0.5);
      ctx.fillText(`${pad(d.getHours())}:${pad(d.getMinutes())}`, W / 2, H * 0.64);
    } else { // status — gerçek X68 ana ekranına benzer: üstte bağlantı + pil, solda büyük saat, sağda tarih
      const conn = info?.connection || 'usb';
      const lvl = info?.battery?.level ?? 0;
      const u = W / 160; // 160×96 tabanına göre ölçek
      // üst şerit
      ctx.fillStyle = '#7fd48f';
      if (conn === 'usb') { ctx.font = font(H * 0.16); ctx.textAlign = 'left'; ctx.fillText('USB', 6 * u, H * 0.12); }
      else if (conn === 'bt') { ctx.font = font(H * 0.16); ctx.textAlign = 'left'; ctx.fillText('BT', 6 * u, H * 0.12); }
      else { for (let i = 0; i < 4; i++) ctx.fillRect((6 + i * 4) * u, H * 0.2 - (i + 1) * 2.4 * u, 3 * u, (i + 1) * 2.4 * u); } // sinyal çubukları
      // pil simgesi (sağ üst)
      const bw = 22 * u, bh = 10 * u, bx = W - bw - 9 * u, by = H * 0.12 - bh / 2;
      ctx.strokeStyle = fg; ctx.lineWidth = Math.max(1, u);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = fg; ctx.fillRect(bx + bw, by + bh * 0.3, 2 * u, bh * 0.4);
      ctx.fillStyle = lvl <= 20 ? '#d24a33' : '#7fd48f';
      ctx.fillRect(bx + 2 * u, by + 2 * u, Math.max(0, (bw - 4 * u) * lvl / 100), bh - 4 * u);
      // büyük saat
      ctx.textAlign = 'left'; ctx.fillStyle = fg; ctx.font = font(H * 0.5);
      ctx.fillText(`${pad(d.getHours())}:${pad(d.getMinutes())}`, 6 * u, H * 0.56);
      // tarih (sağ)
      ctx.textAlign = 'right'; ctx.font = font(H * 0.17); ctx.fillStyle = accent;
      ctx.fillText(`${pad(d.getDate())}.${pad(d.getMonth() + 1)}`, W - 6 * u, H * 0.46);
      ctx.fillStyle = dim; ctx.fillText(DAYS[d.getDay()], W - 6 * u, H * 0.64);
      // alt satır: büyük harf ve Win kilidi göstergeleri
      ctx.font = font(H * 0.16);
      ctx.textAlign = 'left'; ctx.fillStyle = info?.caps ? accent : dim;
      ctx.fillText(info?.caps ? 'ABC' : 'abc', 6 * u, H * 0.88);
      ctx.textAlign = 'right'; ctx.fillStyle = info?.winLock ? accent : dim;
      ctx.fillText(info?.winLock ? 'WIN KİLİT' : 'WIN', W - 6 * u, H * 0.88);
      if (info?.battery?.charging) { ctx.textAlign = 'center'; ctx.fillStyle = dim; ctx.fillText('ŞARJ', W / 2, H * 0.88); }
    }
    if (br < 1) { ctx.globalAlpha = 1 - br; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  }
}
