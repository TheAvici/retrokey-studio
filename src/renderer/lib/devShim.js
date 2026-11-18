// YALNIZCA GELİŞTİRME: Uygulama Electron dışında (düz tarayıcıda) açıldığında
// window.vgn yoksa bellekte çalışan bir taklit API sağlar. Electron'da hiç yüklenmez.
import { defaultProfile, normalizeProfile, serializeProfile, parseProfile } from '../../shared/profile.js';

const ok = (data) => Promise.resolve({ ok: true, data });
const fail = (error, code) => Promise.resolve({ ok: false, error, code });
const slug = (n) => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'profil';
const listeners = { log: new Set(), battery: new Set() };
const profiles = new Map([['varsayilan', defaultProfile('Varsayılan')]]);
let active = 'varsayilan';
let state = defaultProfile('Klavye belleği');
let connection = 'usb';
const battery = { level: 76, charging: true };
const log = [];
let settings = { displayWidth: 160, displayHeight: 96, pixelFormat: 'rgb565be', theme: 'light', animations: true, closeToTray: true, launchAtLogin: false, autoBattery: false, liveWrite: true, autoClock: true };
const record = (text) => { const e = { time: Date.now(), dir: 'out', text, bytes: 0 }; log.push(e); listeners.log.forEach((f) => f(e)); };
const info = () => ({ id: 'mock', name: 'VGN X68 (Sahte cihaz)', kind: 'mock', vid: 0x320f, pid: 0x5055, firmware: 'SHIM', connection, battery: { ...battery }, writable: true, capabilities: {} });

window.vgn = {
  __shim: true,
  app: {
    info: () => ok({ version: '0.0.0-tarayici', electron: '-', userData: '-', mode: 'mock' }),
    getSettings: () => ok(settings),
    setSettings: (p) => ok((settings = { ...settings, ...p })),
    openExternalDocs: () => fail('Tarayıcı modunda kullanılamaz'),
  },
  win: { minimize: () => ok(), toggleMaximize: () => ok(), close: () => ok() },
  device: {
    info: () => ok(info()),
    state: () => ok(structuredClone(state)),
    apply: (section, data) => { state = normalizeProfile({ ...state, [section]: data }).profile; record(`${section} uygulandı`); return ok(structuredClone(state)); },
    applyProfile: (p) => { state = normalizeProfile(p).profile; record('Profil uygulandı'); return ok(structuredClone(state)); },
    syncTime: () => { record('Saat eşitlendi'); return ok(); },
    factoryReset: () => { state = defaultProfile('Klavye belleği'); record('Fabrika ayarı'); return ok(); },
    log: () => ok(log.slice(-200)),
    scan: () => ok(location.search.includes('x68')
      ? { hidAvailable: true, error: null, found: true, modes: location.search.includes('usb') ? ['usb', '2.4g'] : ['2.4g'], interfaces: [], totalHidDevices: 1 }
      : { hidAvailable: false, error: 'Tarayıcı modu', found: false, modes: [], interfaces: [], totalHidDevices: 0 }),
    readDescriptor: () => fail('Tarayıcı modunda kullanılamaz'),
    writeSettings: () => ok({ changed: true, verified: true, diff: [{ offset: 6 }] }),
    syncClock: () => ok({ changed: true, verified: true, diff: [] }),
    restoreBackup: () => ok({ changed: true, verified: true, diff: [{ offset: 6 }] }),
    readBattery: () => ok({ level: 100, flag: 1, mode: 'kablolu', time: Date.now() }),
    listBackups: () => ok([{ file: 'x68-ayar-blogu-ornek.json', created: '2026-11-18T03:23:48.059Z', mode: 'kablolu', hex: '0001040200ffffffff0000000000000000000000ff00000000000000000000000000001605000318110064000000000000000000000000000000000000000000' }]),
    readParams: () => ok({
      time: Date.now(), product: 'SUBOR X68 (taklit)', battery: { level: 100, flag: 1 },
      decoded: { hex: '0001040200ffffffff0000000000000000000000ff00000000000000000000000000001605000318110064000000000000000000000000000000000000000000', profile: 0, modeByte: 1, modeName: 'Akışı Takip Et', lightOn: true, nkro: true, wasdSwap: false, macMode: false, sleepMinutes: null, hubMapped: ['direction', 'pollingRate', 'lightOn', 'sleepMinutes', 'nkro', 'wasdSwap', 'macMode'], effect: 'flow', multicolor: true, brightnessLevel: 4, speedLevel: 2, direction: 0, color: '#ffffff', winLock: false, pollingRate: 1000, kroFlag: 255, clock: { second: 16, minute: 5, hour: 0, weekday: 3, day: 18, month: 11 }, verified: ['modeByte', 'multicolor', 'brightnessLevel', 'speedLevel', 'color', 'winLock'] }, mode: 'kablolu',
      patch: { lighting: { effect: 'flow', multicolor: true, brightness: 100, speed: 3, direction: 'right' }, settings: { winLock: false, pollingRate: 1000 } },
    }),
    setMockConnection: (m) => { connection = m; battery.charging = m === 'usb'; listeners.battery.forEach((f) => f({ ...battery })); return ok(info()); },
    onLog: (cb) => { listeners.log.add(cb); return () => listeners.log.delete(cb); },
    onBattery: (cb) => { listeners.battery.add(cb); return () => listeners.battery.delete(cb); },
  },
  profiles: {
    list: () => ok([...profiles].map(([id, p]) => ({ id, name: p.name, updated: Date.now() }))),
    load: (id) => (profiles.has(id) ? ok({ profile: structuredClone(profiles.get(id)), warnings: [] }) : fail('Profil yok')),
    save: (p, o = {}) => { const r = normalizeProfile(p); const id = slug(r.profile.name); if (profiles.has(id) && o.overwrite === false && id !== o.previousId) return fail('Bu adda bir profil zaten var'); profiles.set(id, r.profile); return ok({ id, ...r }); },
    remove: (id) => { profiles.delete(id); return ok(); },
    rename: (id, name) => { const p = profiles.get(id); profiles.delete(id); p.name = name; profiles.set(slug(name), p); return ok({ id: slug(name), profile: p, warnings: [] }); },
    exportFile: (p) => { const blob = new Blob([serializeProfile(normalizeProfile(p).profile)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${p.name}.retrokey.json`; a.click(); return ok('indirildi'); },
    importFile: () => new Promise((resolve) => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = '.json';
      i.onchange = async () => { try { resolve({ ok: true, data: parseProfile(await i.files[0].text()) }); } catch (e) { resolve({ ok: false, error: e.message }); } };
      i.click();
    }),
    getActive: () => ok(active),
    setActive: (id) => ok((active = id)),
  },
};
