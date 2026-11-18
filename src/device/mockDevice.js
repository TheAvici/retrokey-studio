// SAHTE cihaz: gerçek klavyeye hiç dokunmadan tüm özellikleri bellekte çalıştırır.
// Gönderilecek komutları "komut günlüğü"ne yazar ki arayüz ne olacağını gösterebilsin.
import { Device, CAPABILITIES } from './deviceApi.js';
import { defaultProfile, normalizeProfile } from '../shared/profile.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class MockDevice extends Device {
  constructor({ latencyMs = 60, connection = 'usb', battery = 76 } = {}) {
    super();
    this.latencyMs = latencyMs;
    this.state = defaultProfile('Klavye belleği');
    this.connection = connection;
    this.battery = { level: battery, charging: connection === 'usb' };
    this.clock = null;
    this.log = [];
    this.timer = setInterval(() => this.#tickBattery(), 30_000);
    this.timer.unref?.();
  }

  #tickBattery() {
    const b = this.battery;
    b.charging = this.connection === 'usb';
    b.level = Math.max(1, Math.min(100, b.level + (b.charging ? 1 : -1)));
    this.emit('battery', { ...b });
  }

  #record(text, bytes = 0) {
    const entry = { time: Date.now(), dir: 'out', text, bytes };
    this.log.push(entry);
    if (this.log.length > 500) this.log.shift();
    this.emit('log', entry);
  }

  async #io(text, bytes) {
    if (this.latencyMs) await sleep(this.latencyMs);
    this.#record(text, bytes);
    this.emit('change', this.state);
  }

  async getInfo() {
    return {
      id: 'mock', name: 'VGN X68 (Sahte cihaz)', kind: 'mock', vid: 0x320f, pid: 0x5055,
      firmware: 'MOCK-1.0', connection: this.connection, battery: { ...this.battery },
      writable: true, capabilities: CAPABILITIES,
    };
  }

  async getState() { return structuredClone(this.state); }

  async applyLighting(lighting) {
    const { profile } = normalizeProfile({ ...this.state, lighting });
    this.state.lighting = profile.lighting;
    await this.#io(`Işık: ${lighting.effect}, parlaklık ${profile.lighting.brightness}%, hız ${profile.lighting.speed}`, 64);
    if (lighting.effect === 'custom') await this.#io('Tuş tuş renk tablosu (68 × RGB)', 68 * 3);
  }

  async applyKeymap(keymap) {
    const { profile } = normalizeProfile({ ...this.state, keymap });
    this.state.keymap = profile.keymap;
    await this.#io('Tuş haritası: Temel + Fn katmanı', 68 * 4 * 2);
  }

  async applyMacros(macros) {
    const { profile } = normalizeProfile({ ...this.state, macros });
    this.state.macros = profile.macros;
    const steps = profile.macros.reduce((s, m) => s + m.steps.length, 0);
    await this.#io(`Makrolar: ${profile.macros.length} makro, ${steps} adım`, steps * 4);
  }

  async applyDisplay(display) {
    // Kareler gönderilmediyse (yalnızca ayar değişti) mevcut kareler korunur
    if (display && display.frames === undefined) display = { ...display, frames: this.state.display.frames };
    const { profile } = normalizeProfile({ ...this.state, display });
    this.state.display = profile.display;
    const frames = profile.display.frames.length;
    await this.#io(`Ekran modu: ${profile.display.mode}${frames ? `, ${frames} kare görüntü` : ''}`, frames * (this.displaySize?.w ?? 160) * (this.displaySize?.h ?? 80) * 2);
  }

  async applySettings(settings) {
    const { profile } = normalizeProfile({ ...this.state, settings });
    this.state.settings = profile.settings;
    const s = profile.settings;
    await this.#io(`Ayarlar: ${s.pollingRate} Hz, uyku ${s.sleepMinutes} dk, debounce ${s.debounceMs} ms`, 16);
  }

  async syncTime(date = new Date()) {
    this.clock = new Date(date).toISOString();
    await this.#io(`Saat eşitlendi: ${new Date(date).toLocaleString('tr-TR')}`, 8);
  }

  async factoryReset() {
    this.state = defaultProfile('Klavye belleği');
    await this.#io('Fabrika ayarlarına dönüldü', 8);
  }

  /** Test/demo: bağlantı modunu değiştir. */
  setConnection(mode) {
    this.connection = mode;
    this.#tickBattery();
  }

  async dispose() { clearInterval(this.timer); this.removeAllListeners(); }
}
