// Işık efektleri: liste + arayüz önizlemesi için kare hesaplayıcı.
// Gerçek klavyede efektleri firmware üretir; buradaki hesap yalnızca önizlemedir.
// Klavyenin 18 efekti olduğu biliniyor; isimler özgündür, sıra protokol çözülünce eşlenecek.

export const EFFECTS = [
  { id: 'off', name: 'Kapalı', color: false, speed: false, direction: false },
  { id: 'static', name: 'Sabit', color: true, speed: false, direction: false },
  { id: 'breath', name: 'Nefes', color: true, speed: true, direction: false },
  { id: 'spectrum', name: 'Renk Döngüsü', color: false, speed: true, direction: false },
  { id: 'wave', name: 'Dalga', color: true, speed: true, direction: true },
  { id: 'rainbow', name: 'Gökkuşağı Dalgası', color: false, speed: true, direction: true },
  { id: 'reactive', name: 'Tepkili', color: true, speed: true, direction: false },
  { id: 'ripple', name: 'Halka', color: true, speed: true, direction: false },
  { id: 'rain', name: 'Yağmur', color: true, speed: true, direction: false },
  { id: 'stars', name: 'Yıldızlar', color: true, speed: true, direction: false },
  { id: 'snake', name: 'Yılan', color: true, speed: true, direction: true },
  { id: 'scan', name: 'Tarama', color: true, speed: true, direction: true },
  { id: 'pulse', name: 'Nabız', color: true, speed: true, direction: false },
  { id: 'cross', name: 'Artı', color: true, speed: true, direction: false },
  { id: 'spiral', name: 'Sarmal', color: false, speed: true, direction: true },
  { id: 'fire', name: 'Kor', color: false, speed: true, direction: false },
  { id: 'aurora', name: 'Kutup Işığı', color: false, speed: true, direction: true },
  { id: 'gradient', name: 'Gün Batımı', color: false, speed: false, direction: false },
  { id: 'custom', name: 'Tuş Tuş (Özel)', color: false, speed: false, direction: false },
];

export const EFFECT_BY_ID = Object.fromEntries(EFFECTS.map((e) => [e.id, e]));
export const DIRECTIONS = [
  { id: 'right', name: 'Sağa' }, { id: 'left', name: 'Sola' },
  { id: 'down', name: 'Aşağı' }, { id: 'up', name: 'Yukarı' },
];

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

// deterministik sözde-rastgele (önizleme titremesin diye)
function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); return ((n ^ (n >>> 15)) >>> 0) / 4294967295; }

/**
 * Bir efekt karesini hesaplar.
 * @param {object} lighting {effect,color,speed(1-5),brightness(0-100),direction,perKey}
 * @param {Array} keys layout.KEYS
 * @param {number} t saniye
 * @param {Array<{index:number,time:number}>} presses tepkili efektler için basışlar
 * @returns {string[]} her tuş için hex renk
 */
