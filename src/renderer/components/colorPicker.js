// Yeniden kullanılabilir HSV renk seçici: doygunluk/parlaklık karesi + ton çubuğu +
// onaltılık kod kutusu + retro palet + son kullanılan renkler.
// Stiller styles/pages/lighting.css içinde (.cpk- önekiyle; o dosya her zaman yüklüdür).
import { h, $, $$, esc } from './ui.js';
import { hexToRgb, rgbToHex, hsvToRgb, isValidHex } from '../../shared/effects.js';

/** Klavyenin krem/gri/turuncu düzeniyle uyumlu hazır renkler. */
export const RETRO_PRESETS = [
  { hex: '#efe6d2', name: 'Krem' },
  { hex: '#e0662b', name: 'Turuncu' },
  { hex: '#f2b33d', name: 'Kehribar' },
  { hex: '#b3412f', name: 'Kiremit' },
  { hex: '#8a8578', name: 'Gri' },
  { hex: '#43413c', name: 'Antrasit' },
  { hex: '#4c6a7a', name: 'Petrol' },
  { hex: '#5f8a4e', name: 'Yeşil' },
  { hex: '#9ff0b5', name: 'Fosfor' },
  { hex: '#7a4fa0', name: 'Mor' },
  { hex: '#ffffff', name: 'Beyaz' },
  { hex: '#000000', name: 'Siyah (kapalı)' },
];

const RECENT_KEY = 'retrokey.recentColors';
const MAX_RECENT = 10;
let recent = loadRecent();

function loadRecent() {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(v) ? v.filter(isValidHex).slice(0, MAX_RECENT) : [];
  } catch { return []; }
}

/** Son kullanılan renklere ekler (tüm seçiciler ortak listeyi kullanır). */
export function pushRecent(hex) {
  if (!isValidHex(hex)) return;
  hex = hex.toLowerCase();
  recent = [hex, ...recent.filter((c) => c !== hex)].slice(0, MAX_RECENT);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch { /* depolama yok */ }
}

export function getRecent() { return recent.slice(); }

