// Tuş Atama sayfası: temel ve Fn katmanında tuşlara eylem/makro atama.
import { KEYS, KEY_BY_ID } from '../../shared/layout.js';
import { ACTIONS, ACTION_GROUPS, ACTION_BY_CODE, actionLabel, macroAction, isMacroAction } from '../../shared/keycodes.js';
import { defaultKeymap } from '../../shared/profile.js';
import { encodeAction, tripleHex } from '../../device/protocol/x68Keymap.js';
import { $, $$, h, esc, icon, toast, confirmBox, segmented, toggle } from '../components/ui.js';

const LAYERS = [{ id: 'base', name: 'Temel katman' }, { id: 'fn', name: 'Fn katmanı' }];
const MACRO_GROUP = 'Makrolar';
const DEFAULTS = defaultKeymap();

/** Tuş üstünde gösterilecek kısa etiketler (uzun eylem adları sığmaz). */
const SHORT = {
  ControlLeft: 'Ctrl', ControlRight: 'Ctrl', ShiftLeft: 'Shift', ShiftRight: 'Shift', AltLeft: 'Alt', AltRight: 'Alt',
  MetaLeft: 'Win', MetaRight: 'Win', Space: '␣', Escape: 'Esc', Backspace: 'Bksp', Delete: 'Del', Insert: 'Ins',
  CapsLock: 'Caps', PrintScreen: 'PrtSc', ContextMenu: 'Menü', Disabled: '⌀',
  MediaPlayPause: '▶❚❚', MediaNext: '▶▶|', MediaPrev: '|◀◀', MediaStop: '■',
  VolumeUp: 'Ses+', VolumeDown: 'Ses−', VolumeMute: 'Sessiz',
  LaunchCalc: 'Hesap', LaunchMail: 'Posta', LaunchBrowser: 'Web', MyComputer: 'PC',
  MouseLeft: 'M-Sol', MouseRight: 'M-Sağ', MouseMiddle: 'M-Orta', MouseBack: 'M-Geri', MouseForward: 'M-İleri',
  WinLock: 'WinKl', BrightnessUp: 'Işık+', BrightnessDown: 'Işık−', EffectSpeedUp: 'Hız+', EffectSpeedDown: 'Hız−',
  NextEffect: 'Efekt', ToggleLight: 'Işık', NextDisplayMode: 'Ekran', ModeUSB: 'USB', Mode24G: '2.4G',
  ModeBT1: 'BT1', ModeBT2: 'BT2', ModeBT3: 'BT3', BatteryCheck: 'Pil',
};

// Sayfalar arası korunan tercihler
const prefs = { layer: 'base', physical: false, group: ACTION_GROUPS[0] };
let S = null; // bağlı sayfanın durumu

function shortLabel(code, macros) {
  if (isMacroAction(code)) {
    const m = macros.find((x) => x.id === code.slice(6));
    return m ? m.name.slice(0, 6) : '?';
  }
  return SHORT[code] ?? ACTION_BY_CODE[code]?.label ?? code;
}

const keyName = (k) => k.label || 'Boşluk';
const layerKeyName = (k, layer) => (layer === 'fn' ? `Fn + ${keyName(k)}` : keyName(k));
const isLocked = (id) => id === 'fn';

