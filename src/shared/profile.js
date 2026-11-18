// Profil şeması: bir profil klavyenin tüm ayarlarını taşır.
import { KEYS, KEY_BY_ID, DEFAULT_FN_LAYER } from './layout.js';
import { EFFECT_BY_ID, DIRECTIONS, LEGACY_EFFECTS, BRIGHTNESS_STEP, isValidHex } from './effects.js';
import { isValidAction, ACTION_BY_CODE } from './keycodes.js';
import { DISPLAY_MODES, DISPLAY_DEFAULTS } from './display.js';

export const PROFILE_FORMAT = 'retrokey-profile';
export const PROFILE_VERSION = 1;
export const POLLING_RATES = [125, 250, 500, 1000];
export const SLEEP_OPTIONS = [0, 1, 3, 5, 10, 30]; // dakika, 0 = kapalı
export const MAX_MACROS = 32;
export const MAX_MACRO_STEPS = 256;
export const MAX_FRAME_DATAURL = 400 * 1024; // kare başına en çok ~400 KB (60 kare ≈ 24 MB, içe aktarma sınırının altında)

export function defaultKeymap() {
  const base = Object.fromEntries(KEYS.map((k) => [k.id, k.code]));
  const fn = {};
  for (const k of KEYS) fn[k.id] = DEFAULT_FN_LAYER[k.id] ?? k.code;
  fn.fn = 'Fn';
  return { base, fn };
}

export function defaultProfile(name = 'Varsayılan') {
  return {
    format: PROFILE_FORMAT,
    version: PROFILE_VERSION,
    name,
    lighting: {
      effect: 'flow', color: '#e0662b', multicolor: false, speed: 3, brightness: 75, direction: 'right',
      perKey: Object.fromEntries(KEYS.map((k) => [k.id, k.tone === 'enter' ? '#4caf50' : (k.tone === 'esc' || k.tone === 'arrow') ? '#ff6f8a' : k.kind === 'alpha' ? '#f2efe6' : '#c9a86a'])),
      sideLight: { enabled: true, color: '#e0662b' },
    },
    keymap: defaultKeymap(),
    macros: [],
    display: { mode: 'status', clock24h: true, brightness: 80, imageName: null, frames: [], fit: 'cover' },
    settings: { pollingRate: 1000, sleepMinutes: 5, debounceMs: 5, winLock: false, nkro: true },
  };
}

const clampInt = (v, lo, hi, def) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : def);

/**
 * Bir profili doğrular ve eksik alanları varsayılanlarla tamamlar.
 * Hatalı alanlar düzeltilir, düzeltilemeyecek bir yapı varsa hata fırlatılır.
 * @returns {{profile: object, warnings: string[]}}
 */
