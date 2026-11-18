// Electron ana süreç: pencere, güvenli IPC, profil deposu, cihaz yöneticisi.
import { app, BrowserWindow, ipcMain, dialog, shell, Menu } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DeviceManager } from '../device/deviceManager.js';
import { readDescriptor, readParams, readBattery, writeSettings } from '../device/realDevice.js';
import { ProfileStore } from './profileStore.js';
import { createTray } from './tray.js';
import { serializeProfile, parseProfile, normalizeProfile } from '../shared/profile.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');

// Tek kopya. Geliştirici ekran görüntüsü modu (--capture) açık uygulamaya takılmasın diye hariç.
const CAPTURE_ALLOWED = !app.isPackaged || process.env.RETROKEY_DEV_CAPTURE === '1';
if (!(CAPTURE_ALLOWED && process.argv.includes('--capture')) && !app.requestSingleInstanceLock()) { app.exit(0); }

let win;
const manager = new DeviceManager();
let store;
const settingsFile = () => path.join(app.getPath('userData'), 'app-settings.json');
const THEME_IDS = ['light', 'dark', 'arcade', 'arcade-night'];
const DEFAULT_APP_SETTINGS = { displayWidth: 160, displayHeight: 96, pixelFormat: 'rgb565be', theme: 'light', animations: true, closeToTray: true, launchAtLogin: false, autoBattery: false, liveWrite: true, autoClock: true };
const CAPTURE = process.argv.includes('--capture');
const START_HIDDEN = process.argv.includes('--hidden');
let tray = null;
let quitting = false;
let trayHintShown = false;

let appSettingsCache = null;
let settingsWrite = Promise.resolve();
async function readAppSettings() {
  if (!appSettingsCache) {
    try { appSettingsCache = { ...DEFAULT_APP_SETTINGS, ...JSON.parse(await fs.readFile(settingsFile(), 'utf8')) }; }
    catch { appSettingsCache = { ...DEFAULT_APP_SETTINGS }; }
    // Eski varsayılan (160×80 küçük uçlu tahmini) hiç değiştirilmemişse gerçek X68 ekranına (160×96, büyük uçlu) geç
    const c = appSettingsCache;
    if (!c.displayMigrated && c.displayWidth === 160 && c.displayHeight === 80 && c.pixelFormat === 'rgb565le') {
      Object.assign(c, { displayHeight: 96, pixelFormat: 'rgb565be' });
    }
    c.displayMigrated = true;
    // Elle düzenlenmiş dosyaya karşı alanları doğrula
    if (!(Number.isInteger(c.displayWidth) && c.displayWidth >= 32 && c.displayWidth <= 480)) c.displayWidth = DEFAULT_APP_SETTINGS.displayWidth;
    if (!(Number.isInteger(c.displayHeight) && c.displayHeight >= 32 && c.displayHeight <= 480)) c.displayHeight = DEFAULT_APP_SETTINGS.displayHeight;
    if (!['rgb565le', 'rgb565be'].includes(c.pixelFormat)) c.pixelFormat = DEFAULT_APP_SETTINGS.pixelFormat;
    if (!THEME_IDS.includes(c.theme)) c.theme = DEFAULT_APP_SETTINGS.theme;
    for (const k of ['animations', 'closeToTray', 'launchAtLogin', 'autoBattery', 'liveWrite', 'autoClock']) if (typeof c[k] !== 'boolean') c[k] = DEFAULT_APP_SETTINGS[k];
  }
  return { ...appSettingsCache };
}

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 1180, minHeight: 760,
    frame: false, backgroundColor: '#e9e2d0', show: false,
    title: 'RetroKey Studio',
    icon: path.join(ROOT, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false,
    },
  });
  win.once('ready-to-show', () => { if (!(START_HIDDEN && tray)) win.show(); });
  // Windows oturumu kapanırken/kapatılırken tepsiye saklanma, gerçekten çık
  win.on('query-session-end', () => { quitting = true; });
  win.on('session-end', () => { quitting = true; });
  // Kapatınca tepside çalışmaya devam et (ayar açıksa). Çıkış tepsi menüsünden yapılır.
  win.on('close', (e) => {
    if (quitting || !tray || appSettingsCache?.closeToTray === false) return;
    e.preventDefault();
    win.hide();
    if (!trayHintShown) {
      trayHintShown = true;
      tray.displayBalloon({ iconType: 'info', title: 'RetroKey Studio tepside', content: 'Uygulama arka planda çalışıyor. Açmak için simgeye tıklayın, kapatmak için sağ tık → Çıkış.' });
    }
  });
  const capIdx = process.argv.indexOf('--capture');
  if (CAPTURE_ALLOWED && capIdx > 0 && process.argv[capIdx + 1]) win.webContents.once('did-finish-load', () => capturePages(process.argv[capIdx + 1]));
  win.loadFile(path.join(ROOT, 'src', 'renderer', 'index.html'));
  // Dış bağlantılar sistem tarayıcısında açılsın, uygulama içinde gezinme olmasın
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  if (process.argv.includes('--devtools')) win.webContents.openDevTools({ mode: 'detach' });
}

