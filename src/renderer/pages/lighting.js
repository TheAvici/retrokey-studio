// Aydınlatma sayfası: efekt seçimi, parlaklık/hız/yön/renk, yan ışık ve tuş tuş boyama.
import { KEYS, KEY_BY_ID, LAYOUT_WIDTH } from '../../shared/layout.js';
import { EFFECTS, EFFECT_BY_ID, DIRECTIONS, BRIGHTNESS_STEP, hexToRgb, rgbToHex } from '../../shared/effects.js';
import { defaultProfile } from '../../shared/profile.js';
import { setReal, liveWriteOn, canWriteReal } from '../lib/store.js';
import { $, $$, h, esc, icon, slider, segmented, toggle, call, toast } from '../components/ui.js';
import { colorPicker } from '../components/colorPicker.js';

const TOOLS = [
  { id: 'brush', name: 'Fırça', icon: 'brush', key: 'B', hint: 'Tuşa tıklayın ya da basılı tutup sürükleyerek boyayın.' },
  { id: 'select', name: 'Seçim', icon: 'select', key: 'S', hint: 'Tuşları seçin (sürükleyerek çoklu seçim), sonra “Seçilene uygula”. Esc seçimi temizler.' },
  { id: 'bucket', name: 'Kova', icon: 'bucket', key: 'K', hint: 'Bir tuşa tıklayınca tüm klavye boyanır. Seçim varsa yalnızca seçili tuşlar boyanır.' },
  { id: 'picker', name: 'Damlalık', icon: 'picker', key: 'D', hint: 'Bir tuşa tıklayın; rengi fırça rengi olur ve fırçaya dönülür.' },
];

const ARROWS = new Set(['up', 'down', 'left', 'right']);
const GROUPS = [
  { id: 'all', name: 'Tümü', test: () => true },
  { id: 'alpha', name: 'Harfler', test: (k) => k.kind === 'alpha' },
  { id: 'mod', name: 'Değiştiriciler', test: (k) => k.kind === 'mod' },
  { id: 'accent', name: 'Vurgu', test: (k) => k.kind === 'accent' },
  { id: 'arrows', name: 'Ok tuşları', test: (k) => ARROWS.has(k.id) },
  { id: 'numrow', name: 'Sayı satırı', test: (k) => k.y === 0 && k.kind === 'alpha' },
];

// Gün batımı: soldan sağa kehribar → turuncu → kiremit → mor
const SUNSET_STOPS = [[0, '#f7c948'], [0.38, '#e0662b'], [0.68, '#b3412f'], [1, '#5b3a8c']];
function sunsetAt(t) {
  for (let i = 1; i < SUNSET_STOPS.length; i++) {
    const [t1, c1] = SUNSET_STOPS[i];
    if (t <= t1) {
      const [t0, c0] = SUNSET_STOPS[i - 1];
      const a = hexToRgb(c0), b = hexToRgb(c1), f = (t - t0) / (t1 - t0);
      return rgbToHex(a.map((v, j) => v + (b[j] - v) * f));
    }
  }
  return SUNSET_STOPS[SUNSET_STOPS.length - 1][1];
}
const fillAll = (c) => Object.fromEntries(KEYS.map((k) => [k.id, c]));
const PRESETS = [
  { id: 'retro', name: 'Retro', make: () => ({ ...defaultProfile().lighting.perKey }) },
  { id: 'sunset', name: 'Gün batımı', make: () => Object.fromEntries(KEYS.map((k) => [k.id, sunsetAt((k.x + k.w / 2) / LAYOUT_WIDTH)])) },
  { id: 'mono', name: 'Tek renk', make: (c) => fillAll(c) },
  { id: 'off', name: 'Kapalı', make: () => fillAll('#000000') },
];

