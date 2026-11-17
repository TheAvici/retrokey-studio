// Cihaz katmanının ortak arayüzü. Arayüz yalnızca bu yöntemleri kullanır.
import { EventEmitter } from 'node:events';

export class WriteBlockedError extends Error {
  constructor(op) {
    super(`Güvenlik kilidi: "${op}" gerçek klavyeye yazma gerektirir ve kilitlidir. ` +
      'Protokol doğrulanıp kullanıcı onay verene kadar yalnızca sahte cihazda çalışır.');
    this.name = 'WriteBlockedError';
    this.code = 'WRITE_BLOCKED';
  }
}

/**
 * Tüm cihaz sürücülerinin uyması gereken arayüz.
 * Olaylar: 'change' (state), 'battery' ({level,charging}), 'log' ({time,dir,text})
 */
export class Device extends EventEmitter {
  /** @returns {Promise<object>} {id,name,kind,vid,pid,firmware,connection,battery,writable,capabilities} */
  async getInfo() { throw new Error('not implemented'); }
  /** @returns {Promise<object|null>} cihazdaki mevcut profil durumu (bilinmiyorsa null) */
  async getState() { throw new Error('not implemented'); }
  async applyLighting(_lighting) { throw new Error('not implemented'); }
  async applyKeymap(_keymap) { throw new Error('not implemented'); }
  async applyMacros(_macros) { throw new Error('not implemented'); }
  async applyDisplay(_display) { throw new Error('not implemented'); }
  async applySettings(_settings) { throw new Error('not implemented'); }
  async syncTime(_date) { throw new Error('not implemented'); }
  async factoryReset() { throw new Error('not implemented'); }

  /** Tüm profili sırayla uygular. */
  async applyProfile(p) {
    await this.applyLighting(p.lighting);
    await this.applyMacros(p.macros); // makrolar önce: tuş haritası makrolara başvurabilir
    await this.applyKeymap(p.keymap);
    await this.applyDisplay(p.display);
    await this.applySettings(p.settings);
  }

  async dispose() {}
}

export const CAPABILITIES = {
  lighting: true, perKeyRgb: true, sideLight: true, keymap: true, fnLayer: true,
  macros: true, display: true, gif: true, pollingRate: true, battery: true, connectionModes: ['usb', '2.4g', 'bt'],
};
