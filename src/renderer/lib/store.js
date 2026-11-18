// Uygulama durumu: çalışılan profil, cihaz bilgisi, profil listesi.
// Değişiklikler cihaza (şimdilik sahte cihaz) kısa gecikmeyle otomatik uygulanır.
import { call, toast } from '../components/ui.js';
import { defaultProfile } from '../../shared/profile.js';

const api = window.vgn;
const listeners = new Set();
const timers = {};
let lastFramesSig = null;
const framesSig = (frames = []) => frames.map((f) => `${f.dataUrl.length}:${f.delay}:${f.dataUrl.slice(-24)}`).join('|');

export const store = {
  profile: defaultProfile(),
  profileId: null,
  profiles: [],
  dirty: false,
  device: null,     // getInfo() sonucu
  scan: null,       // gerçek klavye taraması
  real: null,       // gerçek klavyeden son okunan durum {battery, mode, time} (yalnızca okuma)
  appSettings: { displayWidth: 160, displayHeight: 96, pixelFormat: 'rgb565be', theme: 'light', animations: true, autoBattery: false },
  applying: 0,
  rev: 0,           // her değişiklikte artar (kaydetme sırasında yapılan düzenlemeleri korumak için)
  switchSeq: 0,     // çalışma profili her değiştiğinde artar (yarım kalan işler yanlış profile yazmasın)

  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit(what = 'all') { for (const fn of listeners) fn(what); },

  /** profile[section] üzerinde değişiklik yapar ve cihaza uygulamayı zamanlar. */
  update(section, mutate, { applyDelay = 220 } = {}) {
    mutate(this.profile[section], this.profile);
    this.rev++;
    this.dirty = true;
    this.emit(section);
    clearTimeout(timers[section]);
    timers[section] = setTimeout(() => this.apply(section), applyDelay);
  },

  async apply(section) {
    this.applying++; this.emit('applying');
    let data = this.profile[section];
    if (section === 'display') {
      // Büyük GIF karelerini yalnızca değiştiklerinde gönder
      const sig = framesSig(data.frames);
      if (sig === lastFramesSig) { const { frames, ...rest } = data; data = rest; } else lastFramesSig = sig;
    }
    try { await call(api.device.apply(section, data)); }
    catch { /* bildirim call() içinde */ }
    finally { this.applying--; this.emit('applying'); }
  },

  async applyAll() {
    this.applying++; this.emit('applying');
    lastFramesSig = framesSig(this.profile.display.frames);
    try { await call(api.device.applyProfile(this.profile)); }
    finally { this.applying--; this.emit('applying'); }
  },

  async refreshProfiles() {
    this.profiles = await call(api.profiles.list());
    this.emit('profiles');
  },

  async loadProfile(id) {
    const { profile, warnings } = await call(api.profiles.load(id));
    this.profile = profile;
    this.profileId = id;
    this.switchSeq++;
    this.dirty = false;
    await call(api.profiles.setActive(id));
    if (warnings.length) toast(`Profil düzeltmelerle yüklendi (${warnings.length} uyarı)`, 'warn');
    this.emit('switched');
    await this.applyAll();
  },

  /**
   * Çalışma profilini diske kaydeder. Kaydetme sürerken yapılan düzenlemeler korunur.
   * @param {{overwrite?:boolean}} opts overwrite=false iken başka bir profilin dosyasının üzerine yazılmaz
   */
  async saveProfile({ overwrite = true } = {}) {
    const revAtStart = this.rev;
    const res = await call(api.profiles.save(this.profile, { previousId: this.profileId, overwrite }));
    this.profileId = res.id;
    if (this.rev === revAtStart) {
      if (res.warnings?.length) this.profile = res.profile;
      this.dirty = false;
    }
    await call(api.profiles.setActive(res.id));
    await this.refreshProfiles();
    this.emit('saved');
    toast(`"${res.profile.name}" kaydedildi`);
    return res;
  },

  /** Yeni profili (ör. içe aktarılan) kaydeder; başarılı olursa çalışma kopyası yapar. */
  async adoptProfile(profile, { overwrite = false } = {}) {
    const res = await call(api.profiles.save(profile, { previousId: null, overwrite }));
    this.profile = res.profile;
    this.profileId = res.id;
    this.switchSeq++;
    this.dirty = false;
    this.rev++;
    await call(api.profiles.setActive(res.id));
    await this.refreshProfiles();
    this.emit('switched');
    toast(`"${res.profile.name}" kaydedildi`);
    await this.applyAll();
    return res;
  },

  async refreshDevice() {
    this.device = await call(api.device.info(), { quiet: true }).catch(() => null);
    this.emit('device');
  },
};

/** Gerçek klavyeden okunan durumu kaydeder (pil/mod). */
export function setReal(patch) {
  store.real = { ...(store.real || {}), ...patch };
  store.emit('real');
}

/** Gerçek klavyenin pilini okur (tek 1A sorgusu). Yanıt yoksa null. */
export async function readRealBattery({ quiet = true } = {}) {
  const b = await call(api.device.readBattery(), { quiet });
  if (b) setReal({ battery: { level: b.level, flag: b.flag }, mode: b.mode, time: b.time, noReply: false });
  else setReal({ battery: null, time: Date.now(), noReply: true });
  return b;
}

/** Yalnızca USB listesine bakar (klavyeye bir şey gönderilmez); değiştiyse 'scan' yayar. */
export async function rescan() {
  let s = null;
  try { s = await call(api.device.scan(), { quiet: true }); } catch { s = null; }
  const sig = (x) => (x ? `${x.found}|${(x.modes || []).join(',')}|${(x.interfaces || []).map((i) => i.path).join(',')}` : 'none');
  const changed = sig(s) !== sig(store.scan);
  store.scan = s;
  if (changed) { if (!s?.found) store.real = null; store.emit('scan'); }
  return changed;
}

export async function initStore() {
  const s = await call(api.app.getSettings(), { quiet: true }).catch(() => null);
  if (s) store.appSettings = s;
  await store.refreshProfiles();
  const active = await call(api.profiles.getActive(), { quiet: true }).catch(() => null);
  const id = store.profiles.some((p) => p.id === active) ? active : store.profiles[0]?.id;
  if (id) {
    const { profile } = await call(api.profiles.load(id));
    store.profile = profile;
    store.profileId = id;
  }
  await store.refreshDevice();
  try { store.scan = await call(api.device.scan(), { quiet: true }); } catch { store.scan = null; }
  api.device.onBattery(() => store.refreshDevice());
  await store.applyAll().catch(() => {});
}
