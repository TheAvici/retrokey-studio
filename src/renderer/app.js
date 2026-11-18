// Uygulama girişi: iskeleti kurar, sayfaları yönetir, LED ve ekran önizleme döngüsünü çalıştırır.
import { KEYS, KEY_BY_CODE } from '../shared/layout.js';
import { computeFrame } from '../shared/effects.js';
import { KeyboardView } from './components/keyboard.js';
import { ScreenRenderer } from './components/screenRenderer.js';
import { $, $$, h, esc, icon, call, toast, confirmBox } from './components/ui.js';
import { store, initStore } from './lib/store.js';
import { PAGES } from './pages/index.js';
import { applyTheme } from './lib/theme.js';

const api = window.vgn;

/** Sayfaların kullandığı bağlam. */
const ctx = {
  store, api,
  kb: null,
  ledOverride: null,   // () => string[]  (null = canlı efekt önizlemesi)
  presses: [],         // tepkili efektler için
  setLedOverride(fn) { this.ledOverride = fn; },
  navigate: (id) => showPage(id),
};

let current = null;   // { page, cleanup }

function buildShell() {
  document.body.appendChild(h(`
  <div class="app">
    <div class="titlebar">
      <div class="brand"><span class="brand-mark">${icon('logo')}</span>RETROKEY STUDIO</div>
      <div class="stripes"><i></i><i></i><i></i></div>
      <div class="spacer"></div>
      <span class="mode-pill mock" id="modePill" title="Ayarlar şu an sahte cihaza uygulanıyor; gerçek klavyeye hiçbir şey gönderilmez.">SAHTE CİHAZ · GÜVENLİ MOD</span>
      <div class="win-controls">
        <button id="wMin" aria-label="Küçült">${icon('min')}</button>
        <button id="wMax" aria-label="Büyüt">${icon('max')}</button>
        <button id="wClose" class="close" aria-label="Kapat">${icon('close')}</button>
      </div>
    </div>
    <div class="body">
      <nav class="nav" id="nav"></nav>
      <main class="main">
        <header class="topbar">
          <div><h1 id="pageTitle"></h1><div class="sub" id="pageSub"></div></div>
          <div class="spacer"></div>
          <div class="device-chip" id="deviceChip"></div>
          <div class="profile-bar">
            <select class="input" id="profileSelect" aria-label="Profil seç" style="width:180px"></select>
            <button class="btn primary" id="saveBtn" title="Profili kaydet (Ctrl+S)">${icon('save')}<span>Kaydet</span></button>
          </div>
        </header>
        <section class="stage" id="stage"></section>
        <section class="page" id="page"></section>
      </main>
    </div>
  </div>`));

  $('#wMin').onclick = () => api.win.minimize();
  $('#wMax').onclick = () => api.win.toggleMaximize();
  $('#wClose').onclick = () => api.win.close();

  const nav = $('#nav');
  for (const p of PAGES) {
    const b = h(`<button data-page="${p.id}" title="${esc(p.title)}">${icon(p.icon)}<span>${esc(p.short || p.title)}</span></button>`);
    b.onclick = () => showPage(p.id);
    nav.appendChild(b);
  }
  nav.appendChild(h('<div class="grow"></div>'));
  nav.appendChild(h('<div class="ver" id="ver"></div>'));

  ctx.kb = new KeyboardView($('#stage'), {
    onKeyPointer: (id, type, ev) => current?.page.onKeyPointer?.(id, type, ev),
    onKeyHover: (id) => current?.page.onKeyHover?.(id),
  });

  $('#saveBtn').onclick = () => store.saveProfile().catch(() => {});
  $('#profileSelect').onchange = (e) => { if (e.target.value) switchProfile(e.target.value); };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); store.saveProfile().catch(() => {}); }
  });
}

async function switchProfile(id) {
  if (store.dirty) {
    const ok = await confirmBox('Kaydedilmemiş değişiklikler', 'Bu profildeki değişiklikler kaydedilmedi. Yine de başka profile geçilsin mi?', 'Geç');
    if (!ok) { renderProfileSelect(); return; }
  }
  await store.loadProfile(id).catch(() => {});
}

