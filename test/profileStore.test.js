import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ProfileStore, slugify } from '../src/main/profileStore.js';
import { defaultProfile } from '../src/shared/profile.js';

async function tmpStore() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rk-prof-'));
  const s = new ProfileStore(dir);
  await s.init();
  return { s, dir };
}

test('slugify: Türkçe karakterler ve Windows ayrılmış adları', () => {
  assert.equal(slugify('Gece Çalışması'), 'gece-calismasi');
  assert.equal(slugify('CON'), 'con-profil');
  assert.equal(slugify('***'), 'profil');
});

test('profil deposu: kaydet, çakışma koruması, yeniden adlandır', async () => {
  const { s, dir } = await tmpStore();
  try {
    assert.equal((await s.list()).length, 1); // varsayılan
    const a = await s.save(defaultProfile('Oyun'));
    assert.equal(a.id, 'oyun');
    await assert.rejects(() => s.save(defaultProfile('OYUN'), { overwrite: false }), /zaten var/);
    // aynı profilin kendi üzerine kaydı serbest
    await s.save(defaultProfile('Oyun'), { previousId: 'oyun', overwrite: false });
    await s.save(defaultProfile('Yazı'));
    await assert.rejects(() => s.rename('oyun', 'yazi'), /zaten var/);
    const r = await s.rename('oyun', 'Oyun 2');
    assert.equal(r.id, 'oyun-2');
    const ids = (await s.list()).map((x) => x.id).sort();
    assert.deepEqual(ids, ['oyun-2', 'varsayilan', 'yazi']);
    const files = await fs.readdir(dir);
    assert.ok(!files.some((f) => f.endsWith('.tmp')));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