/** Geliştirme: her sayfanın ekran görüntüsünü alıp çıkar (--capture <klasör> [--dark | --theme <id>] [--size GxY]). */
async function capturePages(dir) {
  try { await capturePagesInner(dir); } catch (e) { console.error(e); } finally { app.quit(); }
}
async function capturePagesInner(dir) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await fs.mkdir(dir, { recursive: true });
  await wait(1500);
  const sizeIdx = process.argv.indexOf('--size');
  const sz = sizeIdx > 0 ? /^(\d{3,4})x(\d{3,4})$/.exec(process.argv[sizeIdx + 1] || '') : null;
  if (sz) { win.setContentSize(+sz[1], +sz[2]); await wait(400); }
  const themeIdx = process.argv.indexOf('--theme');
  const theme = process.argv.includes('--dark') ? 'dark' : (THEME_IDS.includes(process.argv[themeIdx + 1]) && themeIdx > 0 ? process.argv[themeIdx + 1] : null);
  if (theme) await win.webContents.executeJavaScript(`document.documentElement.dataset.theme=${JSON.stringify(theme)};document.documentElement.dataset.tone=${JSON.stringify(theme.endsWith('dark') || theme.endsWith('night') ? 'dark' : 'light')}`);
  const ids = await win.webContents.executeJavaScript("[...document.querySelectorAll('#nav button')].map(b => b.dataset.page)");
  for (const id of ids) {
    await win.webContents.executeJavaScript(`document.querySelector('[data-page="${id}"]').click()`);
    await wait(900);
    const img = await win.webContents.capturePage();
    await fs.writeFile(path.join(dir, `${id}.png`), img.toPNG());
  }
  const errors = await win.webContents.executeJavaScript('window.__errors || []');
  await fs.writeFile(path.join(dir, 'errors.json'), JSON.stringify(errors, null, 2));
}

const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };

