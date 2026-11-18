// Profilleri kullanıcı klasöründe JSON dosyası olarak saklar.
import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizeProfile, serializeProfile, parseProfile, defaultProfile } from '../shared/profile.js';

export function slugify(name) {
  const map = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', İ: 'i', Ö: 'o', Ş: 's', Ü: 'u' };
  const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/;
  const s = String(name).replace(/[çğıöşüÇĞİÖŞÜ]/g, (c) => map[c]).toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  if (!s) return 'profil';
  return RESERVED.test(s) ? `${s}-profil` : s;
}

async function writeAtomic(file, text) {
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, text, 'utf8');
  await fs.rename(tmp, file);
}

export class ProfileStore {
  constructor(dir) {
    this.dir = dir;
    this.metaFile = path.join(dir, '_meta.json');
  }

  async init() {
    await fs.mkdir(this.dir, { recursive: true });
    const list = await this.list();
    if (!list.length) await this.save(defaultProfile('Varsayılan'));
  }

  async list() {
    const files = (await fs.readdir(this.dir).catch(() => [])).filter((f) => f.endsWith('.json') && !f.startsWith('_'));
    const out = [];
    for (const f of files) {
      try {
        const full = path.join(this.dir, f);
        const [txt, st] = await Promise.all([fs.readFile(full, 'utf8'), fs.stat(full)]);
        const { profile } = parseProfile(txt);
        out.push({ id: f.slice(0, -5), name: profile.name, updated: st.mtimeMs });
      } catch { /* bozuk dosyayı atla */ }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  }

  async load(id) {
    const txt = await fs.readFile(this.#file(id), 'utf8');
    return parseProfile(txt);
  }

  /**
   * Profili adına göre kaydeder.
   * @param {{previousId?:string|null, overwrite?:boolean}} opts
   *   overwrite=false: başka bir profilin dosyasına düşüyorsa hata verir.
   *   previousId: profilin önceki kimliği; ad değiştiyse eski dosya silinir.
   */
  async save(input, { previousId = null, overwrite = true } = {}) {
    const { profile, warnings } = normalizeProfile(input);
    const id = slugify(profile.name);
    const exists = await fs.access(this.#file(id)).then(() => true, () => false);
    if (exists && !overwrite && id !== previousId) throw new Error(`"${profile.name}" adında (veya aynı dosya adına düşen) bir profil zaten var`);
    await writeAtomic(this.#file(id), serializeProfile(profile));
    if (previousId && previousId !== id && /^[a-z0-9-]{1,40}$/.test(previousId)) await this.remove(previousId);
    return { id, profile, warnings };
  }

  async remove(id) {
    await fs.rm(this.#file(id), { force: true });
  }

  async rename(id, newName) {
    const { profile } = await this.load(id);
    profile.name = String(newName).trim().slice(0, 40) || profile.name;
    return this.save(profile, { previousId: id, overwrite: false });
  }

  async getMeta() {
    try { return JSON.parse(await fs.readFile(this.metaFile, 'utf8')); } catch { return {}; }
  }
  async setMeta(patch) {
    const meta = { ...(await this.getMeta()), ...patch };
    await writeAtomic(this.metaFile, JSON.stringify(meta, null, 2));
    return meta;
  }

  #file(id) {
    if (!/^[a-z0-9-]{1,40}$/.test(id)) throw new Error('Geçersiz profil kimliği');
    return path.join(this.dir, `${id}.json`);
  }
}
