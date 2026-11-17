// Makro yardımcıları (saf mantık, DOM'suz): kayıt, metinden makro, gecikme birleştirme,
// tuş atamalarından makro referanslarını temizleme.
import { ACTION_BY_CODE } from './keycodes.js';
import { MAX_MACRO_STEPS } from './profile.js';

export const MAX_DELAY_MS = 60000;

/** Tarayıcı KeyboardEvent.code → eylem kodu farklı olanlar. */
const EVENT_ALIASES = {
  NumpadEnter: 'Enter',
  Numpad0: 'Digit0', Numpad1: 'Digit1', Numpad2: 'Digit2', Numpad3: 'Digit3', Numpad4: 'Digit4',
  Numpad5: 'Digit5', Numpad6: 'Digit6', Numpad7: 'Digit7', Numpad8: 'Digit8', Numpad9: 'Digit9',
  NumpadSubtract: 'Minus', NumpadDecimal: 'Period', NumpadDivide: 'Slash',
  OSLeft: 'MetaLeft', OSRight: 'MetaRight',
  AudioVolumeUp: 'VolumeUp', AudioVolumeDown: 'VolumeDown', AudioVolumeMute: 'VolumeMute',
  VolumeUp: 'VolumeUp', VolumeDown: 'VolumeDown', VolumeMute: 'VolumeMute',
  MediaTrackNext: 'MediaNext', MediaTrackPrevious: 'MediaPrev',
  LaunchApp2: 'LaunchCalc', LaunchMail: 'LaunchMail', BrowserHome: 'LaunchBrowser', LaunchApp1: 'MyComputer',
  IntlBackslash: 'Backslash',
};

/** KeyboardEvent.code değerini eylem koduna çevirir; karşılığı yoksa null. */
export function eventCodeToAction(code) {
  if (typeof code !== 'string' || !code) return null;
  const c = EVENT_ALIASES[code] ?? code;
  if (c === 'Fn' || c === 'Disabled') return null;
  return c in ACTION_BY_CODE ? c : null;
}

const clampDelay = (ms) => Math.min(MAX_DELAY_MS, Math.max(1, Math.round(ms)));

/**
 * Canlı makro kaydedici. push() ile tuş olayları verilir, steps her an güncel adımları tutar.
 * @param {{recordDelays?:boolean, fixedDelay?:number, maxSteps?:number, minDelay?:number}} opts
 */
export function createRecorder({ recordDelays = true, fixedDelay = 0, maxSteps = MAX_MACRO_STEPS, minDelay = 1 } = {}) {
  const held = new Set();
  let lastT = null;
  const rec = {
    steps: [],
    held,
    full: false,
    /**
     * @param {'down'|'up'} type
     * @param {string} code eylem kodu
     * @param {number} t ms cinsinden zaman damgası
     * @returns {boolean} adım eklendiyse true
     */
    push(type, code, t) {
      if (rec.full || !code || (type !== 'down' && type !== 'up')) return false;
      if (type === 'down' && held.has(code)) return false;           // otomatik tekrar
      const needed = [];
      if (type === 'up' && !held.has(code)) needed.push({ type: 'down', code }); // ör. PrintScreen yalnızca keyup üretir
      needed.push({ type, code });
      let delay = 0;
      if (lastT !== null && rec.steps.length) {
        if (recordDelays) { const d = t - lastT; if (d >= minDelay) delay = clampDelay(d); }
        else if (fixedDelay > 0) delay = clampDelay(fixedDelay);
      }
      const total = needed.length + (delay ? 1 : 0);
      // Basılı tuşları bırakabilmek için yer ayır
      const heldAfter = type === 'down' ? held.size + 1 : (held.has(code) ? held.size - 1 : held.size);
      if (rec.steps.length + total + heldAfter > maxSteps) { rec.full = true; return false; }
      if (delay) rec.steps.push({ type: 'delay', ms: delay });
      rec.steps.push(...needed);
      if (type === 'down') held.add(code); else held.delete(code);
      lastT = t;
      return true;
    },
    /** Kaydı bitirir: hâlâ basılı tuşlar için bırakma adımı ekler. */
    finish() {
      for (const code of held) rec.steps.push({ type: 'up', code });
      held.clear();
      return rec.steps;
    },
  };
  return rec;
}

/** Olay listesini ([{type, code, t}]) adımlara çevirir. */
export function eventsToSteps(events, opts = {}) {
  const rec = createRecorder(opts);
  for (const e of events) rec.push(e.type, e.code, e.t);
  return rec.finish();
}

/** Ardışık gecikmeleri birleştirir, 0 ms gecikmeleri atar. Yeni dizi döndürür. */
export function mergeDelays(steps) {
  const out = [];
  for (const s of steps) {
    if (s.type === 'delay') {
      const ms = Math.round(+s.ms || 0);
      if (ms <= 0) continue;
      const prev = out[out.length - 1];
      if (prev?.type === 'delay') prev.ms = Math.min(MAX_DELAY_MS, prev.ms + ms);
      else out.push({ type: 'delay', ms: Math.min(MAX_DELAY_MS, ms) });
    } else out.push({ ...s });
  }
  return out;
}

