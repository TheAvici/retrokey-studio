// GERÇEK cihaz sürücüsü — SALT OKUNUR.
// İzin verilenler: cihaz listeleme, HID report descriptor okuma.
// YASAK: write(), sendFeatureReport(), getFeatureReport(), firmware/flash. Hepsi kilitli.
import { createRequire } from 'node:module';
import { Device, WriteBlockedError, CAPABILITIES } from './deviceApi.js';
import { parseReportDescriptor, describeDescriptor } from './hidDescriptor.js';

export const X68_VID = 0x320f;
export const X68_PIDS = { 0x5055: 'usb', 0x5088: '2.4g' };

let hidModule; // undefined = denenmedi, null = yüklenemedi
export function loadHid() {
  if (hidModule !== undefined) return hidModule;
  try {
    const require = createRequire(import.meta.url);
    hidModule = require('node-hid');
  } catch (e) {
    hidModule = null;
    loadHid.error = String(e?.message || e);
  }
  return hidModule;
}

/** Bağlı tüm HID arabirimlerini listeler (yalnızca okuma). */
export function listHidDevices() {
  const HID = loadHid();
  if (!HID) return { ok: false, error: loadHid.error || 'node-hid yüklenemedi', devices: [] };
  const devices = HID.devices().map((d) => ({
    path: d.path, vendorId: d.vendorId, productId: d.productId, product: d.product || '',
    manufacturer: d.manufacturer || '', interface: d.interface, usagePage: d.usagePage, usage: d.usage,
    release: d.release, serialNumber: d.serialNumber || '',
  }));
  return { ok: true, devices };
}

export function findX68Interfaces(devices) {
  return devices.filter((d) => d.vendorId === X68_VID && d.productId in X68_PIDS);
}

/**
 * Bir arabirimin report descriptor'ını okur. Cihaza hiçbir veri gönderilmez:
 * yalnızca tutamaç açılır, tanımlayıcı istenir, tutamaç kapanır.
 */
export function readDescriptor(path) {
  const HID = loadHid();
  if (!HID) throw new Error('node-hid yüklenemedi');
  const known = HID.devices().find((d) => d.path === path);
  if (!known || known.vendorId !== X68_VID) throw new Error('Yalnızca X68 arabirimleri okunabilir');
  let dev;
  try {
    dev = new HID.HID(path);
    const bytes = [...dev.getReportDescriptor()];
    const parsed = parseReportDescriptor(bytes);
    return { bytes, parsed, text: describeDescriptor(parsed) };
  } finally {
    try { dev?.close(); } catch { /* yoksay */ }
  }
}

export class RealDeviceReadOnly extends Device {
  constructor(interfaces) {
    super();
    this.interfaces = interfaces;
  }
  async getInfo() {
    const first = this.interfaces[0];
    return {
      id: `real-${first.productId.toString(16)}`, name: first.product || 'X68', kind: 'real',
      vid: first.vendorId, pid: first.productId, firmware: first.release != null ? `0x${first.release.toString(16)}` : '?',
      connection: X68_PIDS[first.productId] || '?', battery: null, writable: false,
      capabilities: CAPABILITIES, interfaces: this.interfaces,
    };
  }
  async getState() { return null; } // okuma protokolü henüz bilinmiyor
  async applyLighting() { throw new WriteBlockedError('applyLighting'); }
  async applyKeymap() { throw new WriteBlockedError('applyKeymap'); }
  async applyMacros() { throw new WriteBlockedError('applyMacros'); }
  async applyDisplay() { throw new WriteBlockedError('applyDisplay'); }
  async applySettings() { throw new WriteBlockedError('applySettings'); }
  async syncTime() { throw new WriteBlockedError('syncTime'); }
  async factoryReset() { throw new WriteBlockedError('factoryReset'); }
  async applyProfile() { throw new WriteBlockedError('applyProfile'); }
}