/** Efekt kutucuklarındaki küçük önizleme şeridi (CSS). --c = ana renk. */
const SPECTRUM = '#ff3b30, #ffcc00, #4cd964, #34c3eb, #3b5bff, #c13bff, #ff3b30';
const DARK = '#1c1b19';
const HINTS = {
  static: 'var(--c)',
  flow: `repeating-linear-gradient(90deg, ${DARK} 0, var(--c) 14px, ${DARK} 28px)`,
  clouds: `radial-gradient(ellipse at 25% 40%, var(--c) 0 18%, transparent 45%), radial-gradient(ellipse at 70% 65%, color-mix(in srgb, var(--c) 70%, #fff) 0 14%, transparent 40%), ${DARK}`,
  peak: `conic-gradient(from 90deg at 50% 50%, var(--c), ${DARK} 70%, var(--c))`,
  judgement: `linear-gradient(90deg, ${SPECTRUM})`,
  breath: `linear-gradient(90deg, ${DARK}, var(--c) 50%, ${DARK})`,
  snowstep: `radial-gradient(circle at 28% 50%, var(--c) 0 5px, transparent 9px), radial-gradient(circle at 70% 50%, var(--c) 0 3px, transparent 7px), ${DARK}`,
  ripples: `repeating-radial-gradient(circle at 50% 50%, var(--c) 0 2px, ${DARK} 3px 8px)`,
  gallop: `linear-gradient(90deg, ${DARK} 0 30%, color-mix(in srgb, var(--c) 35%, ${DARK}) 50%, var(--c) 72%, ${DARK} 74%)`,
  darkwave: `linear-gradient(90deg, ${DARK} 0 40%, var(--c) 55%, ${DARK} 70%)`,
  flowers: `radial-gradient(circle at 25% 50%, #ff5fa2 0 3px, transparent 8px), radial-gradient(circle at 55% 40%, #ffd23f 0 3px, transparent 8px), radial-gradient(circle at 80% 60%, #5fd0ff 0 3px, transparent 8px), ${DARK}`,
  meteor: `linear-gradient(115deg, ${DARK} 0 35%, #c8d8ff 48%, ${DARK} 50%, ${DARK} 62%, #ffd0ec 74%, ${DARK} 76%)`,
  wings: `linear-gradient(90deg, var(--c), ${DARK} 30% 70%, var(--c))`,
  river: `repeating-linear-gradient(170deg, ${DARK} 0 4px, color-mix(in srgb, var(--c) 70%, ${DARK}) 4px 7px)`,
  rain: `repeating-linear-gradient(90deg, ${DARK} 0 7px, var(--c) 7px 9px, ${DARK} 9px 15px), ${DARK}`,
  leftright: `linear-gradient(90deg, var(--c) 0 50%, ${DARK} 50%)`,
  unity: `linear-gradient(90deg, #4cd964, #34c3eb 50%, #4cd964)`,
  speedrush: `linear-gradient(90deg, #28dc5a, #ffcc00 50%, #ff2828 75%, ${DARK} 76%)`,
  off: 'repeating-linear-gradient(135deg, #2b2a27 0 6px, #3a3834 6px 12px)',
};

/** Bir satırdaki tuş renklerinden keskin geçişli şerit üretir. */
function keyStrip(perKey, row = 2) {
  const keys = KEYS.filter((k) => k.y === row);
  return `linear-gradient(90deg, ${keys.map((k) => {
    const a = (k.x / LAYOUT_WIDTH) * 100, b = ((k.x + k.w) / LAYOUT_WIDTH) * 100;
    const c = perKey?.[k.id] || '#000000';
    return `${c} ${a.toFixed(2)}% ${b.toFixed(2)}%`;
  }).join(', ')})`;
}

const capsText = (e) => [e.color && 'renk', e.multicolor && 'renkli', e.speed && 'hız', e.direction && 'yön'].filter(Boolean).join(' · ') || (e.id === 'off' ? 'ışıklar kapalı' : 'hazır desen');
const UNDO_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>';
const REDO_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>';
const HISTORY_MAX = 50;

// Sayfa yeniden açıldığında araç ve fırça rengi korunur.
const prefs = { tool: 'brush', paintColor: '#e0662b' };
let active = null; // mount sırasında oluşturulan denetleyici (onKeyPointer vb. için)

