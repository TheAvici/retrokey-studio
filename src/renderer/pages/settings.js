// Ayarlar sayfası: klavye ayarları (profilin parçası), uygulama ayarları ve hakkında.
import { $, h, esc, icon, call, toast, confirmBox, slider, segmented, toggle } from '../components/ui.js';
import { POLLING_RATES, SLEEP_OPTIONS } from '../../shared/profile.js';
import { THEMES, applyTheme } from '../lib/theme.js';
import { showWhatsNew } from '../components/whatsNew.js';

const DISPLAY_LIMITS = { min: 32, max: 480 };

export default {
  id: 'settings', stage: 'compact', title: 'Ayarlar', short: 'Ayar', icon: 'settings', subtitle: 'Yoklama hızı, uyku, debounce ve uygulama',

  async mount(root, ctx) {
    const { store, api } = ctx;
    let alive = true;
    const S = () => store.profile.settings;
    const A = store.appSettings;

    root.appendChild(h(`
      <div class="page-grid pg-settings">
        <div class="card span-7">
          <h2>Klavye ayarları <span class="right">profile kaydedilir</span></h2>

          <div class="set-row">
            <div class="set-head"><div class="set-title">Yoklama hızı</div>
              <div class="hint" title="Kablosuz modda klavye hızı kendiliğinden düşürebilir.">Saniyede kaç kez sorgulanacağı.</div></div>
            <div class="set-ctl" data-ref="polling"></div>
          </div>

          <div class="set-row">
            <div class="set-head"><div class="set-title">Uyku zamanlayıcısı</div>
              <div class="hint">Işıklar ve ekran bu süreden sonra kapanır.</div></div>
            <div class="set-ctl"><select class="input" data-ref="sleep" aria-label="Uyku zamanlayıcısı">
              ${SLEEP_OPTIONS.map((m) => `<option value="${m}">${m ? `${m} dakika` : 'Kapalı'}</option>`).join('')}
            </select></div>
          </div>

          <div class="set-row">
            <div class="set-head"><div class="set-title">Debounce (titreşim süzme)</div>
              <div class="hint">Çift basma görürseniz artırın.</div></div>
            <div class="set-ctl wide" data-ref="debounce"></div>
          </div>

          <div class="set-row">
            <div class="set-head"><div class="set-title">Windows tuşu kilidi</div>
              <div class="hint">Oyunda başlat menüsünün açılmasını engeller.</div></div>
            <div class="set-ctl" data-ref="winLock"></div>
          </div>

          <div class="set-row">
            <div class="set-head"><div class="set-title">N-tuş geçişi (NKRO)</div>
              <div class="hint" title="Eski BIOS ekranlarında sorun olursa kapatın.">Aynı anda basılan tüm tuşlar algılanır.</div></div>
            <div class="set-ctl" data-ref="nkro"></div>
          </div>

          <div class="danger-zone">
            <div>
              <div class="set-title">Fabrika ayarlarına dön</div>
              <div class="hint">Klavyedeki ayarları sıfırlar; profiller silinmez.</div>
            </div>
            <button class="btn danger" data-act="factory">${icon('warn')}<span>Sıfırla</span></button>
          </div>
        </div>

        <div class="col span-5">
          <div class="card">
            <h2>Uygulama</h2>
            <label class="label">Tema</label>
            <div data-ref="theme"></div>
            <label class="label">Hareket</label>
            <div data-ref="anim"></div>
            <label class="label">Gerçek klavye</label>
            <div class="stack" data-ref="autoBat"></div>
            <p class="hint">Kablo bağlıyken ışık ve klavye ayarları seçtiğin anda klavyeye yazılır (önce yedek, sonra doğrulama). Saat bağlanınca eşitlenir. Pil açılışta ve 5 dakikada bir okunur.</p>
            <label class="label">Sistem tepsisi</label>
            <div class="stack" data-ref="tray"></div>
            <p class="hint">Çıkmak için tepsi simgesine sağ tıklayın.</p>

            <div class="sub-head">
              <span class="set-title">Ekran çözünürlüğü</span>
              <span class="badge orange" title="Klavye ekranının gerçek değerleri henüz doğrulanmadı">deneysel</span>
            </div>
            <div class="res-row">
              <label><span class="label">Genişlik</span><input class="input mono" type="number" min="${DISPLAY_LIMITS.min}" max="${DISPLAY_LIMITS.max}" step="1" data-ref="dw"></label>
              <span class="times">×</span>
              <label><span class="label">Yükseklik</span><input class="input mono" type="number" min="${DISPLAY_LIMITS.min}" max="${DISPLAY_LIMITS.max}" step="1" data-ref="dh"></label>
              <label class="fmt"><span class="label">Piksel biçimi</span>
                <select class="input" data-ref="fmt">
                  <option value="rgb565le">RGB565 (küçük uçlu)</option>
                  <option value="rgb565be">RGB565 (büyük uçlu)</option>
                </select>
              </label>
            </div>
            <p class="hint">Yalnızca önizlemeyi ve dönüştürmeyi etkiler (${DISPLAY_LIMITS.min}–${DISPLAY_LIMITS.max} px).</p>
          </div>

          <div class="card about">
            <h2>Hakkında</h2>
            <div class="about-head">
              <span class="about-logo">${icon('logo')}</span>
              <div><div class="about-name">RetroKey Studio</div><div class="muted mono" data-ref="ver">sürüm —</div></div>
            </div>
            <dl class="about-facts" data-ref="facts"></dl>
            <div class="safe">${icon('lock')}<div><b>Güvenli mod:</b> klavyeye yazma kilitli; yalnızca ayar bloğu ve pil okunur.</div></div>
            <button class="btn sm" type="button" data-act="whatsNew">Yenilikler</button>
            <p class="hint">Resmi olmayan bir araçtır; üreticiyle bağlantısı yoktur.</p>
          </div>
        </div>
      </div>`));

    const grid = $('.pg-settings', root);
    const ref = (n) => $(`[data-ref="${n}"]`, grid);
    const setKb = (fn) => store.update('settings', fn);

    // ---- Klavye ayarları ----
    const polling = segmented(POLLING_RATES.map((r) => ({ id: r, name: `${r} Hz` })), S().pollingRate,
      (v) => setKb((s) => { s.pollingRate = v; }));
    ref('polling').appendChild(polling);

    const sleepSel = ref('sleep');
    sleepSel.value = String(S().sleepMinutes);
    sleepSel.addEventListener('change', () => setKb((s) => { s.sleepMinutes = +sleepSel.value; }));

    const deb = slider({ min: 1, max: 20, step: 1, value: S().debounceMs, unit: ' ms', onChange: (v) => setKb((s) => { s.debounceMs = v; }) });
    ref('debounce').appendChild(deb);

    const win = toggle('Kilitli', S().winLock, (v) => setKb((s) => { s.winLock = v; }));
    ref('winLock').appendChild(win);
    const nkro = toggle('Açık', S().nkro, (v) => setKb((s) => { s.nkro = v; }));
    ref('nkro').appendChild(nkro);

    const syncKb = () => {
      const s = S();
      polling.set(s.pollingRate);
      sleepSel.value = String(s.sleepMinutes);
      deb.set(s.debounceMs);
      win.set(s.winLock);
      nkro.set(s.nkro);
    };
    const unsub = store.subscribe((what) => { if (alive && what === 'settings') syncKb(); });

    // ---- Uygulama ayarları ----
    async function saveApp(patch) {
      try {
        const next = await call(api.app.setSettings(patch));
        Object.assign(store.appSettings, next);
      } catch {
        Object.assign(store.appSettings, patch); // en azından bu oturumda geçerli olsun
      }
      store.emit('appSettings');
      return store.appSettings;
    }

    const themeBox = ref('theme');
    themeBox.className = 'theme-tiles';
    const renderThemes = (cur) => {
      themeBox.innerHTML = THEMES.map((t) => `
        <button type="button" class="theme-tile ${t.id === cur ? 'on' : ''}" data-theme-id="${t.id}" aria-pressed="${t.id === cur}">
          <span class="sw">${t.swatch.map((c) => `<i style="background:${c}"></i>`).join('')}</span>
          <span class="nm">${esc(t.name)}</span>
        </button>`).join('');
    };
    renderThemes(document.documentElement.dataset.theme || 'light');
    themeBox.addEventListener('click', (e) => {
      const b = e.target.closest('[data-theme-id]');
      if (!b) return;
      const v = applyTheme(b.dataset.themeId);
      renderThemes(v);
      store.appSettings.theme = v;
      saveApp({ theme: v });
    });
    ref('anim').appendChild(toggle('Animasyonlar', A.animations !== false, (v) => {
      store.appSettings.animations = v;
      saveApp({ animations: v });
    }));
    ref('autoBat').appendChild(toggle('Hemen klavyeye uygula', A.liveWrite !== false, (v) => {
      store.appSettings.liveWrite = v;
      saveApp({ liveWrite: v });
    }));
    ref('autoBat').appendChild(toggle('Bağlanınca saati eşitle', A.autoClock !== false, (v) => {
      store.appSettings.autoClock = v;
      saveApp({ autoClock: v });
    }));
    ref('autoBat').appendChild(toggle('Pili kendiliğinden oku', !!A.autoBattery, (v) => {
      store.appSettings.autoBattery = v;
      saveApp({ autoBattery: v });
    }));
    ref('tray').appendChild(toggle('Kapatınca tepside çalışmaya devam et', A.closeToTray !== false, (v) => {
      store.appSettings.closeToTray = v;
      saveApp({ closeToTray: v });
    }));
    ref('tray').appendChild(toggle('Windows açılınca tepside başlat', !!A.launchAtLogin, (v) => {
      store.appSettings.launchAtLogin = v;
      saveApp({ launchAtLogin: v });
    }));

    const dw = ref('dw'), dh = ref('dh'), fmt = ref('fmt');
    dw.value = A.displayWidth; dh.value = A.displayHeight; fmt.value = A.pixelFormat;
    const bindDim = (input, key) => input.addEventListener('change', async () => {
      const v = Math.round(+input.value);
      if (!Number.isFinite(v) || v < DISPLAY_LIMITS.min || v > DISPLAY_LIMITS.max) {
        toast(`Değer ${DISPLAY_LIMITS.min} ile ${DISPLAY_LIMITS.max} arasında olmalı`, 'warn');
        input.value = store.appSettings[key];
        return;
      }
      input.value = v;
      store.appSettings[key] = v;
      await saveApp({ [key]: v });
      toast(`Ekran çözünürlüğü: ${store.appSettings.displayWidth} × ${store.appSettings.displayHeight}`, 'info');
    });
    bindDim(dw, 'displayWidth');
    bindDim(dh, 'displayHeight');
    fmt.addEventListener('change', () => { store.appSettings.pixelFormat = fmt.value; saveApp({ pixelFormat: fmt.value }); });

    // ---- Hakkında ----
    call(api.app.info(), { quiet: true }).then((info) => {
      if (!alive || !info) return;
      ref('ver').textContent = `sürüm ${info.version}`;
      const rows = [
        ['Uygulama', info.version],
        ['Electron', info.electron],
        ['Cihaz modu', info.mode === 'mock' ? 'Sahte cihaz (güvenli)' : info.mode],
        ['Veri klasörü', info.userData],
      ];
      ref('facts').innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd class="mono" title="${esc(v)}">${esc(v ?? '—')}</dd>`).join('');
    }).catch(() => {});

    // ---- Fabrika ayarı ----
    $('[data-act="whatsNew"]', grid).addEventListener('click', () => showWhatsNew());
    $('[data-act="factory"]', grid).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const ok = await confirmBox('Fabrika ayarlarına dön',
        'Klavyenin belleğindeki ışık, tuş atama, makro ve ekran ayarları fabrika değerlerine döner. Kayıtlı profiller silinmez. Devam edilsin mi?',
        'Sıfırla', 'danger');
      if (!ok) return;
      btn.disabled = true;
      try {
        await call(api.device.factoryReset());
        toast('Klavye fabrika ayarlarına döndürüldü (sahte cihaz). Profili yeniden uygulamak için Profiller sayfasını kullanın.', 'ok', 6000);
        store.refreshDevice();
      } catch { /* bildirim call() içinde */ }
      finally { if (alive) btn.disabled = false; }
    });

    return () => { alive = false; unsub(); };
  },
};
