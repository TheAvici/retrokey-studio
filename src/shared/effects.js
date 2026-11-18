// Işık efektleri: X68'in kendi 20 ışık modu + arayüz önizlemesi için kare hesaplayıcı.
// Mod numaraları ve her modun desteklediği ayarlar VGN HUB web sürücüsünün koduyla aynıdır
// (bkz. docs/PROTOKOL.md §11). Gerçek efekti klavyenin firmware'i üretir; buradaki hesap
// yalnızca önizlemedir ve gerçek görünüme yalnızca yaklaşır.

/**
 * @typedef {{id:string, mode:number, name:string, color:boolean, multicolor:boolean,
 *   speed:boolean, direction:boolean, brightness:boolean, reactive?:boolean}} EffectDef
 */
const E = (id, mode, name, caps, extra = {}) => ({
  id, mode, name,
  color: caps.includes('c'), multicolor: caps.includes('m'), speed: caps.includes('s'), direction: caps.includes('d'),
  brightness: !extra.noBrightness, ...extra,
});

/** VGN HUB'daki sırayla ve VGN HUB'daki Türkçe adlarıyla. caps: c = renk, m = renkli mod, s = hız, d = yön. */
export const EFFECTS = [
  E('static', 0x06, 'Sürekli Açık', 'cm'),
  E('flow', 0x01, 'Akışı Takip Et', 'cmsd'),
  E('clouds', 0x02, 'Uçan Renkli Bulutlar', 'cmsd'),
  E('peak', 0x03, 'Zirve Dönüşü', 'cmsd'),
  E('judgement', 0x04, 'Işık Yargısı', 's'),
  E('breath', 0x05, 'Nefes', 'cms'),
  E('snowstep', 0x07, 'İzsiz Kar Adımı', 'cms', { reactive: true }),
  E('ripples', 0x08, 'Yükselen Dalgacıklar', 'cms', { reactive: true }),
  E('gallop', 0x09, 'Dörtnala Toz', 'cms'),
  E('darkwave', 0x0a, 'Karanlık Akım Dalgası', 'cms'),
  E('flowers', 0x0b, 'Çiçekler Açıyor', 's'),
  E('meteor', 0x0c, 'Ayı Kovalayan Meteor', 's'),
  E('wings', 0x0d, 'Kanat Açan Dapeng', 'cms'),
  E('river', 0x0e, 'Sichuan Akışı', 'cms'),
  E('rain', 0x0f, 'Yağmur Yağışı', 'cms'),
  E('leftright', 0x10, 'Sol-Sağ Şans', 'cm'),
  E('unity', 0x11, 'Amaç Birliği', ''),
  E('speedrush', 0x12, 'Hız Tutkusu', '', { reactive: true }),
  E('custom', 0x13, 'Özel (tuş tuş)', ''),
  E('off', 0x14, 'Kapalı', '', { noBrightness: true }),
];

export const EFFECT_BY_ID = Object.fromEntries(EFFECTS.map((e) => [e.id, e]));
export const EFFECT_BY_MODE = Object.fromEntries(EFFECTS.map((e) => [e.mode, e]));

/** X68'de yön yalnızca normal / ters. (Kimlikler eski profillerle uyum için right/left.) */
export const DIRECTIONS = [{ id: 'right', name: 'Normal' }, { id: 'left', name: 'Ters' }];

/**
 * Eski sürümlerin efekt kimlikleri → yeni X68 modları. multicolor verilmişse o da ayarlanır.
 * @type {Record<string, {effect:string, multicolor?:boolean}>}
 */
export const LEGACY_EFFECTS = Object.freeze({
  wave: { effect: 'flow', multicolor: false }, rainbow: { effect: 'flow', multicolor: true },
  spectrum: { effect: 'judgement' }, reactive: { effect: 'snowstep' }, ripple: { effect: 'ripples' },
  stars: { effect: 'meteor' }, snake: { effect: 'peak' }, scan: { effect: 'leftright' },
  pulse: { effect: 'breath' }, cross: { effect: 'ripples' }, spiral: { effect: 'clouds', multicolor: true },
  fire: { effect: 'darkwave' }, aurora: { effect: 'clouds', multicolor: true }, gradient: { effect: 'static', multicolor: true },
});

/** Parlaklık 5 kademe (X68: 0–4). Uygulamada %0/25/50/75/100. */
export const BRIGHTNESS_STEP = 25;

