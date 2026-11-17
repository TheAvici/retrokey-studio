// Hangi cihaz sürücüsünün kullanılacağını seçer.
// Şu an yapılandırma her zaman SAHTE cihazda yapılır; gerçek klavye salt-okunur algılanır.
import { MockDevice } from './mockDevice.js';
import { RealDeviceReadOnly, listHidDevices, findX68Interfaces, X68_PIDS } from './realDevice.js';

export class DeviceManager {
  constructor({ mockOptions } = {}) {
    this.mock = new MockDevice(mockOptions);
    this.active = this.mock;
    this.detected = null; // RealDeviceReadOnly | null
  }

  /** Gerçek klavyeyi arar (yalnızca listeleme). */
  scan() {
    const res = listHidDevices();
    const x68 = res.ok ? findX68Interfaces(res.devices) : [];
    this.detected = x68.length ? new RealDeviceReadOnly(x68) : null;
    const modes = [...new Set(x68.map((d) => X68_PIDS[d.productId]))];
    return {
      hidAvailable: res.ok,
      error: res.ok ? null : res.error,
      found: x68.length > 0,
      modes,
      interfaces: x68,
      totalHidDevices: res.devices.length,
    };
  }

  get mode() { return this.active === this.mock ? 'mock' : 'real'; }

  async dispose() { await this.mock.dispose(); }
}