/** Adım dizisindeki tutarsızlıklar: sonda basılı kalan tuşlar, basılmadan bırakılanlar. */
export function analyzeSteps(steps) {
  const held = new Set();
  const orphanUps = [];
  for (const s of steps) {
    if (s.type === 'down') held.add(s.code);
    else if (s.type === 'up') { if (held.has(s.code)) held.delete(s.code); else orphanUps.push(s.code); }
  }
  return { heldAtEnd: [...held], orphanUps };
}

// ABD düzeni: karakter → [kod, shift]
const CHAR_MAP = (() => {
  const m = new Map();
  for (const c of 'abcdefghijklmnopqrstuvwxyz') { m.set(c, [`Key${c.toUpperCase()}`, false]); m.set(c.toUpperCase(), [`Key${c.toUpperCase()}`, true]); }
  for (const d of '0123456789') m.set(d, [`Digit${d}`, false]);
  const pairs = [
    ['-', '_', 'Minus'], ['=', '+', 'Equal'], ['[', '{', 'BracketLeft'], [']', '}', 'BracketRight'],
    ['\\', '|', 'Backslash'], [';', ':', 'Semicolon'], ["'", '"', 'Quote'], [',', '<', 'Comma'],
    ['.', '>', 'Period'], ['/', '?', 'Slash'], ['`', '~', 'Backquote'],
  ];
  for (const [plain, shifted, code] of pairs) { m.set(plain, [code, false]); m.set(shifted, [code, true]); }
  '!@#$%^&*()'.split('').forEach((c, i) => m.set(c, [`Digit${'1234567890'[i]}`, true]));
  m.set(' ', ['Space', false]);
  m.set('\n', ['Enter', false]);
  m.set('\t', ['Tab', false]);
  return m;
})();

/**
 * Metni tuş vuruşlarına çevirir (ABD düzeni). Büyük harf/semboller için Shift kullanılır.
 * @param {string} text
 * @param {{delay?:number}} opts delay: vuruşlar arası gecikme (ms, 0 = yok)
 * @returns {{steps:object[], skipped:string[]}}
 */
export function textToSteps(text, { delay = 0 } = {}) {
  const steps = [];
  const skipped = [];
  const chars = [...String(text ?? '').replace(/\r\n?/g, '\n')];
  let first = true;
  for (const ch of chars) {
    const hit = CHAR_MAP.get(ch);
    if (!hit) { if (!skipped.includes(ch)) skipped.push(ch); continue; }
    const [code, shift] = hit;
    if (!first && delay > 0) steps.push({ type: 'delay', ms: clampDelay(delay) });
    first = false;
    if (shift) steps.push({ type: 'down', code: 'ShiftLeft' });
    steps.push({ type: 'down', code }, { type: 'up', code });
    if (shift) steps.push({ type: 'up', code: 'ShiftLeft' });
  }
  return { steps, skipped };
}

/**
 * Bir makroya işaret eden tuş atamalarını varsayılana döndürür (yerinde değiştirir).
 * @param {{base:object, fn:object}} keymap
 * @param {string} macroId
 * @param {{base:object, fn:object}} defaults defaultKeymap()
 * @returns {number} temizlenen atama sayısı
 */
export function clearMacroRefs(keymap, macroId, defaults) {
  const ref = `Macro:${macroId}`;
  let n = 0;
  for (const layer of ['base', 'fn']) {
    for (const [id, code] of Object.entries(keymap[layer] || {})) {
      if (code === ref) { keymap[layer][id] = defaults[layer][id]; n++; }
    }
  }
  return n;
}

/** Bir makronun atandığı tuşlar: [{layer, id}] */
export function macroRefs(keymap, macroId) {
  const ref = `Macro:${macroId}`;
  const out = [];
  for (const layer of ['base', 'fn']) {
    for (const [id, code] of Object.entries(keymap[layer] || {})) if (code === ref) out.push({ layer, id });
  }
  return out;
}

/** normalizeMacro ile uyumlu benzersiz kimlik üretir. */
export function newMacroId(existingIds = [], rand = Math.random) {
  const taken = new Set(existingIds);
  for (;;) {
    const id = `m-${rand().toString(36).slice(2, 10) || '0'}`;
    if (!taken.has(id)) return id;
  }
}

/** "Makro 1", "Makro 2"... gibi kullanılmamış bir ad. */
export function uniqueName(base, names = []) {
  const taken = new Set(names);
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base} ${i}`)) return `${base} ${i}`;
}

/**
 * Önizleme için zaman çizelgesi: her adımın başlangıç zamanı (ms).
 * Gecikmesiz ardışık tuş adımları görünür olsun diye en az `gap` ms aralıkla yerleştirilir.
 */
export function stepTimeline(steps, { gap = 0 } = {}) {
  let t = 0;
  const out = [];
  steps.forEach((s, index) => {
    out.push({ index, at: t, step: s });
    t += s.type === 'delay' ? s.ms : gap;
  });
  return { events: out, total: t };
}