// ---------- renk yardımcıları ----------
export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return [0, 0, 0];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex([r, g, b]) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}
export function hsvToRgb(h, s, v) {
  h = ((h % 360) + 360) % 360;
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
export function isValidHex(hex) { return /^#[0-9a-f]{6}$/i.test(hex); }
const scale = ([r, g, b], k) => [r * k, g * k, b * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const BLACK = [0, 0, 0];

// deterministik sözde-rastgele (önizleme titremesin diye)
function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); return ((n ^ (n >>> 15)) >>> 0) / 4294967295; }

/**
 * Tepkili modların önizlemesi boş kalmasın diye, gerçek basış yoksa
 * birkaç "hayalet" basış üretir (yalnızca önizleme).
 */
function withGhostPresses(presses, keyCount, t, sp) {
  const recent = presses.filter((p) => t - p.time < 2.5);
  if (recent.length) return recent;
  const rate = 2.6 * sp, slot = Math.floor(t * rate), out = [];
  for (let s = slot - 7; s <= slot; s++) {
    if (s < 0) continue;
    out.push({ index: Math.floor(hash(s * 977 + 13) * keyCount), time: s / rate });
  }
  return out;
}

/**
 * Bir efekt karesini hesaplar.
 * @param {object} lighting {effect,color,multicolor,speed(1-5),brightness(0-100),direction,perKey}
 * @param {Array} keys layout.KEYS
 * @param {number} t saniye
 * @param {Array<{index:number,time:number}>} presses tepkili efektler için basışlar
 * @returns {string[]} her tuş için hex renk
 */
export function computeFrame(lighting, keys, t, presses = []) {
  const def = EFFECT_BY_ID[lighting.effect] || EFFECT_BY_ID.flow;
  const eff = def.id;
  const base = hexToRgb(lighting.color || '#e0662b');
  const multi = def.multicolor && !!lighting.multicolor;
  const bright = def.brightness ? clamp01((lighting.brightness ?? 100) / 100) : 0;
  const sp = def.speed ? 0.35 + ((lighting.speed ?? 3) - 1) * 0.4 : 0.9; // 0.35..1.95
  const rev = def.direction && lighting.direction === 'left' ? -1 : 1;
  const W = Math.max(...keys.map((k) => k.x + k.w)), H = 5;
  const n = keys.length;
  const center = [W / 2, 2.5];
  /** Renk kaynağı: renkli modda konum + zamana göre gökkuşağı, değilse ana renk. */
  const tint = (cx, cy, shift = 0) => (multi ? hsvToRgb((cx / W) * 300 + cy * 12 + shift, 1, 1) : base);
  const pressList = def.reactive ? withGhostPresses(presses, n, t, sp) : presses;

  const out = keys.map((k, i) => {
    const cx = k.x + k.w / 2, cy = k.y + 0.5;
    const px = rev > 0 ? cx / W : 1 - cx / W;
    switch (eff) {
      case 'off': return BLACK;
      case 'custom': return hexToRgb(lighting.perKey?.[k.id] || '#000000');
      case 'static': return tint(cx, cy);
      case 'flow': {
        if (multi) return hsvToRgb(px * 360 - t * sp * 120, 1, 1);
        const v = 0.5 + 0.5 * Math.sin((px * 2 - t * sp) * Math.PI * 2);
        return scale(base, 0.1 + 0.9 * v);
      }
      case 'clouds': {
        const v = Math.sin(cx * 0.55 - t * sp * 1.3 * rev) + Math.sin(cy * 1.1 + t * sp * 0.8) + Math.sin((cx + cy * 2) * 0.35 + t * sp * 0.5);
        const lvl = clamp01(0.5 + v / 4);
        return multi ? hsvToRgb(200 + v * 70 + t * sp * 30, 0.9, 0.25 + 0.75 * lvl) : scale(base, 0.15 + 0.85 * lvl);
      }
      case 'peak': {
        const a = Math.atan2((cy - center[1]) * 2.4, cx - center[0]);
        const sweep = ((a / (Math.PI * 2) + 1 - ((t * sp * 0.45 * rev) % 1)) % 1 + 1) % 1;
        const v = Math.pow(1 - sweep, 2.2);
        return scale(tint(cx, cy, t * sp * 60), 0.08 + 0.92 * v);
      }
      case 'judgement': return hsvToRgb(t * sp * 70, 1, 1);
      case 'breath': {
        const cyc = t * sp * 0.35;
        const v = 0.5 - 0.5 * Math.cos(cyc * Math.PI * 2);
        const c = multi ? hsvToRgb(Math.floor(cyc) * 67, 1, 1) : base;
        return scale(c, 0.05 + 0.95 * v);
      }
      case 'snowstep': {
        let v = 0;
        for (const p of pressList) {
          const age = t - p.time; if (age < 0 || age > 2.5 / sp) continue;
          if (p.index === k.index) v = Math.max(v, 1 - (age * sp) / 2.5);
        }
        return scale(tint(cx, cy, t * 40), v);
      }
      case 'ripples': {
        let v = 0;
        for (const p of pressList) {
          const age = t - p.time; if (age < 0 || age > 3 / sp) continue;
          const pk = keys[p.index]; if (!pk) continue;
          const d = Math.hypot(cx - (pk.x + pk.w / 2), (cy - (pk.y + 0.5)) * 1.2);
          v = Math.max(v, clamp01(1 - Math.abs(d - age * sp * 6)) * (1 - (age * sp) / 3));
        }
        return scale(tint(cx, cy, t * 40), v);
      }
      case 'gallop': {
        const head = ((t * sp * 0.45) % 1.3) - 0.15;
        const d = head - px;
        const trail = d >= 0 && d < 0.35 ? Math.pow(1 - d / 0.35, 1.6) : 0;
        const dust = d > 0 && d < 0.5 && hash(i * 31 + Math.floor(t * sp * 12)) > 0.7 ? 0.45 : 0;
        return scale(tint(cx, cy), Math.max(trail, dust));
      }
      case 'darkwave': {
        const s = Math.sin((px * 1.6 - t * sp * 0.6) * Math.PI * 2 + cy * 0.6);
        const v = 0.04 + 0.96 * Math.pow(clamp01(s), 6);
        return scale(tint(cx, cy, t * 30), v);
      }
      case 'flowers': {
        let best = BLACK, bv = 0;
        const period = 2.2 / sp, slot = Math.floor(t / period);
        for (let s = slot - 1; s <= slot; s++) {
          for (let f = 0; f < 3; f++) {
            const seed = s * 7 + f;
            const fx = hash(seed * 191) * W, fy = hash(seed * 307) * H;
            const age = (t - (s * period + f * period * 0.3)) / period; if (age < 0 || age > 1.4) continue;
            const d = Math.hypot(cx - fx, (cy - fy) * 1.4);
            const v = clamp01(1 - Math.abs(d - age * 3.2) / 0.9) * (1 - age / 1.4);
            if (v > bv) { bv = v; best = hsvToRgb(hash(seed * 53) * 360, 0.85, 1); }
          }
        }
        return scale(best, bv);
      }
      case 'meteor': {
        let v = 0, hue = 0;
        for (let m = 0; m < 6; m++) {
          const life = 1.6 / sp, ph = t / life + m / 6, slot = Math.floor(ph);
          const sx = hash(slot * 41 + m) * (W + 6) - 3;
          const prog = (ph % 1) * (H + 5) - 1;
          const along = (cy - prog) * -1; // kuyruk yukarıda
          const off = Math.abs((cx - sx) - (cy - prog) * 0.9);
          if (along >= 0 && along < 3.5 && off < 1.3) {
            const k2 = (1 - along / 3.5) * (1 - off / 1.3);
            if (k2 > v) { v = k2; hue = hash(slot * 17 + m) * 360; }
          }
        }
        return hsvToRgb(hue, 0.55, v);
      }
      case 'wings': {
        const dx = Math.abs(cx - center[0]) / (W / 2);
        const front = (t * sp * 0.5) % 1.2;
        const v = clamp01(1 - Math.abs(dx - front) * 4) + (dx < front ? 0.12 : 0);
        return scale(tint(cx, cy, t * 40), clamp01(v));
      }
      case 'river': {
        const lane = Math.sin(cy * 1.7) * 0.6;
        const v = 0.5 + 0.5 * Math.sin((cx * 0.7 + lane) - t * sp * 3);
        return scale(tint(cx + t * sp * 4, cy), 0.12 + 0.88 * Math.pow(v, 2));
      }
      case 'rain': {
        const col = Math.round(cx * 2);
        const offs = hash(col * 131) * 6;
        const drop = (t * sp * 2 + offs) % 7;
        const d = drop - cy;
        return d >= 0 && d < 1.5 ? scale(tint(cx, cy), 1 - d / 1.5) : BLACK;
      }
      case 'leftright': {
        const left = cx < center[0];
        const ph = Math.floor(t * 1.1) % 2 === 0;
        const v = left === ph ? 1 : 0.08;
        return scale(tint(cx, cy), v);
      }
      case 'unity': {
        const d = Math.abs(cx - center[0]) / (W / 2);
        const ph = (t * 0.5) % 1;
        const v = clamp01(1 - Math.abs(d - (1 - ph)) * 3);
        return scale(hsvToRgb(t * 25, 0.9, 1), 0.15 + 0.85 * v);
      }
      case 'speedrush': {
        const recent = pressList.filter((p) => t - p.time >= 0 && t - p.time < 2).length;
        const level = clamp01(recent / 6);
        const lit = (cx / W) <= 0.12 + level * 0.88;
        return lit ? mix([40, 220, 90], [255, 40, 40], cx / W) : scale([40, 220, 90], 0.06);
      }
      default: return base;
    }
  });
  return out.map((c) => rgbToHex(scale(c, bright)));
}