export function normalizeProfile(input) {
  if (!input || typeof input !== 'object') throw new Error('Profil bir nesne olmalı');
  if (input.format && input.format !== PROFILE_FORMAT) throw new Error('Bu dosya bir RetroKey profili değil');
  if (input.version && input.version > PROFILE_VERSION) throw new Error('Profil bu sürümden daha yeni bir uygulamayla kaydedilmiş');
  const warnings = [];
  const d = defaultProfile(typeof input.name === 'string' && input.name.trim() ? input.name.trim().slice(0, 40) : 'Adsız profil');
  const p = structuredClone(d);

  // lighting
  const L = input.lighting || {};
  if (typeof L.multicolor === 'boolean') p.lighting.multicolor = L.multicolor;
  if (typeof L.effect === 'string' && Object.hasOwn(EFFECT_BY_ID, L.effect)) p.lighting.effect = L.effect;
  else if (typeof L.effect === 'string' && Object.hasOwn(LEGACY_EFFECTS, L.effect)) {
    // Eski sürümün efekt kimliği: en yakın X68 moduna çevir
    const m = LEGACY_EFFECTS[L.effect];
    p.lighting.effect = m.effect;
    if (typeof m.multicolor === 'boolean') p.lighting.multicolor = m.multicolor;
  } else if (L.effect) warnings.push(`Bilinmeyen efekt: ${L.effect}`);
  if (isValidHex(L.color)) p.lighting.color = L.color.toLowerCase();
  p.lighting.speed = clampInt(L.speed, 1, 5, d.lighting.speed);
  // X68'de parlaklık 5 kademe: en yakın %25'e yuvarla
  p.lighting.brightness = Math.round(clampInt(L.brightness, 0, 100, d.lighting.brightness) / BRIGHTNESS_STEP) * BRIGHTNESS_STEP;
  if (DIRECTIONS.some((x) => x.id === L.direction)) p.lighting.direction = L.direction;
  else if (L.direction === 'up') p.lighting.direction = 'left';
  if (L.perKey && typeof L.perKey === 'object') {
    for (const [id, c] of Object.entries(L.perKey)) {
      if (Object.hasOwn(KEY_BY_ID, id) && isValidHex(c)) p.lighting.perKey[id] = c.toLowerCase();
    }
  }
  if (L.sideLight) {
    p.lighting.sideLight.enabled = !!L.sideLight.enabled;
    if (isValidHex(L.sideLight.color)) p.lighting.sideLight.color = L.sideLight.color.toLowerCase();
  }

  // macros (keymap doğrulamasından önce, makro eylemleri için)
  if (Array.isArray(input.macros)) {
    for (const m of input.macros.slice(0, MAX_MACROS)) {
      const nm = normalizeMacro(m);
      if (!nm) warnings.push('Hatalı bir makro atlandı');
      else if (p.macros.some((x) => x.id === nm.id)) warnings.push(`Yinelenen makro kimliği atlandı: ${nm.id}`);
      else p.macros.push(nm);
    }
  }

  // keymap
  for (const layer of ['base', 'fn']) {
    const src = input.keymap?.[layer];
    if (!src) continue;
    for (const [id, code] of Object.entries(src)) {
      if (!Object.hasOwn(KEY_BY_ID, id)) continue;
      if (isValidAction(code, p.macros)) p.keymap[layer][id] = code;
      else warnings.push(`${layer}/${id}: geçersiz eylem "${code}" varsayılana döndü`);
    }
  }
  // Fn tuşu temel katmanda Fn olarak kalmalı, yoksa Fn katmanına erişilemez
  if (p.keymap.base.fn !== 'Fn') { warnings.push('Fn tuşu korunmak için Fn olarak bırakıldı'); p.keymap.base.fn = 'Fn'; }

  // display
  const D = input.display || {};
  if (DISPLAY_MODES.some((m) => m.id === D.mode)) p.display.mode = D.mode;
  p.display.clock24h = D.clock24h !== false;
  p.display.brightness = clampInt(D.brightness, 0, 100, d.display.brightness);
  if (['cover', 'contain', 'stretch'].includes(D.fit)) p.display.fit = D.fit;
  if (typeof D.imageName === 'string') p.display.imageName = D.imageName.slice(0, 120);
  if (Array.isArray(D.frames)) {
    p.display.frames = D.frames
      .filter((f) => f && typeof f.dataUrl === 'string' && f.dataUrl.startsWith('data:image/png;base64,') && f.dataUrl.length <= MAX_FRAME_DATAURL)
      .slice(0, DISPLAY_DEFAULTS.maxFrames)
      .map((f) => ({ dataUrl: f.dataUrl, delay: clampInt(f.delay, DISPLAY_DEFAULTS.minFrameDelay, 10000, 100) }));
  }

  // settings
  const S = input.settings || {};
  p.settings.pollingRate = POLLING_RATES.includes(+S.pollingRate) ? +S.pollingRate : d.settings.pollingRate;
  p.settings.sleepMinutes = SLEEP_OPTIONS.includes(+S.sleepMinutes) ? +S.sleepMinutes : d.settings.sleepMinutes;
  p.settings.debounceMs = clampInt(S.debounceMs, 1, 20, d.settings.debounceMs);
  p.settings.winLock = !!S.winLock;
  p.settings.nkro = S.nkro !== false;

  return { profile: p, warnings };
}

export function normalizeMacro(m) {
  if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !/^[a-z0-9-]{1,40}$/i.test(m.id)) return null;
  const steps = Array.isArray(m.steps) ? m.steps : [];
  const clean = [];
  for (const s of steps.slice(0, MAX_MACRO_STEPS)) {
    if (s?.type === 'delay') clean.push({ type: 'delay', ms: clampInt(s.ms, 1, 60000, 50) });
    else if ((s?.type === 'down' || s?.type === 'up') && typeof s.code === 'string' && Object.hasOwn(ACTION_BY_CODE, s.code)) clean.push({ type: s.type, code: s.code });
  }
  return {
    id: m.id,
    name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 40) : 'Makro',
    repeat: ['once', 'hold', 'toggle', 'count'].includes(m.repeat) ? m.repeat : 'once',
    count: clampInt(m.count, 1, 99, 1),
    steps: clean,
  };
}

export function serializeProfile(p) {
  return JSON.stringify({ ...p, format: PROFILE_FORMAT, version: PROFILE_VERSION }, null, 2);
}

export function parseProfile(text) {
  let obj;
  try { obj = JSON.parse(text); } catch { throw new Error('Dosya geçerli JSON değil'); }
  return normalizeProfile(obj);
}

/** Makro adımlarının toplam süresi (ms). */
export function macroDuration(macro) {
  return macro.steps.reduce((s, x) => s + (x.type === 'delay' ? x.ms : 0), 0);
}