function wire() {
  const dev = () => manager.active;
  manager.mock.on('log', (e) => send('device:log', e));
  manager.mock.on('battery', (b) => send('device:battery', b));

  const appPage = pathToFileURL(path.join(ROOT, 'src', 'renderer', 'index.html')).href;
  const handle = (ch, fn) => ipcMain.handle(ch, async (e, ...args) => {
    if (e.senderFrame?.url !== appPage) return { ok: false, error: 'Yetkisiz çağrı' };
    try { return { ok: true, data: await fn(...args) }; }
    catch (err) { return { ok: false, error: err?.message || String(err), code: err?.code }; }
  });

  handle('app:info', async () => ({
    version: app.getVersion(), electron: process.versions.electron, userData: app.getPath('userData'),
    mode: manager.mode,
    capture: CAPTURE_ALLOWED && process.argv.includes('--capture'),
  }));
  handle('app:getSettings', readAppSettings);
  handle('app:setSettings', (patch) => (settingsWrite = settingsWrite.catch(() => {}).then(async () => {
    const cur = await readAppSettings();
    const next = { ...cur };
    if (Number.isInteger(patch?.displayWidth) && patch.displayWidth >= 32 && patch.displayWidth <= 480) next.displayWidth = patch.displayWidth;
    if (Number.isInteger(patch?.displayHeight) && patch.displayHeight >= 32 && patch.displayHeight <= 480) next.displayHeight = patch.displayHeight;
    if (['rgb565le', 'rgb565be'].includes(patch?.pixelFormat)) next.pixelFormat = patch.pixelFormat;
    if (typeof patch?.animations === 'boolean') next.animations = patch.animations;
    if (THEME_IDS.includes(patch?.theme)) next.theme = patch.theme;
    if (typeof patch?.closeToTray === 'boolean') next.closeToTray = patch.closeToTray;
    if (typeof patch?.autoBattery === 'boolean') next.autoBattery = patch.autoBattery;
    if (typeof patch?.liveWrite === 'boolean') next.liveWrite = patch.liveWrite;
    if (typeof patch?.autoClock === 'boolean') next.autoClock = patch.autoClock;
    if (typeof patch?.welcomed === 'boolean') next.welcomed = patch.welcomed;
    if (typeof patch?.lastSeenVersion === 'string' && /^\d+\.\d+\.\d+$/.test(patch.lastSeenVersion)) next.lastSeenVersion = patch.lastSeenVersion;
    if (typeof patch?.launchAtLogin === 'boolean') {
      next.launchAtLogin = patch.launchAtLogin;
      // Yalnızca kullanıcı ayarı açıp kapatınca, yalnızca paketli sürümde (geliştirmede electron.exe kaydedilmesin)
      // Taşınabilir sürüm geçici klasörden çalışır; kayıt asıl .exe'yi göstermeli
      if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: patch.launchAtLogin, path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, args: ['--hidden'] });
    }
    appSettingsCache = next;
    await fs.writeFile(settingsFile(), JSON.stringify(next, null, 2), 'utf8');
    return next;
  })));
  handle('app:openDoc', async (name) => {
    const allowed = { arastirma: 'docs/ARASTIRMA.md', protokol: 'docs/PROTOKOL.md' };
    if (!Object.hasOwn(allowed, name)) throw new Error('Bilinmeyen belge');
    const p = app.isPackaged ? path.join(process.resourcesPath, allowed[name]) : path.join(ROOT, allowed[name]);
    const err = await shell.openPath(p);
    if (err) throw new Error(err);
  });

  handle('win:minimize', () => win.minimize());
  handle('win:toggleMaximize', () => (win.isMaximized() ? win.unmaximize() : win.maximize()));
  handle('win:close', () => win.close());

  handle('device:info', () => dev().getInfo());
  handle('device:state', () => dev().getState());
  handle('device:apply', async (section, data) => {
    const map = { lighting: 'applyLighting', keymap: 'applyKeymap', macros: 'applyMacros', display: 'applyDisplay', settings: 'applySettings' };
    if (!Object.hasOwn(map, section)) throw new Error('Bilinmeyen bölüm');
    await dev()[map[section]](data);
    return null;
  });
  handle('device:applyProfile', async (p) => {
    const { profile } = normalizeProfile(p);
    await dev().applyProfile(profile);
    return null;
  });
  handle('device:syncTime', () => dev().syncTime(new Date()));
  handle('device:factoryReset', () => dev().factoryReset());
  handle('device:log', () => manager.mock.log.slice(-200));
  handle('device:scan', () => manager.scan());
  handle('device:readDescriptor', (p) => readDescriptor(String(p)));
  // Gerçek klavyeden ayar bloğunu oku (yalnızca 05 okuma). Her okuma yedeklenir.
  handle('device:readParams', async () => {
    const res = await readParams({ log: (e) => send('device:log', { time: Date.now(), real: true, ...e, text: `[X68] ${e.text}` }) });
    try {
      const dir = path.join(app.getPath('userData'), 'yedekler');
      await fs.mkdir(dir, { recursive: true });
      const stamp = new Date(res.time).toISOString().replace(/[:.]/g, '-');
      await fs.writeFile(path.join(dir, `x68-ayar-blogu-${stamp}.json`), JSON.stringify({
        product: res.product, created: new Date(res.time).toISOString(), mode: res.mode, parametersHex: res.decoded.hex,
      }, null, 2) + '\n');
      res.backupDir = dir;
    } catch { /* yedek yazılamazsa okuma sonucu yine döner */ }
    return res;
  });
  handle('device:readBattery', () => readBattery({ log: (e) => send('device:log', { time: Date.now(), real: true, ...e, text: `[X68] ${e.text}` }) }));
  // Kayıtlı ayar bloğu yedekleri (yalnızca dosya okuma; klavyeye bir şey gönderilmez)
  // ---- Klavyeye YAZMA: yalnızca ayar bloğu, yalnızca kablolu, önce yedek, sonra doğrulama ----
  const realLog = (e) => send('device:log', { time: Date.now(), real: true, ...e, text: `[X68] ${e.text}` });
  let lastAutoBackup = 0;
  const saveBlockBackup = async (bytes, note, { force = false } = {}) => {
    // Canlı yazmada her değişiklikte yedek almamak için: oturumda 10 dakikada bir (geri yüklemede her zaman)
    if (!force && Date.now() - lastAutoBackup < 10 * 60 * 1000) return;
    lastAutoBackup = Date.now();
    const dir = path.join(app.getPath('userData'), 'yedekler');
    await fs.mkdir(dir, { recursive: true });
    try { // en yeni 100 yedek tutulur
      const old = (await fs.readdir(dir)).filter((n) => /^x68-ayar-blogu-.*\.json$/i.test(n)).sort();
      for (const n of old.slice(0, Math.max(0, old.length - 99))) await fs.unlink(path.join(dir, n)).catch(() => {});
    } catch { /* yoksay */ }
    const created = new Date().toISOString();
    await fs.writeFile(path.join(dir, `x68-ayar-blogu-${created.replace(/[:.]/g, '-')}.json`), JSON.stringify({
      product: 'SUBOR X68', created, mode: 'kablolu', note, parametersHex: Buffer.from(bytes).toString('hex'),
    }, null, 2) + '\n');
  };
  handle('device:writeSettings', async (part) => {
    if (!part || typeof part !== 'object') throw new Error('Geçersiz istek');
    const { profile } = normalizeProfile({ lighting: part.lighting, settings: part.settings });
    return writeSettings({ lighting: part.lighting ? profile.lighting : undefined, settings: part.settings ? profile.settings : undefined },
      { log: realLog, onBackup: (b) => saveBlockBackup(b, 'yazma öncesi') });
  });
  handle('device:syncClock', () => writeSettings({ clock: true }, { log: realLog }));
  handle('device:restoreBackup', async (file) => {
    if (typeof file !== 'string' || !/^x68-ayar-blogu-[\w.-]+\.json$/i.test(file)) throw new Error('Geçersiz yedek adı');
    const dirs = [path.join(app.getPath('userData'), 'yedekler')];
    if (!app.isPackaged) dirs.push(path.join(ROOT, 'docs', 'yedekler'));
    for (const dir of dirs) {
      const fp = path.join(dir, file);
      let j;
      try { if ((await fs.stat(fp)).size > 64 * 1024) continue; j = JSON.parse(await fs.readFile(fp, 'utf8')); } catch { continue; }
      if (typeof j.parametersHex !== 'string' || !/^[0-9a-f]{128}$/i.test(j.parametersHex)) throw new Error('Yedek bozuk');
      const upto = j.mode === 'kablolu' ? 64 : 32; // 2.4G yedeklerinde yalnızca ışık/ayar alanları güvenilir
      return writeSettings({ block: Buffer.from(j.parametersHex, 'hex'), upto },
        { log: realLog, onBackup: (b) => saveBlockBackup(b, `geri yükleme öncesi (${file})`, { force: true }) });
    }
    throw new Error('Yedek bulunamadı');
  });
  handle('device:listBackups', async () => {
    const dirs = [path.join(app.getPath('userData'), 'yedekler')];
    if (!app.isPackaged) dirs.push(path.join(ROOT, 'docs', 'yedekler'));
    const out = [];
    for (const dir of dirs) {
      let names = [];
      try { names = (await fs.readdir(dir)).filter((n) => /^x68-ayar-blogu-.*\.json$/i.test(n)); } catch { continue; }
      for (const name of names.slice(-200)) {
        try {
          const fp = path.join(dir, name);
          if ((await fs.stat(fp)).size > 64 * 1024) continue; // yedek dosyası küçük olmalı
          const j = JSON.parse(await fs.readFile(fp, 'utf8'));
          if (typeof j.parametersHex !== 'string' || !/^[0-9a-f]{128}$/i.test(j.parametersHex)) continue;
          out.push({ file: name, created: String(j.created || ''), mode: String(j.mode || ''), hex: j.parametersHex.toLowerCase() });
        } catch { /* bozuk dosya atlanır */ }
      }
    }
    return out.sort((a, b) => b.created.localeCompare(a.created)).slice(0, 100);
  });
  handle('device:setMockConnection', (mode) => {
    if (!['usb', '2.4g', 'bt'].includes(mode)) throw new Error('Geçersiz mod');
    manager.mock.setConnection(mode);
    return manager.mock.getInfo();
  });

  handle('profiles:list', () => store.list());
  handle('profiles:load', (id) => store.load(id));
  handle('profiles:save', (p, opts) => store.save(p, {
    previousId: typeof opts?.previousId === 'string' ? opts.previousId : null,
    overwrite: opts?.overwrite !== false,
  }));
  handle('profiles:remove', (id) => store.remove(id));
  handle('profiles:rename', (id, name) => store.rename(id, name));
  handle('profiles:getActive', async () => (await store.getMeta()).active || null);
  handle('profiles:setActive', async (id) => (await store.setMeta({ active: id })).active);
  handle('profiles:export', async (p) => {
    const { profile } = normalizeProfile(p);
    const res = await dialog.showSaveDialog(win, {
      title: 'Profili dışa aktar', defaultPath: `${profile.name.replace(/[\/:*?"<>|]/g, '_')}.retrokey.json`,
      filters: [{ name: 'RetroKey profili', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return null;
    await fs.writeFile(res.filePath, serializeProfile(profile), 'utf8');
    return res.filePath;
  });
  handle('profiles:import', async () => {
    const res = await dialog.showOpenDialog(win, {
      title: 'Profil içe aktar', properties: ['openFile'],
      filters: [{ name: 'RetroKey profili', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const st = await fs.stat(res.filePaths[0]);
    if (st.size > 30 * 1024 * 1024) throw new Error('Dosya çok büyük (30 MB sınırı)');
    return parseProfile(await fs.readFile(res.filePaths[0], 'utf8'));
  });
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  store = new ProfileStore(path.join(app.getPath('userData'), 'profiles'));
  await store.init();
  wire();
  await readAppSettings();
  if (!CAPTURE) {
    tray = createTray({
      iconPath: path.join(ROOT, 'build', 'icon.png'),
      onShow: showWindow,
      onQuit: () => { quitting = true; app.quit(); },
    });
  }
  createWindow();
});

function showWindow() {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
app.on('before-quit', () => { quitting = true; });

app.on('second-instance', () => showWindow());
app.on('window-all-closed', async () => { await manager.dispose(); app.quit(); });
