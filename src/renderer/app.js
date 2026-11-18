// Uygulama girişi: iskeleti kurar, sayfaları yönetir, LED ve ekran önizleme döngüsünü çalıştırır.
import { KEYS, KEY_BY_CODE } from '../shared/layout.js';
import { computeFrame } from '../shared/effects.js';
import { KeyboardView } from './components/keyboard.js';
import { ScreenRenderer } from './components/screenRenderer.js';
import { $, $$, h, esc, icon, call, toast, confirmBox } from './components/ui.js';
import { store, initStore, rescan, readRealBattery, canWriteReal } from './lib/store.js';
import { PAGES } from './pages/index.js';
import { applyTheme } from './lib/theme.js';
import { showWhatsNew, showWelcome } from './components/whatsNew.js';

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
      <div class="brand"><span class="brand-mark">${icon('logo')}</span>RetroKey Studio</div>
      <div class="spacer"></div>
      <span class="safe-mode" id="modePill" title="Klavyeye yalnızca ışık ve klavye ayarları yazılır (kabloyla, yedek alınıp doğrulanarak). Tuş atama, makro, ekran ve firmware yazılmaz.">${icon('lock')}Güvenli mod — yalnızca ayarlar yazılır</span>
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
          <button class="btn clock-btn" id="clockBtn" type="button" hidden>${icon('clock')}<span>Saati eşitle</span></button>
          <div class="device-chip" id="deviceChip"></div>
          <div class="profile-bar">
            <select class="input" id="profileSelect" aria-label="Profil seç" title="Etkin profil" style="width:180px"></select>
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

function batteryHtml(lvl, title) {
  if (lvl == null) return `<span class="battery" title="${esc(title)}"><span class="cell"></span>—</span>`;
  return `<span class="battery" title="${esc(title)}"><span class="cell"><span class="fill ${lvl <= 20 ? 'low' : ''}" style="width:${lvl}%"></span></span>${lvl}%</span>`;
}

function renderDeviceChip() {
  const chip = $('#deviceChip');
  const scan = store.scan;
  if (scan?.found) {
    // Gerçek klavye takılı: bağlantı modu ve (okunduysa) gerçek pil
    const wired = scan.modes?.includes('usb');
    const connName = wired ? 'Kablolu' : '2.4 GHz alıcı';
    const r = store.real;
    const lvl = r?.battery?.level ?? null;
    const title = lvl != null ? `Gerçek pil %${lvl} · ${new Date(r.time).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} okundu · yenilemek için tıklayın`
      : r?.noReply ? 'Klavye yanıt vermedi (kapalı ya da uykuda olabilir) · tekrar denemek için tıklayın'
      : 'Pil henüz okunmadı · okumak için tıklayın (tek okuma komutu)';
    chip.classList.add('real');
    chip.title = title;
    chip.innerHTML = `
      <span class="dot ${r?.noReply ? 'warn' : ''}"></span>
      <div><div class="name">VGN X68</div><div class="meta">gerçek klavye · ${connName}</div></div>
      <span class="conn">${icon(wired ? 'usb' : 'wireless')}</span>
      ${batteryHtml(lvl, title)}`;
    return;
  }
  chip.classList.remove('real');
  chip.title = '';
  const d = store.device;
  if (!d) { chip.innerHTML = '<span class="dot warn"></span><span class="name">Cihaz yok</span>'; return; }
  const connIcon = d.connection === 'usb' ? 'usb' : d.connection === 'bt' ? 'bluetooth' : 'wireless';
  const lvl = d.battery?.level ?? 0;
  chip.innerHTML = `
    <span class="dot warn"></span>
    <div><div class="name">VGN X68</div><div class="meta">sahte cihaz · klavye bağlı değil</div></div>
    <span class="conn">${icon(connIcon)}</span>
    ${batteryHtml(lvl, `Sahte cihazın pili %${lvl}`)}`;
}

let batteryBusy = false;
async function chipClick() {
  if (!store.scan?.found || batteryBusy) return;
  batteryBusy = true;
  try {
    const b = await readRealBattery({ quiet: false });
    toast(b ? `Klavye pili %${b.level}` : 'Klavye yanıt vermedi (kapalı ya da uykuda olabilir)', b ? 'ok' : 'warn');
  } catch { /* bildirim call() içinde */ }
  finally { batteryBusy = false; }
}