export default {
  id: 'keymap', title: 'Tuş Atama', short: 'Tuşlar', icon: 'keymap', subtitle: 'Temel ve Fn katmanında tuşları yeniden ata',

  async mount(root, ctx) {
    const { store, kb } = ctx;
    root.innerHTML = `
    <div class="pg-keymap page-grid">
      <div class="span-5 km-side">
        <section class="card">
          <h2>Katman</h2>
          <div class="km-layer-seg"></div>
          <p class="hint km-layer-hint"></p>
          <div class="km-phys"></div>
          <hr class="sep">
          <div class="row">
            <button class="btn sm" data-act="reset-layer">${icon('refresh')}<span>Katmanı sıfırla</span></button>
            <button class="btn sm danger" data-act="reset-all">${icon('trash')}<span>Tümünü sıfırla</span></button>
          </div>
        </section>
        <section class="card km-key"><h2>Seçili tuş</h2><div class="km-key-body"></div></section>
        <section class="card km-changes"><h2>Değişiklikler <span class="right km-changes-count"></span></h2><div class="km-changes-body"></div></section>
      </div>
      <section class="span-7 card km-picker">
        <h2>Eylem seç <span class="right km-picker-target"></span></h2>
        <div class="km-search">
          <span class="km-search-ico"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14"/></svg></span>
          <input class="input" type="search" placeholder="Eylem ara… (ör. ses, F5, makro)" aria-label="Eylem ara">
        </div>
        <div class="km-tabs" role="tablist"></div>
        <div class="km-actions"></div>
      </section>
    </div>`;

    S = { ctx, root, selected: null, swap: false, search: '' };
    const km = () => store.profile.keymap;
    const macros = () => store.profile.macros;

    // --- katman seçici ve fiziksel seçim ---
    const seg = segmented(LAYERS, prefs.layer, (v) => { prefs.layer = v; S.swap = false; renderAll(); });
    $('.km-layer-seg', root).appendChild(seg);
    $('.km-phys', root).appendChild(toggle('Fiziksel tuşla seç', prefs.physical, (v) => {
      prefs.physical = v;
      if (v) toast('Gerçek klavyede bir tuşa basarak seçebilirsiniz', 'info');
    }));

    $('[data-act=reset-layer]', root).onclick = async () => {
      const layer = prefs.layer;
      const ok = await confirmBox('Katmanı sıfırla', `${LAYERS.find((l) => l.id === layer).name} varsayılan atamalara döndürülsün mü?`, 'Sıfırla');
      if (!ok) return;
      store.update('keymap', (k) => { k[layer] = { ...DEFAULTS[layer] }; });
      toast('Katman sıfırlandı');
    };
    $('[data-act=reset-all]', root).onclick = async () => {
      const ok = await confirmBox('Tümünü sıfırla', 'Temel ve Fn katmanındaki tüm tuş atamaları varsayılana döndürülsün mü? Makrolar silinmez, yalnızca atamaları kaldırılır.', 'Tümünü sıfırla', 'danger');
      if (!ok) return;
      store.update('keymap', (k) => { k.base = { ...DEFAULTS.base }; k.fn = { ...DEFAULTS.fn }; });
      toast('Tüm tuş atamaları sıfırlandı');
    };

    // --- arama ve sekmeler ---
    const search = $('.km-search input', root);
    search.addEventListener('input', () => { S.search = search.value; renderActions(); });
    search.addEventListener('keydown', (e) => { if (e.key === 'Escape' && search.value) { e.stopPropagation(); search.value = ''; S.search = ''; renderActions(); } });

    const tabs = $('.km-tabs', root);
    for (const g of [...ACTION_GROUPS, MACRO_GROUP]) {
      const b = h(`<button type="button" role="tab" data-group="${esc(g)}">${esc(g)}</button>`);
      b.onclick = () => { prefs.group = g; search.value = ''; S.search = ''; renderActions(); };
      tabs.appendChild(b);
    }

    $('.km-actions', root).addEventListener('click', (e) => {
      const b = e.target.closest('[data-code]');
      if (b) assign(b.dataset.code);
      else if (e.target.closest('[data-goto=macros]')) ctx.navigate('macros');
    });

    // --- işlemler ---
    function assign(code) {
      const id = S.selected;
      const layer = prefs.layer;
      if (!id) { toast('Önce klavyeden bir tuş seçin', 'info'); return; }
      if (isLocked(id)) { toast('Fn tuşu değiştirilemez', 'warn'); return; }
      if (km()[layer][id] === code) return;
      store.update('keymap', (k) => { k[layer][id] = code; });
      kb.flash(id);
    }

    function revert(id) {
      const layer = prefs.layer;
      store.update('keymap', (k) => { k[layer][id] = DEFAULTS[layer][id]; });
    }

    function swapWith(other) {
      const a = S.selected, layer = prefs.layer;
      S.swap = false;
      if (!a || a === other) { renderKeyPanel(); return; }
      if (isLocked(other)) { toast('Fn tuşu değiştirilemez', 'warn'); renderKeyPanel(); return; }
      store.update('keymap', (k) => { [k[layer][a], k[layer][other]] = [k[layer][other], k[layer][a]]; });
      toast(`${keyName(KEY_BY_ID[a])} ↔ ${keyName(KEY_BY_ID[other])} değiştirildi`);
      kb.flash(a); kb.flash(other);
    }

    S.select = (id) => {
      if (S.swap && S.selected && id !== S.selected) { swapWith(id); return; }
      S.selected = id;
      S.swap = false;
      kb.setSelected(id ? [id] : []);
      // Seçili tuşun eylem grubuna geç (arama yokken)
      if (id && !S.search) {
        const code = km()[prefs.layer][id];
        const g = isMacroAction(code) ? MACRO_GROUP : ACTION_BY_CODE[code]?.group;
        if (g) prefs.group = g;
      }
      renderKeyPanel();
      renderActions();
      renderChanges();
    };

    // --- çizim ---
    function renderLegends() {
      const layer = prefs.layer, map = {}, k = km(), m = macros();
      for (const key of KEYS) {
        const code = k[layer][key.id];
        const changed = code !== DEFAULTS[layer][key.id];
        if (code === key.code) { if (changed) map[key.id] = { main: key.label, sub: '', changed }; continue; }
        map[key.id] = {
          main: shortLabel(code, m),
          sub: key.label,
          tag: isMacroAction(code) ? 'M' : '',
          changed,
        };
      }
      kb.setLegends(map);
    }

    function renderKeyPanel() {
      const body = $('.km-key-body', root);
      const id = S.selected;
      const layer = prefs.layer;
      $('.km-picker-target', root).textContent = id ? layerKeyName(KEY_BY_ID[id], layer) : '';
      $('.km-picker', root).classList.toggle('locked', !id || isLocked(id));
      if (!id) {
        body.innerHTML = `<div class="km-empty">${icon('pointer')}<div><b>Bir tuş seçin</b><p class="hint">Yukarıdaki klavyede bir tuşa tıklayın${prefs.physical ? ' ya da gerçek klavyede basın' : ''}, sonra sağdan yeni eylemini seçin.</p></div></div>`;
        return;
      }
      const key = KEY_BY_ID[id];
      const code = km()[layer][id];
      const def = DEFAULTS[layer][id];
      const changed = code !== def;
      const m = macros();
      if (isLocked(id)) {
        body.innerHTML = `
          <div class="km-keyhead"><span class="km-cap">${esc(keyName(key))}</span><div><b>${esc(layerKeyName(key, layer))}</b><div class="muted mono">fn</div></div></div>
          <div class="km-note">${icon('lock')}<span>Fn tuşu katman değiştiricidir; Fn katmanına erişim için sabit kalır.</span></div>`;
        return;
      }
      body.innerHTML = `
        <div class="km-keyhead">
          <span class="km-cap">${esc(keyName(key))}</span>
          <div><b>${esc(layerKeyName(key, layer))}</b><div class="muted mono">${esc(key.code)}</div></div>
          ${changed ? '<span class="badge teal">değişti</span>' : '<span class="badge">varsayılan</span>'}
        </div>
        <dl class="km-dl">
          <dt>Şu anki eylem</dt><dd class="km-cur">${esc(actionLabel(code, m))}${isMacroAction(code) ? ' <span class="badge orange">M</span>' : ''}</dd>
          <dt>Varsayılan</dt><dd>${esc(actionLabel(def, m))}</dd>
          <dt>X68 kodu</dt><dd>${(() => { const tr = encodeAction(code, m); return tr ? `<span class="mono">${tripleHex(tr)}</span>` : '<span class="muted">karşılığı bilinmiyor</span>'; })()}</dd>
        </dl>
        <div class="row">
          <button class="btn sm" data-act="revert" ${changed ? '' : 'disabled'}>${icon('refresh')}<span>Varsayılana döndür</span></button>
          <button class="btn sm ${S.swap ? 'primary' : ''}" data-act="swap">${icon('layers')}<span>${S.swap ? 'İkinci tuşu seçin…' : 'İki tuşu değiştir'}</span></button>
          <button class="btn sm ghost" data-act="disable" ${code === 'Disabled' ? 'disabled' : ''}>⌀ <span>Devre dışı bırak</span></button>
        </div>
        ${S.swap ? '<p class="hint">Değiştirilecek ikinci tuşa klavyede tıklayın. İptal için düğmeye tekrar basın.</p>' : ''}`;
      $('[data-act=revert]', body).onclick = () => revert(id);
      $('[data-act=swap]', body).onclick = () => { S.swap = !S.swap; renderKeyPanel(); };
      $('[data-act=disable]', body).onclick = () => assign('Disabled');
    }

    function macroItems() {
      return macros().map((m) => ({ code: macroAction(m.id), label: m.name, group: MACRO_GROUP, note: `${m.steps.length} adım` }));
    }

    function renderActions() {
      const layer = prefs.layer;
      const id = S.selected;
      const cur = id ? km()[layer][id] : null;
      const def = id ? DEFAULTS[layer][id] : null;
      const q = S.search.trim().toLocaleLowerCase('tr');
      const allowed = (a) => !(layer === 'fn' && a.code === 'Fn');
      let items;
      if (q) {
        items = [...ACTIONS, ...macroItems()].filter((a) => allowed(a) &&
          (a.label.toLocaleLowerCase('tr').includes(q) || a.code.toLowerCase().includes(q) || a.group.toLocaleLowerCase('tr').includes(q)));
      } else if (prefs.group === MACRO_GROUP) items = macroItems();
      else items = ACTIONS.filter((a) => a.group === prefs.group && allowed(a));

      $$('.km-tabs button', root).forEach((b) => {
        const on = !q && b.dataset.group === prefs.group;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on);
      });
      const box = $('.km-actions', root);
      if (!items.length) {
        box.innerHTML = q
          ? `<div class="list-empty">"${esc(S.search)}" için eylem bulunamadı.</div>`
          : `<div class="list-empty">Bu profilde makro yok.<br><button class="btn sm" data-goto="macros" style="margin-top:10px">${icon('macro')}<span>Makro oluştur</span></button></div>`;
        return;
      }
      box.innerHTML = items.map((a) => `
        <button type="button" class="km-act ${a.code === cur ? 'on' : ''} ${a.code === def ? 'def' : ''} ${a.group === MACRO_GROUP ? 'macro' : ''}" data-code="${esc(a.code)}" title="${esc(a.label)}${a.code === def ? ' (varsayılan)' : ''}">
          <span class="lbl">${esc(a.label)}</span>
          <span class="meta">${esc(q ? a.group : a.note || (a.code.startsWith('Macro:') ? '' : a.code))}</span>
        </button>`).join('');
    }

    function renderChanges() {
      const layer = prefs.layer, k = km(), m = macros();
      const changed = KEYS.filter((key) => k[layer][key.id] !== DEFAULTS[layer][key.id]);
      $('.km-changes-count', root).textContent = changed.length ? `${changed.length} tuş` : '';
      const body = $('.km-changes-body', root);
      if (!changed.length) { body.innerHTML = '<div class="list-empty">Bu katmanda değiştirilmiş tuş yok.</div>'; return; }
      body.innerHTML = `<div class="list km-list">${changed.map((key) => `
        <div class="list-item ${key.id === S.selected ? 'on' : ''}" data-id="${esc(key.id)}" role="button" tabindex="0">
          <span class="km-cap sm">${esc(keyName(key))}</span>
          <span class="km-arrow">→</span>
          <span class="km-target">${esc(actionLabel(k[layer][key.id], m))}</span>
          <button class="btn sm ghost icon" data-revert="${esc(key.id)}" title="Varsayılana döndür" aria-label="Varsayılana döndür">${icon('close')}</button>
        </div>`).join('')}</div>`;
    }

    $('.km-changes-body', root).addEventListener('click', (e) => {
      const r = e.target.closest('[data-revert]');
      if (r) { revert(r.dataset.revert); return; }
      const it = e.target.closest('[data-id]');
      if (it) S.select(it.dataset.id);
    });
    $('.km-changes-body', root).addEventListener('keydown', (e) => {
      const it = e.target.closest('[data-id]');
      if (it && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); S.select(it.dataset.id); }
    });

    function renderAll() {
      seg.set(prefs.layer);
      $('.km-layer-hint', root).textContent = prefs.layer === 'base'
        ? 'Tuşa normal basıldığında ne olacağını belirler.'
        : 'Fn basılıyken tuşa basıldığında ne olacağını belirler.';
      renderLegends();
      renderKeyPanel();
      renderActions();
      renderChanges();
    }

    kb.setMode('select');
    renderAll();
    const unsub = store.subscribe((what) => { if (what === 'keymap' || what === 'macros') renderAll(); });
    return () => { unsub(); S = null; };
  },

  onKeyPointer(id, type) {
    if (S && type === 'down') S.select(id);
  },

  onPhysicalKey(id, ev) {
    if (!S || !prefs.physical) return;
    ev.preventDefault();
    S.select(id);
  },
};
