// Profiller sayfası: kayıtlı profilleri listeler, yükler, çoğaltır, adlandırır, siler,
// dosyaya dışa/içe aktarır ve çalışma profilinin özetini gösterir.
import { canWriteReal } from '../lib/store.js';
import { $, h, esc, icon, call, toast, modal, confirmBox, promptBox } from '../components/ui.js';
import { defaultProfile } from '../../shared/profile.js';
import { KEYS, LAYOUT_WIDTH, LAYOUT_HEIGHT } from '../../shared/layout.js';
import { EFFECT_BY_ID, computeFrame } from '../../shared/effects.js';
import { DISPLAY_MODES } from '../../shared/display.js';
import { nameTaken, uniqueName, countRemapped, formatDate } from '../lib/pageHelpers.js';

const SLEEP_NAME = (m) => (m ? `${m} dk` : 'Kapalı');

export default {
  id: 'profiles', stage: 'compact', title: 'Profiller', short: 'Profil', icon: 'profile', subtitle: 'Kaydet, yükle, dışa ve içe aktar',

  async mount(root, ctx) {
    const { store, api } = ctx;
    let alive = true;
    let busy = false;

    root.appendChild(h(`
      <div class="page-grid pg-profiles">
        <div class="card span-7">
          <h2>Kayıtlı profiller <span class="right" data-ref="count"></span></h2>
          <div class="row toolbar">
            <button class="btn primary" data-act="new">${icon('plus')}<span>Yeni profil</span></button>
            <button class="btn" data-act="import">${icon('upload')}<span>İçe aktar</span></button>
            <button class="btn" data-act="export" title="Çalışma profilini (kaydedilmemiş değişikliklerle) dosyaya yazar">${icon('download')}<span>Dışa aktar</span></button>
          </div>
          <div class="list prof-list" data-ref="list" role="list"></div>
          <p class="hint" data-ref="where">Profiller bu bilgisayarda saklanır.</p>
        </div>

        <div class="card span-5 prof-summary">
          <h2>Çalışma profili <span class="right" data-ref="state"></span></h2>
          <div class="prof-name" data-ref="name"></div>
          <div class="mini-kb" data-ref="kb" aria-hidden="true"></div>
          <dl class="facts" data-ref="facts"></dl>
          <div class="row">
            <button class="btn" data-act="apply">${icon('refresh')}<span>Klavyeye yeniden uygula</span></button>
            <button class="btn" data-act="save">${icon('save')}<span>Kaydet</span></button>
          </div>
          <p class="hint">Şimdilik sahte cihaza uygulanır; klavyeye yazma kilitli.</p>
        </div>
      </div>`));

    const grid = $('.pg-profiles', root);
    const ref = (n) => $(`[data-ref="${n}"]`, grid);

    // ---- Mini klavye (renk şeridi) ----
    const kb = ref('kb');
    kb.style.aspectRatio = `${LAYOUT_WIDTH} / ${LAYOUT_HEIGHT}`;
    const cells = KEYS.map((k) => {
      const c = document.createElement('i');
      c.style.left = `${(k.x / LAYOUT_WIDTH) * 100}%`;
      c.style.top = `${(k.y / LAYOUT_HEIGHT) * 100}%`;
      c.style.width = `${(k.w / LAYOUT_WIDTH) * 100}%`;
      c.style.height = `${100 / LAYOUT_HEIGHT}%`;
      kb.appendChild(c);
      return c;
    });
    const paintKb = (t) => {
      const colors = computeFrame(store.profile.lighting, KEYS, t);
      for (let i = 0; i < cells.length; i++) cells[i].style.background = colors[i];
    };
    let raf = 0, last = 0;
    const t0 = performance.now();
    const loop = (now) => {
      if (!alive) return;
      if (now - last > 66) { last = now; paintKb(store.appSettings.animations ? (now - t0) / 1000 : 0); }
      raf = requestAnimationFrame(loop);
    };
    paintKb(0);
    raf = requestAnimationFrame(loop);

    // ---- Çizim ----
    function renderList() {
      const list = ref('list');
      ref('count').textContent = `${store.profiles.length} profil`;
      if (!store.profiles.length) {
        list.innerHTML = '<div class="list-empty">Kayıtlı profil yok. "Kaydet" ile çalışma profilini kaydedin.</div>';
        return;
      }
      const onlyOne = store.profiles.length <= 1;
      list.innerHTML = store.profiles.map((p) => {
        const active = p.id === store.profileId;
        return `
        <div class="list-item prof-item ${active ? 'active' : ''}" role="listitem" data-id="${esc(p.id)}">
          <span class="led ${active ? 'on' : ''}"></span>
          <div class="info">
            <div class="nm">${esc(p.name)}${active ? ' <span class="badge orange">etkin</span>' : ''}${active && store.dirty ? ' <span class="badge">değişti</span>' : ''}</div>
            <div class="muted meta mono">${esc(p.id)}.json · ${formatDate(p.updated)}</div>
          </div>
          <div class="acts">
            <button class="btn sm" data-act="load" ${active && !store.dirty ? 'disabled' : ''} title="${active ? 'Kayıtlı haline geri yükle' : 'Bu profile geç'}">${active ? 'Geri yükle' : 'Yükle'}</button>
            <button class="btn sm icon ghost" data-act="dup" title="Çoğalt" aria-label="Çoğalt">${icon('copy')}</button>
            <button class="btn sm icon ghost" data-act="rename" title="Yeniden adlandır" aria-label="Yeniden adlandır">${icon('edit')}</button>
            <button class="btn sm icon ghost danger-ghost" data-act="del" ${onlyOne ? 'disabled' : ''} title="${onlyOne ? 'Son profil silinemez' : 'Sil'}" aria-label="Sil">${icon('trash')}</button>
          </div>
        </div>`;
      }).join('');
    }

    function renderSummary() {
      const p = store.profile;
      const saved = store.profiles.some((x) => x.id === store.profileId);
      ref('name').textContent = p.name;
      ref('state').innerHTML = !saved ? '<span class="badge red">kaydedilmedi</span>'
        : store.dirty ? '<span class="badge orange">değişiklik var</span>' : '<span class="badge green">kayıtlı</span>';
      const eff = EFFECT_BY_ID[p.lighting.effect];
      const mode = DISPLAY_MODES.find((m) => m.id === p.display.mode);
      const remapped = countRemapped(p);
      const s = p.settings;
      const facts = [
        ['Işık efekti', `${eff?.name || p.lighting.effect} · %${p.lighting.brightness}`],
        ['Yan ışık', p.lighting.sideLight?.enabled ? 'Açık' : 'Kapalı'],
        ['Makrolar', `${p.macros.length}`],
        ['Atanmış tuş', remapped ? `${remapped} değişiklik` : 'Varsayılan'],
        ['Ekran modu', mode?.name || p.display.mode],
        ['Yoklama hızı', `${s.pollingRate} Hz`],
        ['Uyku', SLEEP_NAME(s.sleepMinutes)],
        ['Debounce', `${s.debounceMs} ms`],
      ];
      ref('facts').innerHTML = facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
      renderApplying();
    }

    function renderApplying() {
      const b = $('[data-act="apply"]', grid);
      b.disabled = store.applying > 0 || busy;
      $('span', b).textContent = store.applying > 0 ? 'Uygulanıyor…' : 'Klavyeye yeniden uygula';
    }

    const unsub = store.subscribe((what) => {
      if (!alive) return;
      if (what === 'applying') { renderApplying(); return; }
      if (what === 'device') return;
      renderList();
      renderSummary();
    });

    renderList();
    renderSummary();
    call(api.app.info(), { quiet: true }).then((info) => {
      if (!alive || !info?.userData || info.userData === '-') return;
      ref('where').innerHTML = `Profil klasörü: <span class="mono path">${esc(info.userData)}\\profiles</span>`;
    }).catch(() => {});

    // ---- Eylemler ----
    const guardDirty = async (what) => {
      if (!store.dirty) return true;
      return confirmBox('Kaydedilmemiş değişiklikler', `Çalışma profilindeki değişiklikler kaydedilmedi. ${what}`, 'Devam et');
    };

    async function askName(title, label, initial, exceptId = null) {
      let value = initial;
      for (;;) {
        const name = await promptBox(title, label, value);
        if (!name) return null;
        if (!nameTaken(name, store.profiles, exceptId)) return name;
        toast(`"${name}" adında (veya aynı dosya adına düşen) bir profil zaten var`, 'warn');
        value = uniqueName(name, store.profiles);
      }
    }

    const actions = {
      async new() {
        const name = await askName('Yeni profil', 'Profil adı', uniqueName('Yeni profil', store.profiles));
        if (!name) return;
        if (!(await guardDirty('Yeni profile geçilsin mi?'))) return;
        await store.adoptProfile(defaultProfile(name));
      },

      async load(id) {
        const p = store.profiles.find((x) => x.id === id);
        if (!(await guardDirty(`"${p?.name || id}" yüklensin mi?`))) return;
        await store.loadProfile(id);
        toast(`"${store.profile.name}" yüklendi`);
      },

      async dup(id) {
        const { profile } = await call(api.profiles.load(id));
        profile.name = uniqueName(`${profile.name} kopya`, store.profiles);
        const res = await call(api.profiles.save(profile, { overwrite: false }));
        await store.refreshProfiles();
        toast(`"${res.profile.name}" oluşturuldu`);
      },

      async rename(id) {
        const p = store.profiles.find((x) => x.id === id);
        if (!p) return;
        const name = await askName('Yeniden adlandır', 'Yeni ad', p.name, id);
        if (!name || name === p.name) return;
        const res = await call(api.profiles.rename(id, name));
        if (id === store.profileId) {
          store.profileId = res.id;
          store.profile.name = res.profile.name;
          await call(api.profiles.setActive(res.id), { quiet: true }).catch(() => {});
        }
        await store.refreshProfiles();
        toast(`Profil "${res.profile.name}" olarak adlandırıldı`);
      },

      async del(id) {
        if (store.profiles.length <= 1) { toast('Son profil silinemez', 'warn'); return; }
        const p = store.profiles.find((x) => x.id === id);
        const active = id === store.profileId;
        const ok = await confirmBox('Profili sil', `"${p?.name || id}" kalıcı olarak silinsin mi? Bu işlem geri alınamaz.${active ? ' Bu etkin profil; silinince başka bir profile geçilir ve kaydedilmemiş değişiklikler kaybolur.' : ''}`, 'Sil', 'danger');
        if (!ok) return;
        await call(api.profiles.remove(id));
        await store.refreshProfiles();
        if (active) {
          const next = store.profiles[0];
          if (next) await store.loadProfile(next.id);
        }
        toast(`"${p?.name || id}" silindi`, 'info');
      },

      async export() {
        const path = await call(api.profiles.exportFile(store.profile));
        if (path) toast(`Dışa aktarıldı: ${path}`, 'ok', 6000);
      },

      async import() {
        const res = await call(api.profiles.importFile());
        if (!res) return;
        const { profile, warnings = [] } = res;
        let overwrite = false;
        if (nameTaken(profile.name, store.profiles)) {
          const choice = await modal({
            title: 'Bu adda profil var',
            body: `<p style="margin:0;line-height:1.5">"${esc(profile.name)}" adında bir profil zaten kayıtlı. İçe aktarılan profil bunun üzerine mi yazılsın, yoksa yeni bir adla mı kaydedilsin?</p>`,
            buttons: [{ label: 'Vazgeç', value: null }, { label: 'Üzerine yaz', kind: 'danger', value: 'overwrite' }, { label: 'Yeni adla kaydet', kind: 'primary', value: 'rename' }],
          });
          if (!choice) return;
          overwrite = choice === 'overwrite';
          if (choice === 'rename') {
            const name = await askName('İçe aktarılan profil', 'Yeni ad', uniqueName(profile.name, store.profiles));
            if (!name) return;
            profile.name = name;
          }
        }
        if (!(await guardDirty('İçe aktarılan profile geçilsin mi?'))) return;
        await store.adoptProfile(profile, { overwrite });
        if (warnings.length) {
          await modal({
            title: `İçe aktarma uyarıları (${warnings.length})`,
            body: `<p style="margin:0 0 10px;line-height:1.5">Profil yüklendi; bazı alanlar geçersiz olduğu için düzeltildi:</p>
              <ul class="pg-profiles-warn">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`,
          });
        }
      },

      async save() { await store.saveProfile(); },

      async apply() {
        await store.applyAll({ real: true });
        toast(canWriteReal() ? 'Profil klavyeye yeniden uygulandı' : 'Profil cihaza yeniden uygulandı (sahte cihaz)');
      },
    };

    grid.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn || btn.disabled || busy) return;
      const act = btn.dataset.act;
      const id = btn.closest('[data-id]')?.dataset.id;
      busy = true; renderApplying();
      try { await actions[act]?.(id); }
      catch (err) { console.error(err); /* bildirim call() içinde gösterildi */ }
      finally { busy = false; if (alive) renderApplying(); }
    });
    // Satıra çift tıklayınca yükle
    grid.addEventListener('dblclick', (e) => {
      const row = e.target.closest('.prof-item');
      if (!row || e.target.closest('button') || row.dataset.id === store.profileId) return;
      $('[data-act="load"]', row)?.click();
    });

    return () => { alive = false; cancelAnimationFrame(raf); unsub(); };
  },
};
