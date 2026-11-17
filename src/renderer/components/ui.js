// Küçük arayüz yardımcıları: html şablonu, bildirim, onay penceresi, form öğeleri.
import { ICONS } from './icons.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function toast(text, kind = 'ok', ms = 3200) {
  let box = $('.toasts');
  if (!box) { box = h('<div class="toasts" role="status" aria-live="polite"></div>'); document.body.appendChild(box); }
  const el = h(`<div class="toast ${kind}"><span class="bar"></span><div>${esc(text)}</div></div>`);
  box.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

/** IPC sonucunu açar; hata varsa bildirim gösterip fırlatır. */
export async function call(promise, { quiet = false } = {}) {
  const res = await promise;
  if (res?.ok) return res.data;
  const msg = res?.error || 'Bilinmeyen hata';
  if (!quiet) toast(msg, res?.code === 'WRITE_BLOCKED' ? 'warn' : 'error', 5000);
  const err = new Error(msg); err.code = res?.code; throw err;
}

/**
 * Basit kalıcı pencere. buttons: [{label, kind, value}] → seçilen value ile çözülür.
 * body: HTML metni veya öğe. onOpen(content) form alanlarını bağlamak için.
 */
export function modal({ title, body, buttons = [{ label: 'Tamam', kind: 'primary', value: true }], onOpen }) {
  return new Promise((resolve) => {
    const back = h(`<div class="modal-back"><div class="modal" role="dialog" aria-modal="true">
      <header>${esc(title)}</header><div class="content"></div><footer></footer></div></div>`);
    const content = $('.content', back);
    if (typeof body === 'string') content.innerHTML = body; else if (body) content.appendChild(body);
    const close = (v) => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    for (const b of buttons) {
      const btn = h(`<button class="btn ${b.kind || ''}">${esc(b.label)}</button>`);
      btn.onclick = () => close(typeof b.value === 'function' ? b.value(content) : b.value);
      $('footer', back).appendChild(btn);
    }
    const onKey = (e) => { if (e.key === 'Escape') close(null); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('pointerdown', (e) => { if (e.target === back) close(null); });
    document.body.appendChild(back);
    onOpen?.(content);
    ($('input, select, textarea', content) || $('footer .primary', back))?.focus();
  });
}

export const confirmBox = (title, text, okLabel = 'Evet', kind = 'primary') =>
  modal({ title, body: `<p style="margin:0;line-height:1.5">${esc(text)}</p>`, buttons: [{ label: 'Vazgeç', value: false }, { label: okLabel, kind, value: true }] });

export async function promptBox(title, label, value = '') {
  return modal({
    title,
    body: `<label class="label" style="margin-top:0">${esc(label)}</label><input class="input" style="width:100%" maxlength="40" value="${esc(value)}">`,
    buttons: [{ label: 'Vazgeç', value: null }, { label: 'Tamam', kind: 'primary', value: (c) => $('input', c).value.trim() || null }],
    onOpen: (c) => { const i = $('input', c); i.select(); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') c.closest('.modal').querySelector('footer .primary').click(); }); },
  });
}

/** Kaydırıcı: <div class="slider"> döndürür. onInput her harekette, onChange bırakınca. */
export function slider({ min = 0, max = 100, step = 1, value = 50, unit = '', onInput, onChange }) {
  const el = h(`<div class="slider"><input type="range" min="${min}" max="${max}" step="${step}" value="${value}"><output></output></div>`);
  const input = $('input', el), out = $('output', el);
  const paint = () => {
    input.style.setProperty('--p', `${((input.value - min) / (max - min)) * 100}%`);
    out.textContent = `${input.value}${unit}`;
  };
  input.addEventListener('input', () => { paint(); onInput?.(+input.value); });
  input.addEventListener('change', () => onChange?.(+input.value));
  paint();
  el.set = (v) => { input.value = v; paint(); };
  return el;
}

/** Segment seçici. options: [{id,name}] */
export function segmented(options, value, onChange) {
  const el = h('<div class="seg" role="radiogroup"></div>');
  const render = (v) => {
    el.innerHTML = '';
    for (const o of options) {
      const b = h(`<button type="button" role="radio" aria-checked="${o.id === v}" class="${o.id === v ? 'on' : ''}">${esc(o.name)}</button>`);
      b.onclick = () => { render(o.id); onChange?.(o.id); };
      el.appendChild(b);
    }
  };
  render(value);
  el.set = render;
  return el;
}

export function toggle(label, checked, onChange) {
  const el = h(`<label class="switch"><input type="checkbox" ${checked ? 'checked' : ''}><span class="track"></span><span>${esc(label)}</span></label>`);
  $('input', el).addEventListener('change', (e) => onChange?.(e.target.checked));
  el.set = (v) => { $('input', el).checked = !!v; };
  return el;
}

export function icon(name) { return ICONS[name] || ''; }

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export const uid = () => Math.random().toString(36).slice(2, 10);