export function computeFrame(lighting, keys, t, presses = []) {
  const eff = lighting.effect;
  const base = hexToRgb(lighting.color || '#e0662b');
  const bright = Math.max(0, Math.min(100, lighting.brightness ?? 100)) / 100;
  const sp = 0.35 + ((lighting.speed ?? 3) - 1) * 0.4; // 0.35..1.95
  const dir = lighting.direction || 'right';
  const W = Math.max(...keys.map((k) => k.x + k.w)), H = 5;
  const axis = (k) => {
    const cx = k.x + k.w / 2, cy = k.y + 0.5;
    return dir === 'right' ? cx / W : dir === 'left' ? 1 - cx / W : dir === 'down' ? cy / H : 1 - cy / H;
  };
  const out = keys.map((k, i) => {
    const cx = k.x + k.w / 2, cy = k.y + 0.5;
    switch (eff) {
      case 'off': return [0, 0, 0];
      case 'static': return base;
      case 'custom': return hexToRgb(lighting.perKey?.[k.id] || '#000000');
      case 'breath': return scale(base, 0.08 + 0.92 * (0.5 - 0.5 * Math.cos(t * sp * 2)));
      case 'spectrum': return hsvToRgb(t * sp * 60, 1, 1);
      case 'wave': { const p = axis(k); const v = 0.5 + 0.5 * Math.sin((p * 2 - t * sp) * Math.PI * 2); return scale(base, 0.1 + 0.9 * v); }
      case 'rainbow': return hsvToRgb(axis(k) * 360 - t * sp * 120, 1, 1);
      case 'scan': { const p = axis(k); const pos = (t * sp * 0.5) % 1.4 - 0.2; const d = Math.abs(p - pos); return scale(base, Math.max(0.05, 1 - d * 6)); }
      case 'snake': { const order = k.index / keys.length; const head = (t * sp * 0.3) % 1; let d = head - order; if (d < 0) d += 1; return d < 0.12 ? scale(base, 1 - d / 0.12) : [0, 0, 0]; }
      case 'pulse': { const r = ((t * sp * 0.6) % 1) * 12; const d = Math.hypot(cx - W / 2, (cy - 2.5) * 1.2); return scale(base, Math.max(0, 1 - Math.abs(d - r) / 1.5)); }
      case 'cross': { const ccx = W / 2 + Math.sin(t * sp) * W * 0.35, ccy = 2.5 + Math.cos(t * sp * 0.7) * 1.8; const d = Math.min(Math.abs(cx - ccx), Math.abs(cy - ccy)); return scale(base, Math.max(0, 1 - d * 1.2)); }
      case 'spiral': { const a = Math.atan2(cy - 2.5, (cx - W / 2) / 2.5); return hsvToRgb((a * 180) / Math.PI + t * sp * 120 * (dir === 'left' ? -1 : 1), 1, 1); }
      case 'stars': { const slot = Math.floor(t * sp * 1.5); const ph = (t * sp * 1.5) % 1; const on = hash(i * 7919 + slot) > 0.82; return on ? scale(base, Math.sin(ph * Math.PI)) : [0, 0, 0]; }
      case 'rain': { const col = Math.round(cx * 2); const off = hash(col * 131) * 5; const drop = ((t * sp * 2 + off) % 6); const d = drop - cy; return d >= 0 && d < 1.5 ? scale(base, 1 - d / 1.5) : [0, 0, 0]; }
      case 'fire': { const flick = hash(i * 13 + Math.floor(t * sp * 8)); const heat = Math.max(0, (cy / H) * 1.1 - 0.15 + flick * 0.35); return mix([20, 0, 0], heat > 0.6 ? [255, 200, 60] : [230, 70, 10], Math.min(1, heat)); }
      case 'aurora': { const v = Math.sin(axis(k) * 6 + t * sp) * 0.5 + Math.sin(cy * 1.3 - t * sp * 0.7) * 0.5; return hsvToRgb(140 + v * 70, 0.85, 0.55 + 0.45 * Math.abs(v)); }
      case 'gradient': return mix([255, 120, 40], [120, 40, 160], cx / W);
      case 'reactive':
      case 'ripple': {
        let v = 0;
        for (const p of presses) {
          const age = t - p.time; if (age < 0 || age > 3 / sp) continue;
          const pk = keys[p.index]; if (!pk) continue;
          if (eff === 'reactive') { if (pk.index === k.index) v = Math.max(v, 1 - age * sp / 3); }
          else { const d = Math.hypot(cx - (pk.x + pk.w / 2), cy - (pk.y + 0.5)); const r = age * sp * 6; v = Math.max(v, Math.max(0, 1 - Math.abs(d - r)) * (1 - age * sp / 3)); }
        }
        return scale(base, v);
      }
      default: return base;
    }
  });
  return out.map((c) => rgbToHex(scale(c, bright)));
}
