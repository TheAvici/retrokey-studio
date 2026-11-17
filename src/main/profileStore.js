// Profilleri kullanıcı klasöründe JSON dosyası olarak saklar.
import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizeProfile, serializeProfile, parseProfile, defaultProfile } from '../shared/profile.js';

export function slugify(name) {
  const map = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', İ: 'i', Ö: 'o', Ş: 's', Ü: 'u' };
  const s = String(name).replace(/[çğıöşüÇĞİÖŞÜ]/g, (c) => map[c]).toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || 'profil';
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

  /** Profili adına göre kaydeder; aynı addaki profilin üzerine yazar. */
  async save(input) {
    const { profile, warnings } = normalizeProfile(input);
    const id = slugify(profile.name);
    await fs.writeFile(this.#file(id), serializeProfile(profile), 'utf8');
    return { id, profile, warnings };
  }

  async remove(id) {
    await fs.rm(this.#file(id), { force: true });
  }

  async rename(id, newName) {
    const { profile } = await this.load(id);
    profile.name = String(newName).trim().slice(0, 40) || profile.name;
    const res = await this.save(profile);
    if (res.id !== id) await this.remove(id);
    return res;
  }

  async getMeta() {
    try { return JSON.parse(await fs.readFile(this.metaFile, 'utf8')); } catch { return {}; }
  }
  async setMeta(patch) {
    const meta = { ...(await this.getMeta()), ...patch };
    await fs.writeFile(this.metaFile, JSON.stringify(meta, null, 2), 'utf8');
    return meta;
  }

  #file(id) {
    if (!/^[a-z0-9-]{1,40}$/.test(id)) throw new Error('Geçersiz profil kimliği');
    return path.join(this.dir, `${id}.json`);
  }
}
