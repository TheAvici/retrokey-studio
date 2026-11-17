// Profiller / Cihaz / Ayarlar sayfalarının kullandığı saf yardımcılar (DOM yok, test edilebilir).
import { KEYS } from '../../shared/layout.js';
import { defaultKeymap } from '../../shared/profile.js';

/** Ana süreçteki ProfileStore.slugify ile aynı kural: profil kimliği addan türetilir. */
export function slugify(name) {
  const map = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', İ: 'i', Ö: 'o', Ş: 's', Ü: 'u' };
  const s = String(name).replace(/[çğıöşüÇĞİÖŞÜ]/g, (c) => map[c]).toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || 'profil';
}

/** Verilen ad mevcut profillerden biriyle aynı dosyaya düşer mi? (exceptId hariç) */
export function nameTaken(name, profiles, exceptId = null) {
  const id = slugify(name);
  return profiles.some((p) => p.id === id && p.id !== exceptId);
}

/** Çakışmayan bir ad üretir: "Ad", "Ad (2)", "Ad (3)"... (en çok 40 karakter) */
export function uniqueName(base, profiles) {
  const clean = String(base).trim().slice(0, 40) || 'Profil';
  if (!nameTaken(clean, profiles)) return clean;
  for (let n = 2; n < 1000; n++) {
    const suffix = ` (${n})`;
    const cand = clean.slice(0, 40 - suffix.length) + suffix;
    if (!nameTaken(cand, profiles)) return cand;
  }
  return clean;
}

/** Varsayılandan farklı atanmış tuş sayısı (temel + Fn katmanı). */
export function countRemapped(profile) {
  const def = defaultKeymap();
  let n = 0;
  for (const layer of ['base', 'fn']) {
    for (const k of KEYS) {
      const cur = profile?.keymap?.[layer]?.[k.id];
      if (cur != null && cur !== def[layer][k.id]) n++;
    }
  }
  return n;
}

export const hex = (n, width = 4) => (Number.isFinite(n) ? `0x${n.toString(16).toUpperCase().padStart(width, '0')}` : '—');

/** Bayt dizisini 16'şarlı satırlar halinde ofset + hex + ASCII olarak döker. */
export function hexDump(bytes, perLine = 16) {
  const lines = [];
  for (let i = 0; i < bytes.length; i += perLine) {
    const chunk = bytes.slice(i, i + perLine);
    const hx = chunk.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ').padEnd(perLine * 3 - 1, ' ');
    const asc = chunk.map((b) => (b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '.')).join('');
    lines.push(`${i.toString(16).toUpperCase().padStart(4, '0')}  ${hx}  ${asc}`);
  }
  return lines.join('\n');
}

/** Uzun HID yolunu tabloda göstermek için kısaltır (baş ve son korunur). */
export function shortenPath(p, max = 44) {
  const s = String(p ?? '');
  if (s.length <= max) return s;
  const head = Math.ceil((max - 1) * 0.55);
  return `${s.slice(0, head)}…${s.slice(s.length - (max - 1 - head))}`;
}

export function formatTime(ms, withMs = false) {
  const d = new Date(ms);
  const pad = (v, n = 2) => String(v).padStart(n, '0');
  const t = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return withMs ? `${t}.${pad(d.getMilliseconds(), 3)}` : t;
}

/** "18.11.2026 14:05" biçimi; geçersizse "—". */
export function formatDate(ms) {
  if (!Number.isFinite(ms)) return '—';
  const d = new Date(ms);
  const pad = (v) => String(v).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
