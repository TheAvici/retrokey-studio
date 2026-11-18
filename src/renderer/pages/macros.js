// Makrolar sayfası: makro listesi, adım düzenleyici, canlı kayıt, metinden makro, önizleme ve tuşa atama.
import { KEYS, KEY_BY_ID, KEY_BY_CODE } from '../../shared/layout.js';
import { ACTIONS, ACTION_GROUPS, ACTION_BY_CODE, actionLabel, macroAction } from '../../shared/keycodes.js';
import { defaultKeymap, macroDuration, MAX_MACROS, MAX_MACRO_STEPS } from '../../shared/profile.js';
import { encodeMacros } from '../../device/protocol/x68Macros.js';
import {
  createRecorder, eventCodeToAction, mergeDelays, analyzeSteps, textToSteps,
  clearMacroRefs, macroRefs, newMacroId, uniqueName, stepTimeline, MAX_DELAY_MS,
} from '../../shared/macroTools.js';
import { $, $$, h, esc, icon, toast, modal, confirmBox, promptBox, toggle } from '../components/ui.js';

const REPEATS = [
  { id: 'once', name: 'Bir kez' },
  { id: 'hold', name: 'Basılı tutulduğunca' },
  { id: 'toggle', name: 'Aç-kapa' },
  { id: 'count', name: 'N kez' },
];
const REPEAT_NAME = Object.fromEntries(REPEATS.map((r) => [r.id, r.name]));
const STEP_ICON = { down: '↓', up: '↑', delay: '⏱' };
const STEP_KIND = { down: 'bas', up: 'bırak', delay: 'bekle' };
const PREVIEW_GAP = 60; // ms; gecikmesiz ardışık tuş adımları önizlemede görünsün diye

// Sayfalar arası korunan tercihler
const prefs = { recordDelays: true, fixedDelay: 0, selectedId: null, textDelay: 0 };
let S = null;

const keyName = (k) => k.label || 'Boşluk';
const fmtMs = (ms) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2).replace('.', ',')} sn`);
const clampInt = (v, lo, hi, def) => (Number.isFinite(+v) && String(v).trim() !== '' ? Math.min(hi, Math.max(lo, Math.round(+v))) : def);
const codeLabel = (code) => (ACTION_BY_CODE[code] ? actionLabel(code) : code);
const STEP_ACTIONS = ACTIONS.filter((a) => a.code !== 'Fn' && a.code !== 'Disabled');

/** Bir tuş kodu seçtirir (listeden veya gerçek tuşa basarak). */
function pickKey(title, current) {
  const groups = ACTION_GROUPS.map((g) => {
    const opts = STEP_ACTIONS.filter((a) => a.group === g);
    return opts.length ? `<optgroup label="${esc(g)}">${opts.map((a) => `<option value="${esc(a.code)}" ${a.code === current ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}</optgroup>` : '';
  }).join('');
  let onKey = null;
  const p = modal({
    title,
    body: `
      <div class="mc-listen" tabindex="0" role="button" aria-label="Tuşa basarak seç">
        <span class="mc-listen-led"></span><span class="mc-listen-text">Bir tuşa basın…</span>
      </div>
      <label class="label">veya listeden seçin</label>
      <select class="input" style="width:100%">${groups}</select>
      <p class="hint">Kutu odaktayken basılan tuş seçilir. Esc pencereyi kapatır.</p>`,
    buttons: [{ label: 'Vazgeç', value: null }, { label: 'Tamam', kind: 'primary', value: (c) => $('select', c).value }],
    onOpen: (c) => {
      const box = $('.mc-listen', c), sel = $('select', c);
      if (!current) sel.selectedIndex = 0;
      const show = () => { $('.mc-listen-text', c).textContent = `Seçilen: ${codeLabel(sel.value)}`; };
      if (current) show();
      sel.addEventListener('change', show);
      onKey = (e) => {
        if (document.activeElement !== box || e.key === 'Escape' || e.key === 'Tab') return;
        e.preventDefault(); e.stopImmediatePropagation();
        const code = eventCodeToAction(e.code);
        if (!code) { $('.mc-listen-text', c).textContent = `Desteklenmeyen tuş: ${e.code || e.key}`; return; }
        sel.value = code;
        show();
        box.classList.remove('hit'); void box.offsetWidth; box.classList.add('hit');
      };
      window.addEventListener('keydown', onKey, true);
      setTimeout(() => box.focus(), 0);
    },
  });
  return p.finally(() => window.removeEventListener('keydown', onKey, true));
}