function renderProfileSelect() {
  const sel = $('#profileSelect');
  sel.innerHTML = store.profiles.map((p) => `<option value="${esc(p.id)}" ${p.id === store.profileId ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  if (!store.profiles.some((p) => p.id === store.profileId)) {
    sel.insertAdjacentHTML('afterbegin', `<option value="" selected>${esc(store.profile.name)} (kaydedilmedi)</option>`);
  }
  $('#saveBtn span').textContent = store.dirty ? 'Kaydet •' : 'Kaydet';
}

function renderDeviceChip() {
  const d = store.device;
  const chip = $('#deviceChip');
  if (!d) { chip.innerHTML = '<span class="dot warn"></span><span class="name">Cihaz yok</span>'; return; }
  const connIcon = d.connection === 'usb' ? 'usb' : d.connection === 'bt' ? 'bluetooth' : 'wireless';
  const connName = d.connection === 'usb' ? 'Kablolu' : d.connection === 'bt' ? 'Bluetooth' : '2.4 GHz';
  const lvl = d.battery?.level ?? 0;
  const real = store.scan?.found ? `<span class="badge teal" title="Gerçek klavye algılandı (salt-okunur)">X68 BAĞLI</span>` : '';
  chip.innerHTML = `
    <span class="dot ${d.kind === 'mock' ? 'warn' : ''}"></span>
    <div><div class="name">VGN X68</div><div class="meta">${d.kind === 'mock' ? 'sahte cihaz' : 'gerçek'} · ${connName}</div></div>
    <span style="width:18px;height:18px;display:inline-block" title="${connName}">${icon(connIcon)}</span>
    <span class="battery" title="Pil ${lvl}%${d.battery?.charging ? ' (şarj oluyor)' : ''}"><span class="cell"><span class="fill ${lvl <= 20 ? 'low' : ''}" style="width:${lvl}%"></span></span>${lvl}%</span>
    ${real}`;
}

async function showPage(id) {
  const page = PAGES.find((p) => p.id === id) || PAGES[0];
  if (current?.cleanup) try { current.cleanup(); } catch (e) { console.error(e); }
  const entry = { page, cleanup: null };
  current = entry;
  ctx.ledOverride = null;
  ctx.kb.setSelected([]);
  ctx.kb.setLegends(null);
  ctx.kb.setMode('view');
  $$('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.page === page.id));
  $('#stage').dataset.size = page.stage || 'full';
  $('#pageTitle').textContent = page.title;
  $('#pageSub').textContent = page.subtitle || '';
  const root = $('#page');
  root.innerHTML = '';
  root.scrollTop = 0;
  let cleanup = null;
  try { cleanup = await page.mount(root, ctx); }
  catch (e) { console.error(e); root.innerHTML = `<div class="card"><h2>Hata</h2><p>${esc(e.message)}</p></div>`; }
  if (current !== entry) { try { cleanup?.(); } catch (e) { console.error(e); } return; } // bu arada başka sayfaya geçildi
  entry.cleanup = cleanup;
  try { localStorage.setItem('lastPage', page.id); } catch { /* yok */ }
}

function startLoop() {
  const screen = new ScreenRenderer(ctx.kb.screen);
  let capsOn = false;
  const t0 = performance.now();
  let lastScreen = 0;
  const frame = (now) => {
    const t = (now - t0) / 1000;
    ctx.presses = ctx.presses.filter((p) => t - p.time < 4);
    const colors = ctx.ledOverride ? ctx.ledOverride(t) : computeFrame(store.profile.lighting, KEYS, store.appSettings.animations ? t : 0, ctx.presses);
    ctx.kb.setLedColors(colors);
    if (now - lastScreen > 40) {
      lastScreen = now;
      screen.resize(store.appSettings.displayWidth, store.appSettings.displayHeight);
      screen.draw(store.profile.display, { ...store.device, caps: capsOn, winLock: store.profile.settings.winLock }, now);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // Fiziksel klavyedeki basışlar önizlemeye yansır (yalnızca bu pencere odaktayken, tarayıcı olaylarıyla)
  const t0s = performance.now();
  window.addEventListener('keydown', (e) => {
    const k = KEY_BY_CODE[e.code];
    if (!k || e.repeat) return;
    if (e.target.matches?.('input, textarea, select')) return;
    ctx.presses.push({ index: k.index, time: (performance.now() - t0s) / 1000 });
    ctx.kb.flash(k.id);
    current?.page.onPhysicalKey?.(k.id, e);
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'CapsLock') { capsOn = e.getModifierState('CapsLock'); ctx.kb.setIndicators({ caps: capsOn, win: store.profile.settings.winLock }); } });
}

async function main() {
  buildShell();
  try { await initStore(); } catch (e) { toast(`Başlatma hatası: ${e.message}`, 'error', 8000); }
  applyTheme(store.appSettings.theme);
  store.subscribe((what) => {
    if (['all', 'switched', 'saved', 'profiles', 'lighting', 'keymap', 'macros', 'display', 'settings'].includes(what)) renderProfileSelect();
    if (['all', 'switched', 'device', 'scan'].includes(what)) renderDeviceChip();
    if (['all', 'switched', 'settings'].includes(what)) ctx.kb.setIndicators({ win: store.profile.settings.winLock });
    if ((what === 'switched' || what === 'all') && current) queueMicrotask(() => showPage(current.page.id));
  });
  renderProfileSelect();
  renderDeviceChip();
  ctx.kb.setIndicators({ win: store.profile.settings.winLock });
  const info = await call(api.app.info(), { quiet: true }).catch(() => null);
  if (info) $('#ver').textContent = `v${info.version}`;
  let last = 'lighting';
  try { last = localStorage.getItem('lastPage') || last; } catch { /* yok */ }
  await showPage(last);
  startLoop();
}

main();