function rgbToHsv([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let hue = 0;
  if (d) {
    if (max === r) hue = ((g - b) / d) % 6;
    else if (max === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  return [hue, max ? d / max : 0, max];
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const normHex = (v) => {
  const s = String(v || '').trim().toLowerCase();
  const x = s.startsWith('#') ? s : `#${s}`;
  return isValidHex(x) ? x : null;
};

/**
 * Renk seçici oluşturur.
 * @param {{value?:string, onInput?:(hex:string)=>void, onChange?:(hex:string)=>void,
 *          compact?:boolean, presets?:{hex:string,name:string}[], showRecent?:boolean}} opts
 *   onInput sürüklerken her harekette, onChange bırakınca / onaylayınca çağrılır.
 *   compact: kare ve ton çubuğu renk kutusuna tıklayınca açılır.
 * @returns {HTMLElement & {set(hex:string):void, get():string}}
 */
export function colorPicker({ value = '#e0662b', onInput, onChange, compact = false, presets = RETRO_PRESETS, showRecent = true } = {}) {
  const el = h(`
    <div class="cpk${compact ? ' compact' : ''}">
      <div class="cpk-pad">
        <div class="cpk-sv" tabindex="0" role="slider" aria-label="Doygunluk ve parlaklık"><span class="cpk-sv-thumb"></span></div>
        <div class="cpk-hue" tabindex="0" role="slider" aria-label="Renk tonu" aria-valuemin="0" aria-valuemax="360"><span class="cpk-hue-thumb"></span></div>
      </div>
      <div class="cpk-bar">
        <button type="button" class="cpk-chip" ${compact ? 'title="Renk alanını aç/kapat" aria-expanded="false"' : 'tabindex="-1" aria-hidden="true"'}></button>
        <input class="input cpk-hex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Onaltılık renk kodu">
        <span class="cpk-rgb"></span>
      </div>
      <div class="cpk-sub">Retro palet</div>
      <div class="cpk-swatches cpk-presets"></div>
      <div class="cpk-sub cpk-recent-title">Son kullanılanlar</div>
      <div class="cpk-swatches cpk-recent"></div>
    </div>`);

  const sv = $('.cpk-sv', el), svThumb = $('.cpk-sv-thumb', el);
  const hue = $('.cpk-hue', el), hueThumb = $('.cpk-hue-thumb', el);
  const chip = $('.cpk-chip', el), hexIn = $('.cpk-hex', el), rgbOut = $('.cpk-rgb', el);
  const presetBox = $('.cpk-presets', el), recentBox = $('.cpk-recent', el);

  let hex = normHex(value) || '#e0662b';
  let hsv = rgbToHsv(hexToRgb(hex));

  const swatchHtml = (c, title) => `<button type="button" class="cpk-sw" data-hex="${c}" title="${esc(title)}" aria-label="${esc(title)}" style="background:${c}"></button>`;
  presetBox.innerHTML = presets.map((p) => swatchHtml(p.hex, `${p.name} ${p.hex}`)).join('');

  function renderRecent() {
    const list = showRecent ? recent : [];
    recentBox.innerHTML = list.map((c) => swatchHtml(c, c)).join('');
    recentBox.hidden = !list.length;
    $('.cpk-recent-title', el).hidden = !list.length;
    markOn();
  }

  function markOn() {
    for (const b of $$('.cpk-sw', el)) b.classList.toggle('on', b.dataset.hex === hex);
  }

  function render() {
    const [hh, s, v] = hsv;
    sv.style.setProperty('--hue', `hsl(${hh}, 100%, 50%)`);
    svThumb.style.left = `${s * 100}%`;
    svThumb.style.top = `${(1 - v) * 100}%`;
    svThumb.style.background = hex;
    hueThumb.style.left = `${(hh / 360) * 100}%`;
    hue.setAttribute('aria-valuenow', Math.round(hh));
    sv.setAttribute('aria-valuetext', `doygunluk ${Math.round(s * 100)}%, parlaklık ${Math.round(v * 100)}%`);
    chip.style.background = hex;
    if (document.activeElement !== hexIn) hexIn.value = hex;
    hexIn.classList.remove('bad');
    const [r, g, b] = hexToRgb(hex);
    rgbOut.textContent = `R${r} G${g} B${b}`;
    markOn();
  }

  /** hsv değiştiğinde onaltılık kodu güncelleyip onInput çağırır. */
  function fromHsv() {
    const next = rgbToHex(hsvToRgb(hsv[0], hsv[1], hsv[2]));
    const changed = next !== hex;
    hex = next;
    render();
    if (changed) onInput?.(hex);
  }

  function setHex(next, { keepHue = true } = {}) {
    const n = normHex(next);
    if (!n) return false;
    hex = n;
    const nh = rgbToHsv(hexToRgb(n));
    // gri / siyah renklerde ton tanımsızdır; kullanıcının seçtiği tonu koru
    if (keepHue && (nh[1] === 0 || nh[2] === 0)) nh[0] = hsv[0];
    hsv = nh;
    render();
    return true;
  }

  function commit() {
    pushRecent(hex);
    renderRecent();
    onChange?.(hex);
  }

  /** İşaretçi sürükleme: pointer capture ile öğe dışına çıkılsa da izler. */
  function dragOn(target, fn) {
    target.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      target.focus();
      try { target.setPointerCapture(e.pointerId); } catch { /* yok */ }
      const move = (ev) => {
        const r = target.getBoundingClientRect();
        fn(clamp01((ev.clientX - r.left) / r.width), clamp01((ev.clientY - r.top) / r.height));
        fromHsv();
      };
      const up = () => {
        target.removeEventListener('pointermove', move);
        target.removeEventListener('pointerup', up);
        target.removeEventListener('pointercancel', up);
        commit();
      };
      move(e);
      target.addEventListener('pointermove', move);
      target.addEventListener('pointerup', up);
      target.addEventListener('pointercancel', up);
    });
  }
  dragOn(sv, (x, y) => { hsv = [hsv[0], x, 1 - y]; });
  dragOn(hue, (x) => { hsv = [Math.min(359.9, x * 360), hsv[1], hsv[2]]; });

  // Klavye ile ince ayar (oklar; Shift ile büyük adım). Bırakınca onChange.
  const keyAdjust = (target, fn) => {
    let moved = false;
    target.addEventListener('keydown', (e) => {
      const k = e.key, big = e.shiftKey ? 5 : 1;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) return;
      e.preventDefault();
      e.stopPropagation();
      fn(k, big);
      moved = true;
      fromHsv();
    });
    target.addEventListener('keyup', () => { if (moved) { moved = false; commit(); } });
  };
  keyAdjust(sv, (k, big) => {
    const d = 0.02 * big;
    if (k === 'ArrowLeft') hsv[1] = clamp01(hsv[1] - d);
    if (k === 'ArrowRight') hsv[1] = clamp01(hsv[1] + d);
    if (k === 'ArrowUp') hsv[2] = clamp01(hsv[2] + d);
    if (k === 'ArrowDown') hsv[2] = clamp01(hsv[2] - d);
  });
  keyAdjust(hue, (k, big) => {
    const d = (k === 'ArrowLeft' || k === 'ArrowDown' ? -3 : 3) * big;
    hsv[0] = (hsv[0] + d + 360) % 360;
  });

  hexIn.addEventListener('input', () => {
    const n = normHex(hexIn.value);
    hexIn.classList.toggle('bad', !n && hexIn.value.trim().length >= 6);
    if (n && n !== hex) { setHex(n); onInput?.(hex); }
  });
  hexIn.addEventListener('change', () => {
    if (normHex(hexIn.value)) commit();
    hexIn.value = hex;
    hexIn.classList.remove('bad');
  });
  hexIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') hexIn.blur();
    if (e.key === 'Escape') { hexIn.value = hex; hexIn.blur(); }
  });

  el.addEventListener('click', (e) => {
    const sw = e.target.closest('.cpk-sw');
    if (!sw || !el.contains(sw)) return;
    setHex(sw.dataset.hex, { keepHue: true });
    onInput?.(hex);
    commit();
  });

  if (compact) {
    chip.addEventListener('click', () => {
      const open = el.classList.toggle('open');
      chip.setAttribute('aria-expanded', String(open));
    });
  }

  // Başka bir seçicide renk kullanılmış olabilir: üzerine gelince listeyi tazele.
  el.addEventListener('pointerenter', renderRecent);

  el.set = (next) => {
    const n = normHex(next);
    if (!n || n === hex) return;
    setHex(n);
  };
  el.get = () => hex;

  render();
  renderRecent();
  return el;
}
