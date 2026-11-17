// HID Report Descriptor çözümleyici (salt okuma, saf fonksiyon).
// Çıktı: koleksiyonlar ve rapor (input/output/feature) boyutları.

const USAGE_PAGES = {
  0x01: 'Generic Desktop', 0x07: 'Keyboard/Keypad', 0x08: 'LED', 0x09: 'Button', 0x0c: 'Consumer',
};
export function usagePageName(p) {
  if (USAGE_PAGES[p]) return USAGE_PAGES[p];
  if (p >= 0xff00) return `Vendor (0x${p.toString(16).toUpperCase()})`;
  return `0x${p.toString(16).toUpperCase().padStart(4, '0')}`;
}

/**
 * @param {Uint8Array|number[]} bytes
 * @returns {{collections: Array, reports: Array<{id:number,type:string,bits:number,bytes:number,usagePage:number}>}}
 */
export function parseReportDescriptor(bytes) {
  const b = Uint8Array.from(bytes);
  const g = { usagePage: 0, reportSize: 0, reportCount: 0, reportId: 0 };
  const stack = [];
  let usages = [];
  const collections = [];
  const reportMap = new Map();
  let i = 0;
  while (i < b.length) {
    const prefix = b[i++];
    if (prefix === 0xfe) { // long item
      const size = b[i]; i += 2 + size; continue;
    }
    const sizeCode = prefix & 3;
    const size = sizeCode === 3 ? 4 : sizeCode;
    const type = (prefix >> 2) & 3; // 0 main, 1 global, 2 local
    const tag = (prefix >> 4) & 0xf;
    let data = 0;
    for (let k = 0; k < size; k++) data |= (b[i + k] ?? 0) << (8 * k);
    data >>>= 0;
    i += size;

    if (type === 1) { // global
      if (tag === 0x0) g.usagePage = data;
      else if (tag === 0x7) g.reportSize = data;
      else if (tag === 0x9) g.reportCount = data;
      else if (tag === 0x8) g.reportId = data;
      else if (tag === 0xa) stack.push({ ...g });
      else if (tag === 0xb && stack.length) Object.assign(g, stack.pop());
    } else if (type === 2) { // local
      if (tag === 0x0) usages.push(size === 4 ? data : (g.usagePage << 16) | data);
    } else if (type === 0) { // main
      if (tag === 0xa) { // collection
        const u = usages[0] ?? 0;
        collections.push({ usagePage: size === 4 ? u >>> 16 : g.usagePage, usage: u & 0xffff, type: data, reportId: g.reportId });
      } else if (tag === 0x8 || tag === 0x9 || tag === 0xb) {
        const kind = tag === 0x8 ? 'input' : tag === 0x9 ? 'output' : 'feature';
        const key = `${kind}:${g.reportId}`;
        const r = reportMap.get(key) || { id: g.reportId, type: kind, bits: 0, usagePage: g.usagePage };
        r.bits += g.reportSize * g.reportCount;
        reportMap.set(key, r);
      }
      usages = [];
    }
  }
  const reports = [...reportMap.values()].map((r) => ({ ...r, bytes: Math.ceil(r.bits / 8) }));
  return { collections, reports };
}

export function describeDescriptor(parsed) {
  const lines = [];
  for (const c of parsed.collections.filter((x) => x.type === 1)) {
    lines.push(`Uygulama koleksiyonu: ${usagePageName(c.usagePage)} / usage 0x${c.usage.toString(16)}`);
  }
  for (const r of parsed.reports) {
    lines.push(`  ${r.type.padEnd(7)} rapor #${r.id}: ${r.bytes} bayt (${usagePageName(r.usagePage)})`);
  }
  return lines.join('\n');
}
