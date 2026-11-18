// GERÇEK cihaz sürücüsü — SALT OKUNUR.
// İzin verilenler: cihaz listeleme, HID report descriptor okuma ve (kullanıcı onayıyla,
// 2026-11-18/19) x68Reader.js üzerinden 05/1A/08 okumaları ve x68Writer.js üzerinden yalnızca
// ayar bloğu yazma (kablolu, doğrulamalı). Aşağıdaki apply* yöntemleri kilitli kalır.
// YASAK: ayar yazma, sendFeatureReport(), getFeatureReport(), firmware/flash. Hepsi kilitli.
import { createRequire } from 'node:module';
import { Device, WriteBlockedError, CAPABILITIES } from './deviceApi.js';
import { readWindowsHidCaps, describeCaps } from './winHidCaps.js';
import { readX68Params, readX68Battery } from './x68Reader.js';
import { writeX68Settings } from './x68Writer.js';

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
 * Bir arabirimin HID yeteneklerini (tanımlayıcı bilgisi) okur. Cihaza hiçbir veri gönderilmez.
 * Not: node-hid 3.x ham tanımlayıcıyı vermez; Windows'ta sıfır erişimli tutamaçla
 * Windows'un önceden çözdüğü tanımlayıcı sorgulanır (bkz. winHidCaps.js).
 */
export async function readDescriptor(path) {
  const HID = loadHid();
  if (!HID) throw new Error('node-hid yüklenemedi');
  const known = HID.devices().find((d) => d.path === path);
  if (!known || known.vendorId !== X68_VID) throw new Error('Yalnızca X68 arabirimleri okunabilir');
  const caps = await readWindowsHidCaps(path);
  return { bytes: [], caps, text: describeCaps(caps) };
}

/** Kablolu X68'in 64 baytlık ayar bloğunu okur (yalnızca 05 okuma paketleri; bkz. x68Reader.js). */
export async function readParams(opts) {
  const HID = loadHid();
  if (!HID) throw new Error('node-hid yüklenemedi');
  return readX68Params(HID, opts);
}

/** Yalnızca pil yüzdesini okur (tek 1A sorgusu). */
export async function readBattery(opts) {
  const HID = loadHid();
  if (!HID) throw new Error('node-hid yüklenemedi');
  return readX68Battery(HID, opts);
}

/** Ayar bloğunu yazar (yalnızca kablolu; x68Writer.js izin listesi ve doğrulama ile). */
export async function writeSettings(what, opts) {
  const HID = loadHid();
  if (!HID) throw new Error('node-hid yüklenemedi');
  return writeX68Settings(HID, what, opts);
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
