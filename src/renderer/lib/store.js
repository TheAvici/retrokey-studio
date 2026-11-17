// Uygulama durumu: çalışılan profil, cihaz bilgisi, profil listesi.
// Değişiklikler cihaza (şimdilik sahte cihaz) kısa gecikmeyle otomatik uygulanır.
import { call, toast } from '../components/ui.js';
import { defaultProfile } from '../../shared/profile.js';

const api = window.vgn;
const listeners = new Set();
const timers = {};

export const store = {
  profile: defaultProfile(),
  profileId: null,
  profiles: [],
  dirty: false,
  device: null,     // getInfo() sonucu
  scan: null,       // gerçek klavye taraması
  appSettings: { displayWidth: 160, displayHeight: 80, pixelFormat: 'rgb565le', theme: 'light', animations: true },
  applying: 0,

  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit(what = 'all') { for (const fn of listeners) fn(what); },

  /** profile[section] üzerinde değişiklik yapar ve cihaza uygulamayı zamanlar. */
  update(section, mutate, { applyDelay = 220 } = {}) {
    mutate(this.profile[section], this.profile);
    this.dirty = true;
    this.emit(section);
    clearTimeout(timers[section]);
    timers[section] = setTimeout(() => this.apply(section), applyDelay);
  },

  async apply(section) {
    this.applying++; this.emit('applying');
    try { await call(api.device.apply(section, this.profile[section])); }
    catch { /* bildirim call() içinde */ }
    finally { this.applying--; this.emit('applying'); }
  },

  async applyAll() {
    this.applying++; this.emit('applying');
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
    this.dirty = false;
    await call(api.profiles.setActive(id));
    if (warnings.length) toast(`Profil düzeltmelerle yüklendi (${warnings.length} uyarı)`, 'warn');
    this.emit('all');
    await this.applyAll();
  },

  async saveProfile() {
    const res = await call(api.profiles.save(this.profile));
    this.profileId = res.id;
    this.profile = res.profile;
    this.dirty = false;
    await call(api.profiles.setActive(res.id));
    await this.refreshProfiles();
    this.emit('all');
    toast(`"${res.profile.name}" kaydedildi`);
    return res;
  },

  /** Yeni profili (ör. içe aktarılan) çalışma kopyası yapar ve kaydeder. */
  async adoptProfile(profile) {
    this.profile = profile;
    await this.saveProfile();
    await this.applyAll();
  },

  async refreshDevice() {
    this.device = await call(api.device.info(), { quiet: true }).catch(() => null);
    this.emit('device');
  },
};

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