export default {
  id: 'lighting', title: 'Aydınlatma', short: 'Işık', icon: 'light', subtitle: 'Efektler, renkler ve tuş tuş boyama',

  async mount(root, ctx) {
    const { store, kb, api } = ctx;
    let alive = true;
    const L = () => store.profile.lighting;
    const history = { undo: [], redo: [] };
    const selection = new Set();
    let pending = false;          // değişiklik yapıldı, henüz cihaza gönderilmedi
    let stroke = null;            // { recorded:boolean } fırça darbesi
    let selDrag = 'add';          // seçim sürüklemesi: ekle / çıkar
    let lastDir = null, lastEffect = null;

    const wrap = h(`
      <div class="pg-lighting page-grid">
        <div class="card span-12 lt-head">
          <div class="lt-readout" aria-live="polite"><span class="lt-eff"></span><span class="lt-params"></span></div>
          <div class="lt-status" role="status"><i></i><span></span></div>
          <button class="btn sm lt-fromkb" type="button" title="Gerçek klavyedeki ışık ayarını okuyup buraya alır (yalnızca okuma)">${icon('download')}<span>Klavyeden al</span></button>
          <button class="btn sm primary lt-tokb" type="button">${icon('upload')}<span>Klavyeye yaz</span></button>
        </div>

        <section class="card span-7 lt-effects">
          <h2>Efekt <span class="right">${EFFECTS.length} efekt</span></h2>
          <div class="tiles lt-tiles" role="radiogroup" aria-label="Işık efekti"></div>
          <p class="hint">X68'in kendi 20 ışık modu. Önizleme yaklaşıktır.</p>
        </section>

        <section class="card span-5 lt-controls">
          <h2>Ayarlar</h2>
          <div class="lt-field"><span class="label">Parlaklık</span><div class="lt-bright"></div></div>
          <div class="lt-field lt-speed"><span class="label">Hız <em class="lt-note">bu efektte yok</em></span><div class="lt-speed-slot"></div></div>
          <div class="lt-field lt-dir"><span class="label">Yön</span><div class="lt-dir-slot"></div></div>
          <div class="lt-field lt-multi"><div class="row between"><span class="label">Renkli mod</span><span class="lt-multi-toggle"></span></div></div>
          <div class="lt-field lt-color"><span class="label">Ana renk</span><div class="lt-color-slot"></div></div>
          <p class="hint lt-color-none"></p>
          <hr class="sep">
          <div class="lt-field lt-side">
            <div class="row between"><span class="label lt-side-title">Yan ışık</span><span class="lt-side-toggle"></span></div>
            <div class="lt-side-slot"></div>
          </div>
        </section>

        <section class="card span-12 lt-paint">
          <h2>Tuş tuş boyama <span class="right lt-hover"></span></h2>
          <div class="lt-paint-off">
            <div class="lt-cta-art" aria-hidden="true"></div>
            <div class="lt-cta-text">
              <p>Her tuşa ayrı renk vermek için <b>Özel (tuş tuş)</b> moduna geçin. Daha önce boyadığınız renkler korunur.</p>
              <button type="button" class="btn primary lt-go-custom">${icon('brush')}<span>Tuş tuş boyamaya geç</span></button>
            </div>
          </div>
          <div class="lt-paint-on">
            <div class="lt-col lt-col-tools">
              <span class="label">Araç</span>
              <div class="lt-tools" role="radiogroup" aria-label="Boyama aracı"></div>
              <p class="hint lt-tool-hint"></p>
              <div class="lt-selbox">
                <span class="badge lt-selcount"></span>
                <button type="button" class="btn sm primary lt-apply-sel">Seçilene uygula</button>
                <button type="button" class="btn sm ghost lt-clear-sel">Seçimi temizle</button>
              </div>
              <span class="label">Geçmiş</span>
              <div class="row">
                <button type="button" class="btn sm lt-undo" title="Geri al (Ctrl+Z)">${UNDO_SVG}<span>Geri al</span></button>
                <button type="button" class="btn sm lt-redo" title="Yinele (Ctrl+Y)">${REDO_SVG}<span>Yinele</span></button>
                <span class="lt-kbd">Ctrl+Z</span>
              </div>
            </div>
            <div class="lt-col lt-col-color">
              <span class="label">Fırça rengi</span>
              <div class="lt-brush-slot"></div>
            </div>
            <div class="lt-col lt-col-groups">
              <span class="label">Hızlı gruplar</span>
              <div class="lt-groups"></div>
              <p class="hint lt-group-hint"></p>
              <span class="label">Hazır desenler</span>
              <div class="lt-presets"></div>
            </div>
          </div>
        </section>
      </div>`);
    root.appendChild(wrap);
    const q = (s) => $(s, wrap);

    // ---------- yardımcılar ----------
    const perKey = () => L().perKey;
    function setLighting(fn) { store.update('lighting', fn); }

    function pushHistory() {
      history.undo.push({ ...perKey() });
      if (history.undo.length > HISTORY_MAX) history.undo.shift();
      history.redo.length = 0;
      renderHistory();
    }
    function restore(from, to) {
      const snap = from.pop();
      if (!snap) return;
      to.push({ ...perKey() });
      setLighting((l) => { Object.assign(l.perKey, snap); });
      renderHistory();
    }
    const undo = () => restore(history.undo, history.redo);
    const redo = () => restore(history.redo, history.undo);

    /** ids tuşlarını renge boyar. record: geçmişe kaydet. Değişiklik olduysa true. */
    function paint(ids, color, { record = true } = {}) {
      const pk = perKey();
      const changed = ids.filter((id) => id in KEY_BY_ID && pk[id] !== color);
      if (!changed.length) return false;
      if (record) pushHistory();
      setLighting((l) => { for (const id of changed) l.perKey[id] = color; });
      return true;
    }
    function applyMap(map) {
      const pk = perKey();
      if (!KEYS.some((k) => pk[k.id] !== map[k.id])) return;
      pushHistory();
      setLighting((l) => { for (const k of KEYS) l.perKey[k.id] = map[k.id]; });
    }

    function setPaintColor(c, { fromPicker = false } = {}) {
      prefs.paintColor = c;
      if (!fromPicker) brushPicker.set(c);
      renderPresets();
    }

    // ---------- üst bilgi + durum ----------
    function renderReadout() {
      const l = L(), e = EFFECT_BY_ID[l.effect] || EFFECTS[0];
      const parts = e.brightness ? [`Parlaklık %${l.brightness}`] : ['Işıklar kapalı'];
      if (e.speed) parts.push(`Hız ${l.speed}/5`);
      if (e.direction) parts.push(`Yön: ${(DIRECTIONS.find((d) => d.id === l.direction)?.name || '').toLocaleLowerCase('tr-TR')}`);
      if (e.multicolor && l.multicolor) parts.push('Renkli');
      if (l.sideLight.enabled) parts.push('Yan ışık açık');
      q('.lt-eff').textContent = e.name;
      q('.lt-params').textContent = parts.join(' · ');
    }
    function renderStatus() {
      const st = q('.lt-status');
      if (liveWriteOn()) {
        const rw = store.realWrite;
        const busy = pending || rw.state === 'busy';
        st.dataset.state = rw.state === 'error' ? 'error' : busy ? 'busy' : 'ok';
        $('span', st).textContent = busy ? 'Klavyeye yazılıyor…' : rw.state === 'error' ? 'Klavyeye yazılamadı' : 'Klavyeye uygulandı';
        st.title = rw.state === 'error' ? rw.error : 'Seçimler kablo üzerinden hemen klavyeye yazılır (Ayar → Gerçek klavye).';
        return;
      }
      const busy = pending || store.applying > 0;
      st.dataset.state = busy ? 'busy' : 'ok';
      $('span', st).textContent = busy ? 'Uygulanıyor…' : 'Önizleme (klavyeye yazılmadı)';
      st.title = canWriteReal() ? '"Klavyeye yaz" ile gönderin ya da Ayar → "Hemen klavyeye uygula"yı açın.'
        : 'Klavyeye yazmak için kabloyla bağlayın.';
    }

    // ---------- efekt kutucukları ----------
    const tilesBox = q('.lt-tiles');
    for (const e of EFFECTS) {
      const t = h(`<button type="button" class="tile lt-tile" role="radio" data-id="${e.id}" title="${esc(e.name)}">
        <span class="swatch lt-sw"></span>
        <span class="lt-tname">${esc(e.name)}</span>
        <span class="lt-caps">${esc(capsText(e))}</span>
      </button>`);
      if (HINTS[e.id]) $('.lt-sw', t).style.background = HINTS[e.id];
      t.onclick = () => { if (L().effect !== e.id) setLighting((l) => { l.effect = e.id; }); };
      tilesBox.appendChild(t);
    }
    const customSw = $('.lt-tile[data-id="custom"] .lt-sw', tilesBox);

    // ---------- ayarlar ----------
    const bright = slider({ min: 0, max: 100, step: BRIGHTNESS_STEP, value: L().brightness, unit: '%', onInput: (v) => setLighting((l) => { l.brightness = v; }) });
    q('.lt-bright').appendChild(bright);
    const speed = slider({ min: 1, max: 5, value: L().speed, unit: '/5', onInput: (v) => setLighting((l) => { l.speed = v; }) });
    q('.lt-speed-slot').appendChild(speed);
    const speedInput = $('input', speed);
    speedInput.setAttribute('aria-label', 'Hız');
    $('input', bright).setAttribute('aria-label', 'Parlaklık');
    const dirSeg = segmented(DIRECTIONS, L().direction, (v) => setLighting((l) => { l.direction = v; }));
    q('.lt-dir-slot').appendChild(dirSeg);
    lastDir = L().direction;

    const multiToggle = toggle('Gökkuşağı', !!L().multicolor, (v) => setLighting((l) => { l.multicolor = v; }));
    q('.lt-multi-toggle').appendChild(multiToggle);

    const mainPicker = colorPicker({
      value: L().color,
      onInput: (c) => setLighting((l) => { l.color = c; }),
    });
    q('.lt-color-slot').appendChild(mainPicker);

    const sideToggle = toggle('Açık', L().sideLight.enabled, (v) => setLighting((l) => { l.sideLight.enabled = v; }));
    q('.lt-side-toggle').appendChild(sideToggle);
    const sidePicker = colorPicker({
      value: L().sideLight.color, compact: true,
      onInput: (c) => setLighting((l) => { l.sideLight.color = c; }),
    });
    q('.lt-side-slot').appendChild(sidePicker);

    // ---------- tuş tuş boyama ----------
    q('.lt-go-custom').onclick = () => setLighting((l) => { l.effect = 'custom'; });
    q('.lt-cta-art').style.background = keyStrip(defaultProfile().lighting.perKey, 1);

    const toolsBox = q('.lt-tools');
    for (const t of TOOLS) {
      const b = h(`<button type="button" class="lt-tool" role="radio" data-tool="${t.id}" title="${esc(t.name)}">${icon(t.icon)}<span>${esc(t.name)}</span></button>`);
      b.onclick = () => setTool(t.id);
      toolsBox.appendChild(b);
    }

    const brushPicker = colorPicker({
      value: prefs.paintColor,
      onInput: (c) => setPaintColor(c, { fromPicker: true }),
      onChange: (c) => setPaintColor(c, { fromPicker: true }),
    });
    q('.lt-brush-slot').appendChild(brushPicker);

    const groupsBox = q('.lt-groups');
    for (const g of GROUPS) {
      const ids = KEYS.filter(g.test).map((k) => k.id);
      const b = h(`<button type="button" class="btn sm lt-group" data-group="${g.id}">${esc(g.name)}<span class="lt-count">${ids.length}</span></button>`);
      b.onclick = (ev) => {
        if (prefs.tool === 'select') {
          if (!(ev.ctrlKey || ev.shiftKey)) selection.clear();
          ids.forEach((id) => selection.add(id));
          renderSelection();
        } else {
          paint(ids, prefs.paintColor);
        }
      };
      groupsBox.appendChild(b);
    }

    const presetsBox = q('.lt-presets');
    for (const p of PRESETS) {
      const b = h(`<button type="button" class="lt-preset" data-preset="${p.id}"><span class="lt-strip"></span><span class="lt-pname">${esc(p.name)}</span></button>`);
      b.onclick = () => applyMap(p.make(prefs.paintColor));
      presetsBox.appendChild(b);
    }
    function renderPresets() {
      for (const p of PRESETS) $(`.lt-preset[data-preset="${p.id}"] .lt-strip`, presetsBox).style.background = keyStrip(p.make(prefs.paintColor));
    }

    q('.lt-apply-sel').onclick = () => { if (selection.size) paint([...selection], prefs.paintColor); };
    q('.lt-clear-sel').onclick = () => { selection.clear(); renderSelection(); };
    q('.lt-undo').onclick = undo;
    q('.lt-redo').onclick = redo;

    function setTool(id) {
      prefs.tool = id;
      renderTools();
      applyKbMode();
    }
    function renderTools() {
      for (const b of $$('.lt-tool', toolsBox)) {
        const on = b.dataset.tool === prefs.tool;
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', String(on));
      }
      const t = TOOLS.find((x) => x.id === prefs.tool);
      q('.lt-tool-hint').textContent = t.hint;
      q('.lt-group-hint').textContent = prefs.tool === 'select'
        ? 'Seçim aracında grup düğmeleri tuşları seçer (Ctrl/Shift ile ekler).'
        : 'Grup düğmeleri seçili gruptaki tuşları fırça rengiyle boyar.';
      renderSelection();
    }
    function renderSelection() {
      const n = selection.size;
      q('.lt-selcount').textContent = n ? `${n} tuş seçili` : 'Seçim yok';
      q('.lt-apply-sel').disabled = !n;
      q('.lt-clear-sel').disabled = !n;
      q('.lt-selbox').classList.toggle('dim', prefs.tool !== 'select' && !n);
      if (L().effect === 'custom') kb.setSelected([...selection]);
    }
    function renderHistory() {
      q('.lt-undo').disabled = !history.undo.length;
      q('.lt-redo').disabled = !history.redo.length;
    }
    function applyKbMode() {
      const custom = L().effect === 'custom';
      kb.setMode(!custom ? 'view' : prefs.tool === 'select' ? 'select' : 'paint');
      kb.setSelected(custom ? [...selection] : []);
    }

    // ---------- eşitleme ----------
    function sync() {
      const l = L(), e = EFFECT_BY_ID[l.effect] || EFFECTS[0];
      for (const t of $$('.lt-tile', tilesBox)) {
        const on = t.dataset.id === l.effect;
        t.classList.toggle('on', on);
        t.setAttribute('aria-checked', String(on));
      }
      tilesBox.style.setProperty('--c', l.color);
      customSw.style.background = keyStrip(l.perKey);

      bright.set(l.brightness);
      speed.set(l.speed);
      speedInput.disabled = !e.speed;
      q('.lt-speed').classList.toggle('is-disabled', !e.speed);
      q('.lt-dir').hidden = !e.direction;
      if (l.direction !== lastDir) { lastDir = l.direction; dirSeg.set(l.direction); }
      const multiOn = e.multicolor && !!l.multicolor;
      q('.lt-multi').hidden = !e.multicolor;
      multiToggle.set(!!l.multicolor);
      q('.lt-color').hidden = !e.color || multiOn;
      const note = q('.lt-color-none');
      note.hidden = e.color && !multiOn;
      note.textContent = multiOn ? 'Renkli modda efekt gökkuşağı renklerini kullanır; tek renk için Renkli modu kapatın.'
        : e.id === 'off' ? 'Işıklar kapalı.' : 'Bu mod kendi renk düzenini kullanır; ana renk seçilmez.';
      bright.querySelector('input').disabled = !e.brightness;
      mainPicker.set(l.color);
      sideToggle.set(l.sideLight.enabled);
      sidePicker.set(l.sideLight.color);
      q('.lt-side-slot').classList.toggle('is-off', !l.sideLight.enabled);

      const custom = l.effect === 'custom';
      q('.lt-paint-off').hidden = custom;
      q('.lt-paint-on').hidden = !custom;
      q('.lt-paint').classList.toggle('active', custom);
      if (l.effect !== lastEffect) { lastEffect = l.effect; applyKbMode(); }
      renderReadout();
    }

    // ---------- klavye kısayolları ----------
    const onKeyDown = (e) => {
      if (L().effect !== 'custom') return;
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('.modal-back')) return;
      const k = e.key.toLowerCase();
      if (e.ctrlKey && !e.altKey && (k === 'z' || k === 'y')) {
        e.preventDefault();
        if (k === 'y' || e.shiftKey) redo(); else undo();
      } else if (e.key === 'Escape' && selection.size) {
        selection.clear();
        renderSelection();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const onPointerUp = () => { stroke = null; };
    window.addEventListener('pointerup', onPointerUp);

    const unsub = store.subscribe((what) => {
      if (what === 'lighting') { pending = true; sync(); renderStatus(); }
      else if (what === 'applying') { if (store.applying > 0) pending = false; renderStatus(); }
      else if (what === 'device') renderStatus();
      else if (what === 'scan' || what === 'appSettings') { renderToKb(); renderStatus(); }
      else if (what === 'realWrite') renderStatus();
    });

    // ---------- tuş olayları (sayfa nesnesinden çağrılır) ----------
    const hoverEl = q('.lt-hover');
    active = {
      keyPointer(id, type) {
        if (L().effect !== 'custom' || !(id in KEY_BY_ID)) return;
        const tool = prefs.tool;
        if (tool === 'brush') {
          if (type === 'down') stroke = { recorded: false };
          if (!stroke) return;
          if (paint([id], prefs.paintColor, { record: !stroke.recorded })) stroke.recorded = true;
        } else if (tool === 'select') {
          if (type === 'down') selDrag = selection.has(id) ? 'remove' : 'add';
          if (selDrag === 'add') selection.add(id); else selection.delete(id);
          renderSelection();
        } else if (type === 'down' && tool === 'bucket') {
          paint(selection.size ? [...selection] : KEYS.map((k) => k.id), prefs.paintColor);
        } else if (type === 'down' && tool === 'picker') {
          setPaintColor(perKey()[id] || '#000000');
          setTool('brush');
        }
        if (type === 'down') this.keyHover(id);
      },
      keyHover(id) {
        if (!id || L().effect !== 'custom') { hoverEl.innerHTML = ''; return; }
        const k = KEY_BY_ID[id], c = perKey()[id] || '#000000';
        hoverEl.innerHTML = `<span class="lt-hchip" style="background:${esc(c)}"></span><b>${esc(k.label || 'Boşluk')}</b> <span class="mono">${esc(c)}</span>`;
      },
    };

    // ---------- klavyeden al (yalnızca 05 okuma) ----------
    q('.lt-fromkb').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const res = await call(api.device.readParams());
        setReal({ battery: res.battery, mode: res.mode, time: res.time, noReply: !res.battery });
        if (!alive) return;
        pushHistory();
        setLighting((l) => Object.assign(l, res.patch.lighting));
        toast(`Klavyedeki ışık alındı: ${res.decoded.modeName}${res.decoded.multicolor ? '' : ` · ${res.decoded.color}`}`, 'ok');
      } catch { /* bildirim call() içinde */ }
      finally { if (alive) btn.disabled = false; }
    });

    // ---------- klavyeye yaz (yalnızca ışık; kablolu, yedek + doğrulama) ----------
    const toKb = q('.lt-tokb');
    const renderToKb = () => {
      const w = !!store.scan?.modes?.includes('usb');
      toKb.hidden = liveWriteOn(); // canlı yazma açıkken ayrı düğmeye gerek yok
      toKb.disabled = !w;
      toKb.title = w ? 'Bu ışık ayarını gerçek klavyeye yazar (önce yedek alınır, sonra doğrulanır)'
        : (store.scan?.found ? 'Klavyeye yazmak için kabloyla bağlayın (2.4G üzerinden yazma kapalı)' : 'Klavye bağlı değil');
    };
    toKb.addEventListener('click', async () => {
      if (L().effect === 'custom') { toast('Tuş tuş renkler henüz klavyeye yazılamıyor; yalnızca mod seçilir', 'warn'); }
      toKb.disabled = true;
      try {
        const res = await call(api.device.writeSettings({ lighting: L() }));
        toast(res.changed ? 'Işık ayarı klavyeye yazıldı' : 'Klavyedeki ışık zaten aynı', 'ok');
      } catch { /* bildirim call() içinde */ }
      finally { if (alive) renderToKb(); }
    });
    renderToKb();

    // ---------- ilk çizim ----------
    renderTools();
    renderHistory();
    renderPresets();
    sync();
    renderStatus();

    return () => {
      alive = false;
      unsub();
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerup', onPointerUp);
      active = null;
      kb.setSelected([]);
      kb.setMode('view');
    };
  },

  onKeyPointer(id, type) { active?.keyPointer(id, type); },
  onKeyHover(id) { active?.keyHover(id); },
};