/** Üst çubuktaki "Saati eşitle": klavye takılıyken görünür, kablo bağlıyken çalışır. */
function renderClockBtn() {
  const b = $('#clockBtn');
  b.hidden = !store.scan?.found;
  b.disabled = !canWriteReal() || clockBusy;
  b.title = canWriteReal() ? 'Klavyenin saatini bilgisayarın saatine eşitler' : 'Saati eşitlemek için klavyeyi kabloyla bağlayın';
}
let clockBusy = false;
async function syncClock({ quiet = false } = {}) {
  if (clockBusy || !canWriteReal()) return;
  clockBusy = true; renderClockBtn();
  try {
    await call(api.device.syncClock(), { quiet });
    toast(`Klavye saati eşitlendi (${new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })})`, 'ok');
  } catch { /* bildirim call() içinde */ }
  finally { clockBusy = false; renderClockBtn(); }
}

/** Takılıp çıkarma için 15 sn'de bir USB listesine bakar; isteğe bağlı olarak 5 dk'da bir pili okur. */
function startDeviceWatch() {
  let lastAuto = 0;
  const auto = async () => {
    if (!store.appSettings.autoBattery || !store.scan?.found || batteryBusy) return;
    if (Date.now() - lastAuto < 5 * 60 * 1000) return;
    lastAuto = Date.now();
    batteryBusy = true;
    try { await readRealBattery(); } catch { /* sessiz */ } finally { batteryBusy = false; }
  };
  let wasWired = canWriteReal();
  const autoClock = () => {
    // Klavye kabloyla bağlandığında (ya da açılışta bağlıysa) saati bir kez eşitle
    const w = canWriteReal();
    if (w && !wasWired && store.appSettings.autoClock !== false) syncClock({ quiet: true });
    wasWired = w;
  };
  setInterval(async () => {
    const changed = await rescan();
    if (changed && store.scan?.found) lastAuto = 0;
    auto();
    autoClock();
  }, 15000);
  auto();
  if (wasWired && store.appSettings.autoClock !== false) syncClock({ quiet: true });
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
  let lastLed = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    // Pencere gizliyken (tepside) çizim yok; görünürken ışık önizlemesi ~30 kare/sn
    if (document.hidden || now - lastLed < 32) return;
    lastLed = now;
    const t = (now - t0) / 1000;
    ctx.presses = ctx.presses.filter((p) => t - p.time < 4);
    const colors = ctx.ledOverride ? ctx.ledOverride(t) : computeFrame(store.profile.lighting, KEYS, store.appSettings.animations ? t : 0, ctx.presses);
    ctx.kb.setLedColors(colors);
    if (now - lastScreen > 40) {
      lastScreen = now;
      screen.resize(store.appSettings.displayWidth, store.appSettings.displayHeight);
      screen.draw(store.profile.display, { ...store.device, caps: capsOn, winLock: store.profile.settings.winLock }, now);
    }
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
    if (['all', 'switched', 'device', 'scan', 'real'].includes(what)) { renderDeviceChip(); renderClockBtn(); }
    if (['all', 'switched', 'settings'].includes(what)) ctx.kb.setIndicators({ win: store.profile.settings.winLock });
    if ((what === 'switched' || what === 'all') && current) queueMicrotask(() => showPage(current.page.id));
  });
  renderProfileSelect();
  renderDeviceChip();
  $('#deviceChip').addEventListener('click', chipClick);
  $('#clockBtn').addEventListener('click', () => syncClock());
  renderClockBtn();
  ctx.kb.setIndicators({ win: store.profile.settings.winLock });
  const info = await call(api.app.info(), { quiet: true }).catch(() => null);
  if (info) {
    const ver = $('#ver');
    ver.textContent = `v${info.version}`;
    ver.title = 'Yenilikler';
    ver.addEventListener('click', () => showWhatsNew());
    // Yeni sürüm ilk kez açıldıysa yenilikleri bir kez göster
    // İlk açılışta hoş geldin, sonraki sürümlerde bir kez "Yenilikler"
    if (!info.capture && store.appSettings.lastSeenVersion !== info.version) {
      const first = !store.appSettings.welcomed && !store.appSettings.lastSeenVersion; // daha önce hiç açılmamış
      store.appSettings.lastSeenVersion = info.version;
      store.appSettings.welcomed = true;
      call(api.app.setSettings({ lastSeenVersion: info.version, welcomed: true }), { quiet: true }).catch(() => {});
      if (!api.__shim) setTimeout(() => (first ? showWelcome() : showWhatsNew()), 600);
    }
  }
  let last = 'lighting';
  try { last = localStorage.getItem('lastPage') || last; } catch { /* yok */ }
  await showPage(last);
  startLoop();
  startDeviceWatch();
}

main();