export default {
  id: 'macros', stage: 'medium', title: 'Makrolar', short: 'Makro', icon: 'macro', subtitle: 'Makro kaydet, düzenle ve tuşlara ata',

  async mount(root, ctx) {
    const { store, kb } = ctx;
    root.innerHTML = `
    <div class="pg-macros page-grid">
      <section class="card mc-col-list">
        <h2>Makrolar <span class="right mc-count"></span></h2>
        <button class="btn primary mc-new" style="width:100%">${icon('plus')}<span>Yeni makro</span></button>
        <div class="mc-list"></div>
        <p class="hint">Makrolar profille birlikte saklanır. Bir makroyu kullanmak için bir tuşa atayın.</p>
        <div class="mc-x68" aria-live="polite"></div>
      </section>
      <section class="card mc-col-edit"><div class="mc-editor"></div></section>
    </div>`;

    S = { ctx, root, sel: null, rec: null, preview: null, onPointer: null };
    const macros = () => store.profile.macros;
    const cur = () => macros().find((m) => m.id === prefs.selectedId) || null;
    if (!cur()) prefs.selectedId = macros()[0]?.id ?? null;

    const mutateCur = (fn) => {
      const id = prefs.selectedId;
      store.update('macros', (arr) => { const m = arr.find((x) => x.id === id); if (m) fn(m); });
    };

    // ---------- liste ----------
    /** X68 belleği özeti: tüm makroların bayt boyutu ve seçili makronun olay sayısı. */
    function renderX68() {
      const box = $('.mc-x68', root);
      if (!box) return;
      let r;
      try { r = encodeMacros(macros()); } catch (e) { box.innerHTML = `<span class="mc-x68-warn">X68 biçimine çevrilemedi: ${esc(e.message)}</span>`; return; }
      const pct = Math.min(100, Math.round((r.bytes / r.capacity) * 100));
      const m = cur();
      const pm = m && r.perMacro[m.id];
      box.innerHTML = `
        <div class="mc-x68-head"><b>X68 makro belleği</b><span class="mono">${r.bytes} / ${r.capacity} bayt</span></div>
        <div class="mc-x68-bar ${r.fits ? '' : 'over'}"><i style="width:${pct}%"></i></div>
        ${pm ? `<div class="muted">Seçili makro: ${pm.events} olay · ${pm.bytes} bayt</div>` : ''}
        ${pm?.skipped.length ? `<div class="mc-x68-warn">X68 makrosunda karşılığı olmayan adımlar atlanır: ${esc(pm.skipped.map((c) => codeLabel(c)).join(', '))}</div>` : ''}
        <div class="muted">Bellek sınırı tahmin; makrolar klavyeye henüz yazılmıyor.</div>`;
    }

    function renderList() {
      renderX68();
      const list = macros();
      const refsAll = store.profile.keymap;
      $('.mc-count', root).textContent = `${list.length}/${MAX_MACROS}`;
      $('.mc-new', root).disabled = list.length >= MAX_MACROS || !!S.rec;
      const box = $('.mc-list', root);
      if (!list.length) {
        box.innerHTML = `<div class="mc-empty">${icon('macro')}<b>Henüz makro yok</b><span>"Yeni makro" ile oluşturup tuş kaydedin.</span></div>`;
        return;
      }
      box.innerHTML = `<div class="list">${list.map((m) => {
        const n = macroRefs(refsAll, m.id).length;
        return `
        <div class="list-item mc-item ${m.id === prefs.selectedId ? 'on' : ''}" data-id="${esc(m.id)}" role="button" tabindex="0">
          <span class="mc-item-ico">${icon('macro')}</span>
          <div class="mc-item-main">
            <div class="mc-item-name">${esc(m.name)}</div>
            <div class="muted mono mc-item-meta">${m.steps.length} adım · ${fmtMs(macroDuration(m))} · ${esc(REPEAT_NAME[m.repeat])}${m.repeat === 'count' ? ` ×${m.count}` : ''}</div>
          </div>
          ${n ? `<span class="badge teal" title="${n} tuşa atanmış">${n} tuş</span>` : ''}
          <span class="mc-item-ops">
            <button class="btn sm ghost icon" data-op="rename" title="Yeniden adlandır" aria-label="Yeniden adlandır">${icon('edit')}</button>
            <button class="btn sm ghost icon" data-op="dup" title="Çoğalt" aria-label="Çoğalt">${icon('copy')}</button>
            <button class="btn sm ghost icon" data-op="del" title="Sil" aria-label="Sil">${icon('trash')}</button>
          </span>
        </div>`;
      }).join('')}</div>`;
    }

    $('.mc-new', root).onclick = () => {
      if (macros().length >= MAX_MACROS) { toast(`En fazla ${MAX_MACROS} makro oluşturulabilir`, 'warn'); return; }
      const m = { id: newMacroId(macros().map((x) => x.id)), name: uniqueName('Yeni makro', macros().map((x) => x.name)), repeat: 'once', count: 1, steps: [] };
      prefs.selectedId = m.id;
      S.sel = null;
      store.update('macros', (arr) => { arr.push(m); });
      toast(`"${m.name}" oluşturuldu. Kaydı başlatarak tuşları kaydedin.`, 'info');
    };

    $('.mc-list', root).addEventListener('click', async (e) => {
      const item = e.target.closest('[data-id]');
      if (!item || S.rec) return;
      const id = item.dataset.id;
      const op = e.target.closest('[data-op]')?.dataset.op;
      if (op === 'rename') await renameMacro(id);
      else if (op === 'dup') duplicateMacro(id);
      else if (op === 'del') await deleteMacro(id);
      else selectMacro(id);
    });
    $('.mc-list', root).addEventListener('keydown', (e) => {
      const item = e.target.closest('[data-id]');
      if (item && e.target === item && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); selectMacro(item.dataset.id); }
    });

    function selectMacro(id) {
      if (id === prefs.selectedId) return;
      stopPreview();
      prefs.selectedId = id;
      S.sel = null;
      renderList();
      renderEditor();
    }

    async function renameMacro(id) {
      const m = macros().find((x) => x.id === id);
      if (!m) return;
      const name = await promptBox('Makroyu yeniden adlandır', 'Makro adı', m.name);
      if (!name || name === m.name) return;
      store.update('macros', (arr) => { const x = arr.find((y) => y.id === id); if (x) x.name = name.slice(0, 40); });
    }

    function duplicateMacro(id) {
      if (macros().length >= MAX_MACROS) { toast(`En fazla ${MAX_MACROS} makro oluşturulabilir`, 'warn'); return; }
      const src = macros().find((x) => x.id === id);
      if (!src) return;
      const copy = { ...structuredClone(src), id: newMacroId(macros().map((x) => x.id)), name: uniqueName(`${src.name} (kopya)`.slice(0, 40), macros().map((x) => x.name)).slice(0, 40) };
      prefs.selectedId = copy.id;
      S.sel = null;
      store.update('macros', (arr) => { arr.splice(arr.findIndex((x) => x.id === id) + 1, 0, copy); });
      toast(`"${copy.name}" oluşturuldu`);
    }

    async function deleteMacro(id) {
      const m = macros().find((x) => x.id === id);
      if (!m) return;
      const refs = macroRefs(store.profile.keymap, id);
      const extra = refs.length ? ` Atandığı ${refs.length} tuş varsayılan eylemine döner.` : '';
      const ok = await confirmBox('Makroyu sil', `"${m.name}" kalıcı olarak silinsin mi?${extra}`, 'Sil', 'danger');
      if (!ok) return;
      stopPreview();
      const idx = macros().findIndex((x) => x.id === id);
      if (id === prefs.selectedId) { prefs.selectedId = (macros()[idx + 1] || macros()[idx - 1])?.id ?? null; S.sel = null; }
      // Önce atamalar temizlenir (cihaz geçersiz makro referansı görmesin), sonra makro silinir
      if (refs.length) store.update('keymap', (km) => { clearMacroRefs(km, id, defaultKeymap()); });
      store.update('macros', (arr) => { const i = arr.findIndex((x) => x.id === id); if (i >= 0) arr.splice(i, 1); });
      toast(`"${m.name}" silindi${refs.length ? `, ${refs.length} atama kaldırıldı` : ''}`);
    }

    // ---------- düzenleyici ----------
    function renderEditor() {
      const ed = $('.mc-editor', root);
      const m = cur();
      if (!m) {
        ed.innerHTML = `<h2 class="card-title">Makro düzenleyici</h2>
          <div class="mc-blank">${icon('record')}<div><b>Düzenlemek için bir makro seçin</b><p class="hint">Soldan bir makro seçin ya da yeni bir makro oluşturun. Makroya tuş basma, bırakma ve bekleme adımları eklenir.</p></div></div>`;
        return;
      }
      const recording = !!S.rec;
      ed.innerHTML = `
        <h2 class="card-title">Makro düzenleyici <span class="right mc-ed-name">${esc(m.name)}</span></h2>
        <div class="mc-top">
          <div class="lcd mc-lcd"><span class="mc-lcd-steps"></span><span class="mc-lcd-sep">·</span><span class="mc-lcd-dur"></span></div>
          <div class="mc-repeat">
            <label class="label">Tekrar</label>
            <div class="row">
              <select class="input mc-rep" aria-label="Tekrar biçimi">${REPEATS.map((r) => `<option value="${r.id}" ${m.repeat === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>
              <input class="input mc-cnt" type="number" min="1" max="99" value="${m.count}" aria-label="Tekrar sayısı" ${m.repeat === 'count' ? '' : 'hidden'}>
              <span class="muted mc-cnt-x" ${m.repeat === 'count' ? '' : 'hidden'}>kez</span>
            </div>
          </div>
        </div>

        <div class="mc-recbar ${recording ? 'on' : ''}">
          ${recording
            ? `<button class="btn danger mc-stop">${icon('stop')}<span>Durdur</span></button>
               <span class="mc-rec-ind"><i></i>KAYIT · tuşlara basın, bitirmek için Esc</span>`
            : `<button class="btn primary mc-rec" title="Gerçek klavyede bastığınız tuşları kaydeder">${icon('record')}<span>Kaydı başlat</span></button>`}
          <span class="mc-recopts">
            <span class="mc-tg-delay"></span>
            <label class="mc-fixed ${prefs.recordDelays ? 'dim' : ''}" title="Gecikmeler kaydedilmezken her olay arasına eklenecek sabit bekleme (0 = yok)">
              <span>Sabit gecikme</span>
              <input class="input mc-fixed-in" type="number" min="0" max="${MAX_DELAY_MS}" value="${prefs.fixedDelay}" ${prefs.recordDelays || recording ? 'disabled' : ''}>
              <span class="muted">ms</span>
            </label>
          </span>
        </div>

        <div class="mc-tools">
          <button class="btn sm ${S.preview ? 'dark' : ''}" data-tool="preview">${icon(S.preview ? 'stop' : 'play')}<span>${S.preview ? 'Önizlemeyi durdur' : 'Önizle'}</span></button>
          <button class="btn sm" data-tool="text">${icon('edit')}<span>Metinden oluştur</span></button>
          <button class="btn sm" data-tool="assign">${icon('keymap')}<span>Tuşa ata</span></button>
          <button class="btn sm" data-tool="merge" title="Ardışık gecikmeleri tek adımda birleştirir">${icon('clock')}<span>Gecikmeleri birleştir</span></button>
          <span class="grow"></span>
          <button class="btn sm ghost" data-tool="clear">${icon('trash')}<span>Temizle</span></button>
        </div>
        <div class="mc-progress"><i></i></div>

        <div class="mc-steps-head">
          <span class="label" style="margin:0">Adımlar</span>
          <span class="mc-insert">
            <span class="muted">Ekle:</span>
            <button class="btn sm" data-ins="stroke" title="Basma + bırakma">↓↑ Vuruş</button>
            <button class="btn sm" data-ins="down">↓ Basma</button>
            <button class="btn sm" data-ins="up">↑ Bırakma</button>
            <button class="btn sm" data-ins="delay">⏱ Gecikme</button>
          </span>
        </div>
        <div class="mc-steps" tabindex="-1"></div>
        <div class="mc-warn"></div>

        <div class="mc-assigned"></div>`;
      ed.classList.toggle('recording', recording);

      $('.mc-tg-delay', ed).appendChild(toggle('Gecikmeleri kaydet', prefs.recordDelays, (v) => {
        prefs.recordDelays = v;
        $('.mc-fixed', ed).classList.toggle('dim', v);
        $('.mc-fixed-in', ed).disabled = v;
      }));
      if (recording) $('.mc-tg-delay input', ed).disabled = true;
      $('.mc-fixed-in', ed).addEventListener('change', (e) => { prefs.fixedDelay = clampInt(e.target.value, 0, MAX_DELAY_MS, 0); e.target.value = prefs.fixedDelay; });

      $('.mc-rep', ed).addEventListener('change', (e) => mutateCur((x) => { x.repeat = e.target.value; }));
      $('.mc-cnt', ed).addEventListener('change', (e) => mutateCur((x) => { x.count = clampInt(e.target.value, 1, 99, 1); }));

      if (recording) $('.mc-stop', ed).onclick = () => stopRecording();
      else $('.mc-rec', ed).onclick = () => beginRecording();

      $('.mc-tools', ed).addEventListener('click', (e) => {
        const t = e.target.closest('[data-tool]')?.dataset.tool;
        if (t === 'preview') { if (S.preview) stopPreview(); else startPreview(); }
        else if (t === 'text') fromText();
        else if (t === 'assign') assignToKey();
        else if (t === 'merge') {
          const before = cur().steps.length;
          mutateCur((x) => { x.steps = mergeDelays(x.steps); });
          const d = before - cur().steps.length;
          toast(d ? `${d} adım birleştirildi` : 'Birleştirilecek gecikme yok', d ? 'ok' : 'info');
        } else if (t === 'clear') clearSteps();
      });
      $('.mc-insert', ed).addEventListener('click', (e) => { const k = e.target.closest('[data-ins]')?.dataset.ins; if (k) insertKind(k); });

      const steps = $('.mc-steps', ed);
      steps.addEventListener('click', onStepClick);
      steps.addEventListener('change', onStepChange);
      $('.mc-warn', ed).addEventListener('click', (e) => { if (e.target.closest('[data-fix]')) fixHeld(); });
      $('.mc-assigned', ed).addEventListener('click', (e) => {
        const r = e.target.closest('[data-unassign]');
        if (r) { const [layer, id] = r.dataset.unassign.split(':'); unassign(layer, id); }
        else if (e.target.closest('[data-assign]')) assignToKey();
      });
      renderSteps();
      renderAssigned();
    }

    function currentSteps() {
      if (S.rec) return [...S.rec.base, ...S.rec.rec.steps];
      return cur()?.steps ?? [];
    }

    function renderSteps() {
      const ed = $('.mc-editor', root);
      const box = $('.mc-steps', ed);
      if (!box) return;
      const m = cur();
      const steps = currentSteps();
      const dur = steps.reduce((s, x) => s + (x.type === 'delay' ? x.ms : 0), 0);
      $('.mc-lcd-steps', ed).textContent = `${String(steps.length).padStart(3, '0')}/${MAX_MACRO_STEPS} ADIM`;
      $('.mc-lcd-dur', ed).textContent = `${fmtMs(dur).toUpperCase()}${m.repeat === 'count' && m.count > 1 ? ` ×${m.count}` : ''}`;
      const scroll = box.scrollTop;
      if (!steps.length) {
        box.innerHTML = `<div class="list-empty">${S.rec ? 'Kayıt sürüyor… klavyede tuşlara basın.' : 'Adım yok. Kaydı başlatın, metinden oluşturun, “Ekle” düğmelerini kullanın ya da yukarıdaki klavyede tuşlara tıklayın.'}</div>`;
      } else {
        const playing = S.preview?.index;
        box.innerHTML = steps.map((s, i) => {
          const body = s.type === 'delay'
            ? `<span class="mc-delay"><input class="input mc-ms" type="number" min="1" max="${MAX_DELAY_MS}" value="${s.ms}" data-i="${i}" aria-label="Gecikme (ms)"><span class="muted">ms bekle</span></span>`
            : `<button class="mc-keybtn" data-op="key" title="Tuşu değiştir"><span class="mc-keycap">${esc(codeLabel(s.code))}</span><span class="mono muted">${esc(s.code)}</span></button>`;
          return `
          <div class="mc-step t-${s.type} ${i === S.sel ? 'sel' : ''} ${i === playing ? 'play' : ''}" data-i="${i}">
            <span class="mc-idx mono">${String(i + 1).padStart(3, '0')}</span>
            ${s.type === 'delay'
              ? `<span class="mc-ico" title="Gecikme">${STEP_ICON.delay}</span>`
              : `<button class="mc-ico" data-op="flip" title="${s.type === 'down' ? 'Basma' : 'Bırakma'} — tıklayınca ${s.type === 'down' ? 'bırakma' : 'basma'} olur">${STEP_ICON[s.type]}</button>`}
            <span class="mc-kind">${STEP_KIND[s.type]}</span>
            ${body}
            <span class="mc-ops">
              <button class="btn sm ghost icon" data-op="upm" title="Yukarı taşı" aria-label="Yukarı taşı" ${i === 0 ? 'disabled' : ''}>▲</button>
              <button class="btn sm ghost icon" data-op="dnm" title="Aşağı taşı" aria-label="Aşağı taşı" ${i === steps.length - 1 ? 'disabled' : ''}>▼</button>
              <button class="btn sm ghost icon" data-op="del" title="Adımı sil" aria-label="Adımı sil">${icon('close')}</button>
            </span>
          </div>`;
        }).join('');
      }
      box.scrollTop = S.rec ? box.scrollHeight : scroll;

      const warn = $('.mc-warn', ed);
      const { heldAtEnd, orphanUps } = S.rec ? { heldAtEnd: [], orphanUps: [] } : analyzeSteps(steps);
      const notes = [];
      if (heldAtEnd.length) notes.push(`Sonda basılı kalan tuşlar: <b>${heldAtEnd.map((c) => esc(codeLabel(c))).join(', ')}</b> <button class="btn sm" data-fix>Bırakma ekle</button>`);
      if (orphanUps.length) notes.push(`Basılmadan bırakılan tuşlar: <b>${[...new Set(orphanUps)].map((c) => esc(codeLabel(c))).join(', ')}</b>`);
      warn.innerHTML = notes.map((n) => `<div class="mc-note">${icon('warn')}<span>${n}</span></div>`).join('');
    }

    function renderAssigned() {
      const box = $('.mc-assigned', root);
      const m = cur();
      if (!box || !m) return;
      const refs = macroRefs(store.profile.keymap, m.id);
      box.innerHTML = `
        <hr class="sep">
        <div class="row between"><span class="label" style="margin:0">Atandığı tuşlar</span>
        <button class="btn sm ghost" data-assign>${icon('plus')}<span>Tuşa ata</span></button></div>
        <div class="mc-chips">${refs.length
          ? refs.map((r) => `<span class="mc-chip">${r.layer === 'fn' ? '<b>Fn +</b> ' : ''}${esc(keyName(KEY_BY_ID[r.id]))}<button data-unassign="${r.layer}:${esc(r.id)}" title="Atamayı kaldır" aria-label="Atamayı kaldır">${icon('close')}</button></span>`).join('')
          : '<span class="muted">Bu makro henüz bir tuşa atanmadı.</span>'}</div>`;
    }

    // ---------- adım işlemleri ----------
    function onStepClick(e) {
      if (S.rec) return;
      const row = e.target.closest('.mc-step');
      if (!row) return;
      const i = +row.dataset.i;
      const op = e.target.closest('[data-op]')?.dataset.op;
      const m = cur();
      if (!m || !m.steps[i]) return;
      if (op === 'upm' || op === 'dnm') {
        const j = op === 'upm' ? i - 1 : i + 1;
        if (j < 0 || j >= m.steps.length) return;
        S.sel = j;
        mutateCur((x) => { [x.steps[i], x.steps[j]] = [x.steps[j], x.steps[i]]; });
      } else if (op === 'del') {
        S.sel = m.steps.length > 1 ? Math.min(i, m.steps.length - 2) : null;
        mutateCur((x) => { x.steps.splice(i, 1); });
      } else if (op === 'flip') {
        mutateCur((x) => { const s = x.steps[i]; s.type = s.type === 'down' ? 'up' : 'down'; });
      } else if (op === 'key') {
        S.sel = i;
        selectRow(i);
        pickKey('Adımın tuşunu değiştir', m.steps[i].code).then((code) => {
          if (code && cur()?.steps[i] && cur().steps[i].code !== code) mutateCur((x) => { x.steps[i].code = code; });
        });
      } else if (!e.target.closest('input')) {
        S.sel = S.sel === i ? null : i;
        selectRow(S.sel);
      }
    }

    function selectRow(i) {
      $$('.mc-step', root).forEach((r) => r.classList.toggle('sel', +r.dataset.i === i));
    }

    function onStepChange(e) {
      const inp = e.target.closest('.mc-ms');
      if (!inp) return;
      const i = +inp.dataset.i;
      const ms = clampInt(inp.value, 1, MAX_DELAY_MS, 50);
      mutateCur((x) => { if (x.steps[i]?.type === 'delay') x.steps[i].ms = ms; });
    }

    function insertSteps(newSteps) {
      const m = cur();
      if (!m || !newSteps.length) return false;
      if (m.steps.length + newSteps.length > MAX_MACRO_STEPS) { toast(`Bir makroda en fazla ${MAX_MACRO_STEPS} adım olabilir`, 'warn'); return false; }
      const at = S.sel == null || S.sel >= m.steps.length ? m.steps.length : S.sel + 1;
      S.sel = at + newSteps.length - 1;
      mutateCur((x) => { x.steps.splice(at, 0, ...newSteps); });
      requestAnimationFrame(() => $('.mc-step.sel', root)?.scrollIntoView({ block: 'nearest' }));
      return true;
    }

    async function insertKind(kind) {
      if (!cur() || S.rec) return;
      if (kind === 'delay') { insertSteps([{ type: 'delay', ms: prefs.fixedDelay || 50 }]); return; }
      const title = kind === 'stroke' ? 'Tuş vuruşu ekle' : kind === 'down' ? 'Tuş basma adımı ekle' : 'Tuş bırakma adımı ekle';
      // Bırakma için önerilen tuş: basılı kalan son tuş
      const suggest = kind === 'up' ? analyzeSteps(cur().steps.slice(0, (S.sel ?? cur().steps.length - 1) + 1)).heldAtEnd.at(-1) : null;
      const code = await pickKey(title, suggest);
      if (!code) return;
      insertSteps(kind === 'stroke' ? [{ type: 'down', code }, { type: 'up', code }] : [{ type: kind, code }]);
    }

    function fixHeld() {
      const m = cur();
      if (!m) return;
      const held = analyzeSteps(m.steps).heldAtEnd;
      if (m.steps.length + held.length > MAX_MACRO_STEPS) { toast('Adım sınırı nedeniyle eklenemedi', 'warn'); return; }
      mutateCur((x) => { for (const c of held.reverse()) x.steps.push({ type: 'up', code: c }); });
    }

    async function clearSteps() {
      const m = cur();
      if (!m?.steps.length) return;
      const ok = await confirmBox('Adımları temizle', `"${m.name}" makrosundaki ${m.steps.length} adımın tümü silinsin mi?`, 'Temizle', 'danger');
      if (!ok) return;
      stopPreview();
      S.sel = null;
      mutateCur((x) => { x.steps = []; });
    }

    // ---------- kayıt ----------
    async function beginRecording() {
      const m = cur();
      if (!m) return;
      const seq = store.switchSeq;
      let mode = 'replace';
      if (m.steps.length) {
        mode = await modal({
          title: 'Kayıt',
          body: `<p style="margin:0;line-height:1.5">Bu makroda ${m.steps.length} adım var. Yeni kayıt mevcut adımların sonuna mı eklensin, yoksa onların yerine mi geçsin?</p>`,
          buttons: [{ label: 'Vazgeç', value: null }, { label: 'Sona ekle', value: 'append' }, { label: 'Değiştir', kind: 'primary', value: 'replace' }],
        });
        if (!mode) return;
      }
      if (!S || store.switchSeq !== seq || !cur() || cur().id !== m.id) return;
      stopPreview();
      const base = mode === 'append' ? structuredClone(m.steps) : [];
      if (base.length >= MAX_MACRO_STEPS - 1) { toast('Makro adım sınırına ulaştı', 'warn'); return; }
      const rec = createRecorder({ recordDelays: prefs.recordDelays, fixedDelay: prefs.fixedDelay, maxSteps: MAX_MACRO_STEPS - base.length });
      S.rec = { rec, base, id: m.id, raf: 0, seq };
      S.sel = null;
      document.activeElement?.blur?.();
      window.addEventListener('keydown', onRecKey, true);
      window.addEventListener('keyup', onRecKey, true);
      window.addEventListener('blur', onRecBlur);
      renderList();
      renderEditor();
    }

    function onRecKey(e) {
      if (!S?.rec) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === 'keydown' && e.key === 'Escape') { stopRecording(); return; }
      if (e.key === 'Escape') return;
      if (e.repeat) return;
      const code = eventCodeToAction(e.code);
      if (!code) return;
      const down = e.type === 'keydown';
      const added = S.rec.rec.push(down ? 'down' : 'up', code, e.timeStamp);
      if (down) { const k = KEY_BY_CODE[code]; if (k) kb.flash(k.id); }
      if (S.rec.rec.full) { toast(`Adım sınırına (${MAX_MACRO_STEPS}) ulaşıldı, kayıt durduruldu`, 'warn'); stopRecording(); return; }
      if (added && !S.rec.raf) S.rec.raf = requestAnimationFrame(() => { if (S?.rec) { S.rec.raf = 0; renderSteps(); } });
    }

    function onRecBlur() {
      if (S?.rec) { toast('Pencere odağı kaybedildi, kayıt durduruldu', 'info'); stopRecording(); }
    }

    function stopRecording({ save = true, render = true } = {}) {
      if (!S?.rec) return;
      const { rec, base, id, raf, seq } = S.rec;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onRecKey, true);
      window.removeEventListener('keyup', onRecKey, true);
      window.removeEventListener('blur', onRecBlur);
      S.rec = null;
      const recorded = rec.finish();
      // Kayıt sürerken çalışma profili değiştiyse adımlar yeni profildeki aynı kimlikli makroya yazılmasın.
      const stale = store.switchSeq !== seq;
      if (save && recorded.length && !stale && macros().some((x) => x.id === id)) {
        const steps = mergeDelays([...base, ...recorded]).slice(0, MAX_MACRO_STEPS);
        store.update('macros', (arr) => { const m = arr.find((x) => x.id === id); if (m) m.steps = steps; }, { applyDelay: 120 });
        toast(`${recorded.length} adım kaydedildi`);
      } else {
        if (save && stale && recorded.length) toast('Profil değiştiği için kayıt atıldı', 'info');
        if (render) {
          if (save && !stale) toast('Hiç tuş kaydedilmedi', 'info');
          renderList();
          renderEditor();
        }
      }
    }

    // ---------- metinden oluştur ----------
    async function fromText() {
      const m = cur();
      if (!m) return;
      const res = await modal({
        title: 'Metinden makro oluştur',
        body: `
          <label class="label" style="margin-top:0">Yazılacak metin</label>
          <textarea class="input mc-text" rows="4" style="width:100%" maxlength="400" placeholder="Merhaba Dunya 123"></textarea>
          <div class="row" style="margin-top:10px">
            <label class="label" style="margin:0">Harfler arası gecikme</label>
            <input class="input mc-tdelay" type="number" min="0" max="5000" value="${prefs.textDelay}" style="width:90px"><span class="muted">ms</span>
          </div>
          <div class="row" style="margin-top:10px">
            <label class="mc-radio"><input type="radio" name="mc-mode" value="append" ${m.steps.length ? 'checked' : ''}> Sona ekle</label>
            <label class="mc-radio"><input type="radio" name="mc-mode" value="replace" ${m.steps.length ? '' : 'checked'}> Mevcut adımların yerine geçsin</label>
          </div>
          <p class="hint mc-text-info">ABD (Q) düzeni kullanılır: harfler, rakamlar, boşluk, satır sonu ve semboller desteklenir. Büyük harf ve semboller için Shift eklenir.</p>`,
        buttons: [{ label: 'Vazgeç', value: null }, {
          label: 'Oluştur', kind: 'primary',
          value: (c) => ({ text: $('.mc-text', c).value, delay: clampInt($('.mc-tdelay', c).value, 0, 5000, 0), mode: $('input[name=mc-mode]:checked', c).value }),
        }],
        onOpen: (c) => {
          const info = $('.mc-text-info', c), base = info.innerHTML;
          const upd = () => {
            const { steps, skipped } = textToSteps($('.mc-text', c).value, { delay: clampInt($('.mc-tdelay', c).value, 0, 5000, 0) });
            info.innerHTML = $('.mc-text', c).value
              ? `${steps.length} adım üretilecek.${skipped.length ? ` <b>Atlanacak karakterler:</b> ${esc(skipped.join(' '))}` : ''}`
              : base;
          };
          $('.mc-text', c).addEventListener('input', upd);
          $('.mc-tdelay', c).addEventListener('input', upd);
        },
      });
      if (!res || !res.text) return;
      prefs.textDelay = res.delay;
      const { steps, skipped } = textToSteps(res.text, { delay: res.delay });
      if (!steps.length) { toast('Metinde desteklenen karakter yok', 'warn'); return; }
      const baseSteps = res.mode === 'append' ? cur().steps : [];
      const gap = res.mode === 'append' && res.delay > 0 && baseSteps.length ? [{ type: 'delay', ms: res.delay }] : [];
      const total = baseSteps.length + gap.length + steps.length;
      if (total > MAX_MACRO_STEPS) { toast(`Sonuç ${total} adım olurdu; sınır ${MAX_MACRO_STEPS}. Metni kısaltın.`, 'error', 5000); return; }
      stopPreview();
      S.sel = null;
      mutateCur((x) => { x.steps = res.mode === 'append' ? [...x.steps, ...gap, ...steps] : steps; });
      toast(`${steps.length} adım eklendi${skipped.length ? ` (${skipped.length} karakter atlandı)` : ''}`, skipped.length ? 'warn' : 'ok');
    }

    // ---------- tuşa atama ----------
    async function assignToKey() {
      const m = cur();
      if (!m) return;
      const km = store.profile.keymap;
      const ms = macros();
      const keyOptions = (layer) => KEYS.filter((k) => k.id !== 'fn').map((k) =>
        `<option value="${esc(k.id)}">${esc(layer === 'fn' ? `Fn + ${keyName(k)}` : keyName(k))} — ${esc(actionLabel(km[layer][k.id], ms))}</option>`).join('');
      const res = await modal({
        title: `"${m.name}" makrosunu tuşa ata`,
        body: `
          <label class="label" style="margin-top:0">Katman</label>
          <select class="input mc-a-layer" style="width:100%"><option value="base">Temel katman</option><option value="fn">Fn katmanı (Fn basılıyken)</option></select>
          <label class="label">Tuş (şu anki eylemiyle)</label>
          <select class="input mc-a-key" style="width:100%">${keyOptions('base')}</select>
          <p class="hint">İpucu: yukarıdaki klavyede bir tuşa tıklayarak da seçebilirsiniz. Tuşun mevcut eylemi bu makroyla değiştirilir.</p>`,
        buttons: [{ label: 'Vazgeç', value: null }, { label: 'Ata', kind: 'primary', value: (c) => ({ layer: $('.mc-a-layer', c).value, id: $('.mc-a-key', c).value }) }],
        onOpen: (c) => {
          const keySel = $('.mc-a-key', c);
          $('.mc-a-layer', c).addEventListener('change', (e) => { const v = keySel.value; keySel.innerHTML = keyOptions(e.target.value); keySel.value = v; });
          keySel.addEventListener('change', () => kb.setSelected([keySel.value]));
          kb.setSelected([keySel.value]);
          S.onPointer = (id) => { if (id !== 'fn') { keySel.value = id; kb.setSelected([id]); } };
        },
      });
      if (S) S.onPointer = null;
      kb.setSelected([]);
      if (!res || !S) return;
      const prev = km[res.layer][res.id];
      store.update('keymap', (k) => { k[res.layer][res.id] = macroAction(m.id); });
      const kn = `${res.layer === 'fn' ? 'Fn + ' : ''}${keyName(KEY_BY_ID[res.id])}`;
      toast(`"${m.name}" → ${kn} atandı (önceki: ${actionLabel(prev, ms)})`);
    }

    function unassign(layer, id) {
      const def = defaultKeymap()[layer][id];
      store.update('keymap', (k) => { k[layer][id] = def; });
      toast(`${layer === 'fn' ? 'Fn + ' : ''}${keyName(KEY_BY_ID[id])} varsayılana döndü`);
    }

    // ---------- önizleme ----------
    function startPreview() {
      const m = cur();
      if (!m?.steps.length) { toast('Önizlenecek adım yok', 'info'); return; }
      stopPreview(false);
      const { events, total } = stepTimeline(m.steps, { gap: PREVIEW_GAP });
      const held = new Set();
      const timers = [];
      S.preview = { timers, index: null };
      for (const ev of events) {
        timers.push(setTimeout(() => {
          if (!S?.preview) return;
          S.preview.index = ev.index;
          $$('.mc-step', root).forEach((r) => r.classList.toggle('play', +r.dataset.i === ev.index));
          $(`.mc-step[data-i="${ev.index}"]`, root)?.scrollIntoView({ block: 'nearest' });
          const k = ev.step.code ? KEY_BY_CODE[ev.step.code] : null;
          if (ev.step.type === 'down' && k) { held.add(k.id); kb.flash(k.id); }
          if (ev.step.type === 'up' && k) held.delete(k.id);
          kb.setSelected([...held]);
        }, ev.at));
      }
      timers.push(setTimeout(() => stopPreview(), total + 250));
      renderEditor();
      const bar = $('.mc-progress i', root);
      bar.parentElement.classList.add('on');
      requestAnimationFrame(() => { bar.style.transition = `width ${total + 250}ms linear`; bar.style.width = '100%'; });
    }

    function stopPreview(render = true) {
      if (!S?.preview) return;
      S.preview.timers.forEach(clearTimeout);
      S.preview = null;
      kb.setSelected([]);
      if (render) renderEditor();
    }

    // Ekrandaki klavyeye tıklama → seçili adımın ardına tuş vuruşu ekle
    S.keyPointer = (id) => {
      if (S.onPointer) { S.onPointer(id); return; }
      if (S.rec || S.preview || !cur()) return;
      const code = KEY_BY_ID[id]?.code;
      if (!code || code === 'Fn') { toast('Fn tuşu makroya eklenemez', 'info'); return; }
      if (insertSteps([{ type: 'down', code }, { type: 'up', code }])) kb.flash(id);
    };

    kb.setMode('select');
    renderList();
    renderEditor();
    const unsub = store.subscribe((what) => {
      if (what === 'macros') {
        if (S.preview) stopPreview(false);
        if (!cur()) prefs.selectedId = macros()[0]?.id ?? null;
        renderList(); renderEditor();
      } else if (what === 'keymap') { renderList(); renderAssigned(); }
    });
    return () => {
      unsub();
      stopRecording({ render: false });
      stopPreview(false);
      S = null;
    };
  },

  onKeyPointer(id, type) {
    if (S && type === 'down') S.keyPointer(id);
  },
};
