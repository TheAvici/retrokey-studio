// Ekran sayfası: klavyenin 1.06" TFT ekranı için mod seçimi, resim/GIF yükleme ve ayarlama, saat ayarları.
// Kaynak dosya (çözülmüş kareler) bellekte tutulur; ayar değişince karelerin hepsi baştan işlenir.
import { $, $$, h, esc, toast, call, slider, segmented, toggle, icon, debounce, confirmBox } from '../components/ui.js';
import { ScreenRenderer } from '../components/screenRenderer.js';
import {
  DISPLAY_DEFAULTS, FIT_MODES, MAX_UPLOAD_BYTES, payloadSize, totalDuration, frameIndexAt, formatBytes,
} from '../../shared/display.js';
import {
  decodeImageFile, processSource, releaseSource, loadImages, ImageError,
} from '../lib/imageProcessing.js';

const MODES = [
  { id: 'status', name: 'Durum', desc: 'Bağlantı, pil, saat', mini: 'PİL 76%' },
  { id: 'clock', name: 'Saat', desc: 'Büyük saat göstergesi', mini: '12:45' },
  { id: 'date', name: 'Tarih ve saat', desc: 'Gün, tarih ve saat', mini: '18.11' },
  { id: 'image', name: 'Resim', desc: 'Durağan görsel', mini: 'RESİM' },
  { id: 'gif', name: 'Animasyon (GIF)', desc: 'Hareketli görsel', mini: 'GIF' },
  { id: 'off', name: 'Kapalı', desc: 'Ekran kapalı', mini: '' },
];

const ROTATIONS = [{ id: 0, name: '0°' }, { id: 90, name: '90°' }, { id: 180, name: '180°' }, { id: 270, name: '270°' }];
const BG_SWATCHES = ['#000000', '#ffffff', '#f3ead6', '#e0662b', '#1d2a22', '#4c6a7a'];
const ADJUST_DEFAULTS = { rotation: 0, brightness: 0, contrast: 0, saturation: 0 };
const PAUSE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
const PREV_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 5v14M18 5l-9 7 9 7z"/></svg>';
const NEXT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 5v14M6 5l9 7-9 7z"/></svg>';

/**
 * Sayfalar arası korunan oturum durumu (profil şemasına girmeyen ayarlar ve bellekteki kaynak).
 * source: decodeImageFile sonucu (+ file), processed: [{orig, dev, dataUrl, delay}]
 */
const session = {
  source: null,
  processed: null,
  procKey: null,
  opts: { background: '#000000', dither: false, ...ADJUST_DEFAULTS },
};

const pad2 = (n) => String(n).padStart(2, '0');

/** Profildeki kareler bellekteki işlenmiş karelerle aynı mı? (kaydetme/yükleme sonrası kimlik değişebilir) */
function framesMatch(frames, processed) {
  if (!processed || !frames || frames.length !== processed.length) return false;
  return frames.every((f, i) => f.dataUrl === processed[i].dataUrl);
}

function dropSource() {
  releaseSource(session.source);
  session.source = null;
  session.processed = null;
  session.procKey = null;
}

export default {
  id: 'display', stage: 'compact', title: 'Ekran', short: 'Ekran', icon: 'screen', subtitle: 'Klavye ekranı: resim, GIF, saat ve tarih',

  async mount(root, ctx) {
    const { store, api } = ctx;
    let alive = true;
    const disposers = [];
    const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); disposers.push(() => target.removeEventListener(type, fn, opts)); };
    const W = () => store.appSettings.displayWidth || DISPLAY_DEFAULTS.width;
    const H = () => store.appSettings.displayHeight || DISPLAY_DEFAULTS.height;
    const disp = () => store.profile.display;
    const isImageMode = () => disp().mode === 'image' || disp().mode === 'gif';

    const el = h(`
    <div class="pg-display">
      <div class="page-grid">
        <div class="card span-12 pg-display-note">
          <span class="pg-display-note-icon">${icon('warn')}</span>
          <p title="160×96 piksel, RGB565 (büyük uçlu), GIF en çok 8 kare. Bilgi açık kaynak bir X68 projesinden; bu klavyede henüz denenmedi.">Ekran değişiklikleri şimdilik yalnızca sahte cihaza uygulanır; klavyeye gönderme kilitli.</p>
          <button class="btn sm ghost" data-goto-settings>Ekran ayarları</button>
        </div>

        <section class="card span-7 pg-display-preview">
          <h2>Önizleme <span class="right mono" data-res></span></h2>
          <div class="pg-display-stage" data-stage>
            <div class="pg-display-bezel">
              <div class="pg-display-screen" data-screen>
                <canvas data-big aria-label="Ekran önizlemesi"></canvas>
                <div class="pg-display-grid" aria-hidden="true"></div>
              </div>
              <div class="pg-display-bezel-foot"><span class="pg-display-led"></span><span>1.06" TFT</span><span class="pg-display-scale" data-scale></span></div>
            </div>
          </div>
          <div class="pg-display-transport">
            <div class="row">
              <button class="btn sm icon" data-prev title="Önceki kare" aria-label="Önceki kare">${PREV_SVG}</button>
              <button class="btn sm icon primary" data-play title="Oynat / duraklat" aria-label="Oynat / duraklat">${PAUSE_SVG}</button>
              <button class="btn sm icon" data-next title="Sonraki kare" aria-label="Sonraki kare">${NEXT_SVG}</button>
              <span class="pg-display-counter" data-counter>Kare --/--</span>
            </div>
            <div class="pg-display-compare" data-compare title="Orijinal renkler ile cihazın 16 bit (RGB565) renklerini karşılaştırın"></div>
          </div>
          <div class="pg-display-stats" data-stats></div>
        </section>

        <div class="span-5 pg-display-side">
          <section class="card">
            <h2>Ekran modu</h2>
            <div class="tiles pg-display-modes" data-modes role="radiogroup" aria-label="Ekran modu"></div>
          </section>
          <section class="card">
            <h2>Saat ve parlaklık</h2>
            <div class="pg-display-clockrow">
              <div class="pg-display-clock" data-clock aria-live="off">--:--:--</div>
              <button class="btn" data-sync title="Klavyenin saatini bu bilgisayarın saatine ayarla">${icon('clock')}<span>Saati eşitle</span></button>
            </div>
            <div class="pg-display-field" data-h24></div>
            <label class="label">Ekran parlaklığı</label>
            <div data-bright></div>
          </section>
        </div>

        <section class="card span-7 pg-display-media">
          <h2>Resim / Animasyon <span class="right" data-filename></span></h2>
          <div class="pg-display-drop" data-drop tabindex="0" role="button" aria-label="Görsel yükle: dosya seçmek için tıklayın veya sürükleyip bırakın">
            <div class="pg-display-drop-icon">${icon('upload')}</div>
            <div class="pg-display-drop-text">
              <strong>Resmi veya GIF'i buraya bırakın</strong>
              <span>PNG, JPEG, GIF, WebP, BMP · en çok ${formatBytes(MAX_UPLOAD_BYTES).replace(',00', '')} · Ctrl+V ile yapıştırılabilir</span>
            </div>
            <button class="btn primary" data-pick type="button">${icon('upload')}<span>Dosya seç</span></button>
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/bmp" data-file hidden>
            <div class="pg-display-busy" data-busy hidden><div class="pg-display-busy-text" data-busy-text>Çözülüyor…</div><div class="pg-display-bar"><i data-busy-bar></i></div></div>
          </div>
          <div class="pg-display-source" data-source></div>
          <div class="row between pg-display-strip-head">
            <span class="label" style="margin:0">Kareler</span>
            <span class="muted mono" data-strip-info></span>
          </div>
          <div class="pg-display-strip" data-strip></div>
        </section>

        <section class="card span-5 pg-display-adjust" data-adjust>
          <h2>Görüntü ayarları <span class="right"><button class="btn sm ghost" data-reset title="Ayarları varsayılana döndür">${icon('refresh')}<span>Sıfırla</span></button></span></h2>
          <label class="label" style="margin-top:0">Yerleştirme</label>
          <div data-fit></div>
          <div class="pg-display-adjust-body" data-adjust-body>
            <label class="label">Döndürme</label>
            <div data-rot></div>
            <label class="label">Arka plan rengi</label>
            <div class="row pg-display-bg" title="Sığdır modundaki kenar boşluklarını ve saydam alanları doldurur">
              <div class="swatches" data-bg-swatches></div>
              <input type="color" class="pg-display-color" data-bg-color aria-label="Özel arka plan rengi" title="Özel renk">
            </div>
            <label class="label">Parlaklık</label><div data-adj="brightness"></div>
            <label class="label">Karşıtlık</label><div data-adj="contrast"></div>
            <label class="label">Doygunluk</label><div data-adj="saturation"></div>
            <div class="pg-display-field" data-dither></div>
          </div>
          <p class="hint" data-adjust-hint></p>
        </section>
      </div>
    </div>`);
    root.appendChild(el);
    const q = (sel) => $(sel, el);

    // ---------------- Önizleme ----------------
    const big = q('[data-big]');
    const bctx = big.getContext('2d');
    const sr = new ScreenRenderer(big);
    let previewFrames = [];   // [{orig: ImageData|null, dev: ImageData|HTMLImageElement}]
    let loadToken = 0;
    let playing = true, playT = 0, lastNow = performance.now(), shownIdx = -1, compare = 'dev';
    let scale = 4;

    const startOf = (i) => disp().frames.slice(0, i).reduce((s, f) => s + f.delay, 0);
    const currentIndex = () => {
      const frames = disp().frames;
      if (!frames.length) return -1;
      if (disp().mode !== 'gif') return 0;
      return frameIndexAt(frames, playT);
    };

    function sizeCanvas() {
      const w = W(), hh = H();
      sr.resize(w, hh);
      const avail = Math.max(120, q('[data-stage]').clientWidth - 48);
      scale = Math.max(1, Math.min(6, Math.floor(avail / w), Math.floor(420 / hh)));
      const screen = q('[data-screen]');
      screen.style.width = `${w * scale}px`;
      screen.style.height = `${hh * scale}px`;
      screen.style.setProperty('--px', `${scale}px`);
      screen.classList.toggle('show-grid', scale >= 4);
      q('[data-scale]').textContent = `${scale}×`;
      q('[data-res]').textContent = `${w}×${hh} piksel`;
    }

    function draw(now) {
      const d = disp();
      const w = W(), hh = H();
      if (big.width !== w || big.height !== hh) sizeCanvas();
      if (!isImageMode() || !d.frames.length || !previewFrames.length) {
        sr.draw(d, store.device, now);
        if (shownIdx !== -1) { shownIdx = -1; updateCounter(); }
        return;
      }
      const idx = Math.min(currentIndex(), previewFrames.length - 1);
      const f = previewFrames[idx];
      bctx.globalAlpha = 1;
      bctx.fillStyle = '#000';
      bctx.fillRect(0, 0, w, hh);
      const src = compare === 'orig' && f?.orig ? f.orig : f?.dev;
      if (src instanceof ImageData) bctx.putImageData(src, 0, 0);
      else if (src) { bctx.imageSmoothingEnabled = false; bctx.drawImage(src, 0, 0, w, hh); }
      const br = (d.brightness ?? 80) / 100;
      if (br < 1) { bctx.globalAlpha = 1 - br; bctx.fillStyle = '#000'; bctx.fillRect(0, 0, w, hh); bctx.globalAlpha = 1; }
      if (idx !== shownIdx) { shownIdx = idx; updateCounter(); }
    }

    let raf = 0;
    const loop = (now) => {
      if (!alive) return;
      const dt = Math.min(250, now - lastNow);
      lastNow = now;
      if (playing && disp().mode === 'gif' && disp().frames.length > 1) playT += dt;
      draw(now);
      raf = requestAnimationFrame(loop);
    };

    function updateCounter() {
      const frames = disp().frames;
      const anim = isImageMode() && disp().mode === 'gif' && frames.length > 1;
      const n = frames.length;
      q('[data-counter]').textContent = isImageMode() && n
        ? `Kare ${pad2(Math.max(0, shownIdx) + 1)}/${pad2(n)}`
        : `Kare --/--`;
      for (const b of [q('[data-prev]'), q('[data-play]'), q('[data-next]')]) b.disabled = !anim;
      q('[data-play]').innerHTML = playing ? PAUSE_SVG : icon('play');
      q('[data-play]').title = playing ? 'Duraklat' : 'Oynat';
      $$('.pg-display-frame', q('[data-strip]')).forEach((fr, i) => fr.classList.toggle('cur', isImageMode() && i === shownIdx));
    }

    function goToFrame(i) {
      const n = disp().frames.length;
      if (!n) return;
      i = ((i % n) + n) % n;
      playing = false;
      playT = startOf(i);
      shownIdx = i;
      updateCounter();
    }

    q('[data-play]').onclick = () => { playing = !playing; updateCounter(); };
    q('[data-prev]').onclick = () => goToFrame(Math.max(0, shownIdx) - 1);
    q('[data-next]').onclick = () => goToFrame(Math.max(0, shownIdx) + 1);

    const compareSeg = segmented([{ id: 'orig', name: 'Orijinal' }, { id: 'dev', name: 'Cihaz renkleri (RGB565)' }], compare, (v) => { compare = v; });
    q('[data-compare]').appendChild(compareSeg);

    function rebuildPreview() {
      const frames = disp().frames;
      loadToken++;
      if (session.processed && framesMatch(frames, session.processed)) {
        previewFrames = session.processed.map((p) => ({ orig: p.orig, dev: p.dev }));
      } else {
        previewFrames = [];
        const token = loadToken;
        loadImages(frames.map((f) => f.dataUrl)).then((imgs) => {
          if (!alive || token !== loadToken) return;
          previewFrames = imgs.map((img) => ({ orig: null, dev: img }));
          renderStats();
        });
      }
      const total = totalDuration(frames);
      if (total > 0) playT %= total; else playT = 0;
      shownIdx = -2;
    }

    function renderStats() {
      const d = disp();
      const w = W(), hh = H();
      const n = d.frames.length;
      const anim = d.mode === 'gif' && n > 1;
      const dur = totalDuration(d.frames);
      const orig = session.source?.reduced && session.processed ? session.source.originalFrameCount : null;
      const first = previewFrames[0]?.dev;
      const fw = first?.naturalWidth || first?.width, fh = first?.naturalHeight || first?.height;
      const mismatch = n && fw && (fw !== w || fh !== hh);
      const hasOrig = !!(session.processed && framesMatch(d.frames, session.processed));
      compareSeg.classList.toggle('pg-display-disabled', !hasOrig);
      if (!hasOrig && compare === 'orig') { compare = 'dev'; compareSeg.set('dev'); }
      const stat = (k, v, cls = '') => `<div class="pg-display-stat ${cls}"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
      q('[data-stats]').innerHTML = [
        stat('Çözünürlük', `${w}×${hh}`),
        stat('Renk biçimi', 'RGB565'),
        stat('Kare', n ? (orig && orig > n ? `${n} / ${orig}` : String(n)) : '—'),
        stat('Süre', anim ? `${(dur / 1000).toFixed(2).replace('.', ',')} sn` : n ? 'durağan' : '—'),
        stat('Veri boyutu', n ? formatBytes(payloadSize(w, hh, n)) : '—', 'accent'),
      ].join('') + (mismatch
        ? `<p class="hint pg-display-warn">${icon('warn')} Kareler ${fw}×${fh} için hazırlanmış; şu anki ekran ${w}×${hh}. Doğru sonuç için görseli yeniden yükleyin.</p>`
        : `<p class="hint">En çok ${DISPLAY_DEFAULTS.maxFrames} kare, kare süresi en az ${DISPLAY_DEFAULTS.minFrameDelay} ms. Veri boyutu sıkıştırılmamış RGB565'tir.</p>`);
      compareSeg.title = hasOrig ? '' : 'Karşılaştırma için özgün dosyanın bu oturumda yüklenmiş olması gerekir.';
    }

    let ro = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(() => sizeCanvas());
      ro.observe(q('[data-stage]'));
    }
    on(q('[data-goto-settings]'), 'click', () => ctx.navigate('settings'));

    // ---------------- Mod seçimi ----------------
    const modesBox = q('[data-modes]');
    function renderModes() {
      const d = disp();
      const thumb = d.frames[0]?.dataUrl;
      modesBox.innerHTML = MODES.map((m) => {
        const img = (m.id === 'image' || m.id === 'gif') && thumb ? `<img src="${thumb}" alt="">` : '';
        return `<button type="button" class="tile pg-display-mode ${d.mode === m.id ? 'on' : ''}" role="radio" aria-checked="${d.mode === m.id}" data-mode="${m.id}">
          <span class="pg-display-mini ${m.id === 'off' ? 'off' : ''}">${img || `<span>${esc(m.mini)}</span>`}</span>
          <span class="pg-display-mode-name">${esc(m.name)}</span>
          <span class="pg-display-mode-desc">${esc(m.desc)}</span>
        </button>`;
      }).join('');
    }
    on(modesBox, 'click', (e) => {
      const b = e.target.closest('[data-mode]');
      if (!b) return;
      const mode = b.dataset.mode;
      store.update('display', (d) => { d.mode = mode; });
      if ((mode === 'image' || mode === 'gif') && !disp().frames.length) toast('Henüz görsel yok. Aşağıdan bir resim veya GIF yükleyin.', 'info');
    });

    // ---------------- Saat ve parlaklık ----------------
    const h24 = toggle('24 saat biçimi', disp().clock24h, (v) => store.update('display', (d) => { d.clock24h = v; }));
    q('[data-h24]').appendChild(h24);
    const brightSl = slider({ min: 0, max: 100, value: disp().brightness, unit: '%', onInput: (v) => store.update('display', (d) => { d.brightness = v; }) });
    q('[data-bright]').appendChild(brightSl);

    function tickClock() {
      const d = new Date();
      let hh = d.getHours();
      let suffix = '';
      if (!disp().clock24h) { suffix = hh >= 12 ? ' ÖS' : ' ÖÖ'; hh = hh % 12 || 12; }
      q('[data-clock]').textContent = `${pad2(hh)}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}${suffix}`;
    }
    tickClock();
    const clockTimer = setInterval(tickClock, 1000);

    on(q('[data-sync]'), 'click', async () => {
      const btn = q('[data-sync]');
      btn.disabled = true;
      try {
        if (ctx.store.scan?.modes?.includes('usb')) await call(api.device.syncClock());
        else await call(api.device.syncTime());
        toast(ctx.store.scan?.modes?.includes('usb') ? `Klavye saati eşitlendi (${new Date().toLocaleTimeString('tr-TR')})` : 'Saat sahte cihazda eşitlendi; gerçek klavye için kabloyla bağlayın', 'ok');
      } catch { /* bildirim call() içinde */ }
      finally { btn.disabled = false; }
    });

    // ---------------- Görüntü ayarları ----------------
    const currentOpts = () => ({ width: W(), height: H(), fit: disp().fit || 'cover', ...session.opts });

    function reprocess() {
      if (!session.source) return;
      let processed;
      try { processed = processSource(session.source, currentOpts()); }
      catch (e) { console.error(e); toast(`Görüntü işlenemedi: ${e.message}`, 'error'); return; }
      session.processed = processed;
      session.procKey = `${W()}x${H()}`;
      const frames = processed.map((p) => ({ dataUrl: p.dataUrl, delay: p.delay }));
      store.update('display', (d) => { d.frames = frames; });
    }
    const reprocessSoon = debounce(reprocess, 90);

    const fitSeg = segmented(FIT_MODES.map((m) => ({ id: m.id, name: m.name.split(' ')[0] })), disp().fit || 'cover', (v) => {
      store.update('display', (d) => { d.fit = v; });
      reprocess();
    });
    fitSeg.title = FIT_MODES.map((m) => m.name).join(' · ');
    q('[data-fit]').appendChild(fitSeg);

    const rotSeg = segmented(ROTATIONS, session.opts.rotation, (v) => { session.opts.rotation = v; reprocess(); });
    q('[data-rot]').appendChild(rotSeg);

    const adjSliders = {};
    for (const key of ['brightness', 'contrast', 'saturation']) {
      adjSliders[key] = slider({ min: -100, max: 100, value: session.opts[key], onInput: (v) => { session.opts[key] = v; reprocessSoon(); } });
      q(`[data-adj="${key}"]`).appendChild(adjSliders[key]);
    }
    const ditherTg = toggle('Renk geçişlerini yumuşat (dithering)', session.opts.dither, (v) => { session.opts.dither = v; reprocess(); });
    q('[data-dither]').appendChild(ditherTg);

    const swBox = q('[data-bg-swatches]');
    const colorIn = q('[data-bg-color]');
    function renderBg() {
      const bg = session.opts.background.toLowerCase();
      swBox.innerHTML = BG_SWATCHES.map((c) => `<button type="button" data-bg="${c}" class="${c === bg ? 'on' : ''}" style="background:${c}" title="${c}" aria-label="Arka plan ${c}"></button>`).join('');
      colorIn.value = bg;
    }
    on(swBox, 'click', (e) => {
      const b = e.target.closest('[data-bg]');
      if (!b) return;
      session.opts.background = b.dataset.bg;
      renderBg(); reprocess();
    });
    on(colorIn, 'input', () => { session.opts.background = colorIn.value; renderBg(); reprocessSoon(); });

    function syncAdjustUI() {
      rotSeg.set(session.opts.rotation);
      for (const k of Object.keys(adjSliders)) adjSliders[k].set(session.opts[k]);
      ditherTg.set(session.opts.dither);
      renderBg();
    }
    on(q('[data-reset]'), 'click', () => {
      Object.assign(session.opts, ADJUST_DEFAULTS, { background: '#000000', dither: false });
      syncAdjustUI();
      store.update('display', (d) => { d.fit = 'cover'; });
      reprocess();
    });

    function renderAdjustState() {
      const hasSrc = !!session.source;
      const hasFrames = disp().frames.length > 0;
      q('[data-adjust-body]').classList.toggle('pg-display-locked', !hasSrc);
      q('[data-reset]').disabled = !hasSrc;
      q('[data-adjust-hint]').textContent = hasSrc
        ? 'Ayarlar bellekteki özgün dosyadan yeniden hesaplanır; kalite kaybı birikmez.'
        : hasFrames
          ? 'Bu kareler kayıtlı profilden geldi. Ayar yapmak için özgün dosyayı yeniden yükleyin.'
          : 'Ayarlar bir resim veya GIF yüklendikten sonra kullanılabilir.';
    }

    // ---------------- Yükleme ----------------
    const drop = q('[data-drop]');
    const fileIn = q('[data-file]');
    let busy = false;
    let objectUrl = null;
    const revokeUrl = () => { if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; } };

    function setBusy(text, frac) {
      const box = q('[data-busy]');
      if (text == null) { box.hidden = true; drop.classList.remove('busy'); return; }
      box.hidden = false; drop.classList.add('busy');
      q('[data-busy-text]').textContent = text;
      q('[data-busy-bar]').style.width = `${Math.round((frac || 0) * 100)}%`;
    }

    async function handleFile(file) {
      if (!file || busy) return;
      if (file.size > MAX_UPLOAD_BYTES) { toast(`Dosya çok büyük (${formatBytes(file.size)}). En çok ${formatBytes(MAX_UPLOAD_BYTES)} olabilir.`, 'error', 5000); return; }
      busy = true;
      const seq = store.switchSeq;
      setBusy('Dosya okunuyor…', 0);
      try {
        const src = await decodeImageFile(file, {
          maxFrames: DISPLAY_DEFAULTS.maxFrames,
          onProgress: (a, b) => { if (alive) setBusy(`Kareler çözülüyor… ${a}/${b}`, a / b); },
        });
        // Çözme sürerken çalışma profili değiştiyse kareler yeni profile yazılmasın.
        if (store.switchSeq !== seq) { releaseSource(src); toast('Profil değiştiği için görsel yüklemesi iptal edildi', 'info'); return; }
        src.file = file;
        src.reduced = src.originalFrameCount > src.frames.length;
        if (alive) setBusy('Ekran boyutuna işleniyor…', 1);
        dropSource();
        session.source = src;
        Object.assign(session.opts, ADJUST_DEFAULTS);
        if (alive) syncAdjustUI();
        const processed = processSource(src, currentOpts());
        session.processed = processed;
        session.procKey = `${W()}x${H()}`;
        const frames = processed.map((p) => ({ dataUrl: p.dataUrl, delay: p.delay }));
        playing = true; playT = 0;
        store.update('display', (d) => { d.frames = frames; d.imageName = src.name; d.mode = src.animated ? 'gif' : 'image'; });
        if (src.animated) {
          const reduced = src.originalFrameCount > frames.length ? ` (${src.originalFrameCount} kareden azaltıldı)` : '';
          toast(`Animasyon yüklendi: ${frames.length} kare${reduced}`);
        } else toast(`Resim yüklendi: ${src.name}`);
        if (src.note) toast(src.note, 'warn', 6000);
      } catch (e) {
        if (!(e instanceof ImageError)) console.error(e);
        toast(e instanceof ImageError ? e.message : `Görsel yüklenemedi: ${e.message}`, 'error', 5000);
      } finally {
        busy = false;
        if (alive) setBusy(null);
      }
    }

    on(drop, 'click', (e) => { if (!busy && !e.target.closest('button')) fileIn.click(); });
    on(drop, 'keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === drop) { e.preventDefault(); fileIn.click(); } });
    on(q('[data-pick]'), 'click', (e) => { e.stopPropagation(); if (!busy) fileIn.click(); });
    on(fileIn, 'change', () => { const f = fileIn.files?.[0]; fileIn.value = ''; handleFile(f); });
    on(drop, 'dragenter', (e) => { e.preventDefault(); drop.classList.add('over'); });
    on(drop, 'dragover', (e) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; drop.classList.add('over'); });
    on(drop, 'dragleave', (e) => { if (!drop.contains(e.relatedTarget)) drop.classList.remove('over'); });
    on(drop, 'drop', (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      const files = [...(e.dataTransfer?.files || [])];
      if (!files.length) return;
      handleFile(files.find((f) => f.type.startsWith('image/')) || files[0]);
    });
    // Sayfanın başka yerine bırakılan dosya pencereyi o dosyaya yönlendirmesin.
    on(document, 'dragover', (e) => e.preventDefault());
    on(document, 'drop', (e) => e.preventDefault());
    on(document, 'paste', (e) => {
      const item = [...(e.clipboardData?.items || [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'));
      if (!item) return;
      e.preventDefault();
      const f = item.getAsFile();
      if (f) handleFile(new File([f], f.name && f.name !== 'image.png' ? f.name : 'pano-gorseli.png', { type: f.type }));
    });

    function renderSource() {
      const d = disp();
      const box = q('[data-source]');
      revokeUrl();
      q('[data-filename]').textContent = d.imageName || '';
      if (!d.frames.length) { box.innerHTML = ''; return; }
      const s = session.source && session.processed && framesMatch(d.frames, session.processed) ? session.source : null;
      if (s?.file) objectUrl = URL.createObjectURL(s.file);
      const kind = s ? (s.type.split('/')[1] || '').toUpperCase() : null;
      box.innerHTML = `
        <div class="pg-display-src-thumb">${objectUrl ? `<img src="${objectUrl}" alt="">` : `<img class="px" src="${d.frames[0].dataUrl}" alt="">`}</div>
        <div class="pg-display-src-meta">
          <b title="${esc(d.imageName || '')}">${esc(d.imageName || 'Adsız görsel')}</b>
          <span class="muted">${s
            ? `${esc(kind)} · ${s.width}×${s.height} · ${formatBytes(s.fileSize)}${s.animated ? ` · ${s.originalFrameCount} kare` : ''}`
            : 'Profilde kayıtlı kareler (özgün dosya bellekte yok)'}</span>
        </div>
        <button class="btn sm danger" data-remove type="button">${icon('trash')}<span>Kaldır</span></button>`;
      $('[data-remove]', box).onclick = async () => {
        const seq = store.switchSeq;
        const ok = await confirmBox('Görseli kaldır', 'Ekran resmi/animasyonu bu profilden silinsin mi? Ekran Saat moduna geçer.', 'Kaldır', 'danger');
        if (!ok || store.switchSeq !== seq) return;
        dropSource();
        store.update('display', (dd) => {
          dd.frames = []; dd.imageName = null;
          if (dd.mode === 'image' || dd.mode === 'gif') dd.mode = 'clock';
        });
        toast('Görsel kaldırıldı', 'info');
      };
    }

    // ---------------- Kare şeridi ----------------
    const strip = q('[data-strip]');
    function renderStrip() {
      const d = disp();
      const n = d.frames.length;
      const w = W(), hh = H();
      const thumbW = Math.round(Math.min(112, Math.max(56, 48 * (w / hh))));
      strip.style.setProperty('--thumb-w', `${thumbW}px`);
      strip.style.setProperty('--thumb-ar', `${w} / ${hh}`);
      if (!n) {
        strip.innerHTML = '<div class="pg-display-empty">Henüz görsel yok. Bir resim veya GIF yükleyin.</div>';
        q('[data-strip-info]').textContent = '';
        return;
      }
      const multi = n > 1;
      strip.innerHTML = d.frames.map((f, i) => `
        <div class="pg-display-frame" data-i="${i}">
          <button type="button" class="pg-display-thumb" data-show="${i}" title="Kare ${i + 1}">
            <img src="${f.dataUrl}" alt="Kare ${i + 1}"><span class="pg-display-fno">${pad2(i + 1)}</span>
          </button>
          ${multi ? `<div class="pg-display-fctl">
            <input class="input pg-display-delay" type="number" min="${DISPLAY_DEFAULTS.minFrameDelay}" max="10000" step="10" value="${f.delay}" data-delay="${i}" aria-label="Kare ${i + 1} süresi (ms)" title="Kare süresi (ms)">
            <button type="button" class="btn sm icon ghost" data-del="${i}" title="Kareyi sil" aria-label="Kare ${i + 1}'i sil">${icon('trash')}</button>
          </div>` : ''}
        </div>`).join('');
      q('[data-strip-info]').textContent = multi ? `${n} kare · süreler ms` : '1 kare';
      shownIdx = -2;
    }
    on(strip, 'click', (e) => {
      const show = e.target.closest('[data-show]');
      if (show) { goToFrame(+show.dataset.show); return; }
      const del = e.target.closest('[data-del]');
      if (del) {
        const i = +del.dataset.del;
        const frames = disp().frames;
        if (frames.length <= 1) return;
        // Kaynağı önce güncelle ki abonelik eşleşmeyi bozuk sanmasın.
        if (session.processed && framesMatch(frames, session.processed)) {
          try { session.source.frames[i].bitmap?.close(); } catch { /* yok */ }
          session.source.frames.splice(i, 1);
          session.processed.splice(i, 1);
        }
        store.update('display', (d) => {
          d.frames = d.frames.filter((_, j) => j !== i);
          if (d.frames.length === 1 && d.mode === 'gif') d.mode = 'image';
        });
        toast(`Kare ${i + 1} silindi`, 'info', 1800);
      }
    });
    on(strip, 'change', (e) => {
      const inp = e.target.closest('[data-delay]');
      if (!inp) return;
      const i = +inp.dataset.delay;
      const v = Math.max(DISPLAY_DEFAULTS.minFrameDelay, Math.min(10000, Math.round(+inp.value || 100)));
      inp.value = v;
      if (session.processed && framesMatch(disp().frames, session.processed)) {
        session.source.frames[i].delay = v;
        session.processed[i].delay = v;
      }
      store.update('display', (d) => { if (d.frames[i]) d.frames[i].delay = v; });
    });

    // ---------------- Eşitleme ----------------
    let lastFrames = null;
    let lastFit = disp().fit;
    function sync() {
      const d = disp();
      $$('[data-mode]', modesBox).forEach((b) => {
        const onNow = b.dataset.mode === d.mode;
        b.classList.toggle('on', onNow);
        b.setAttribute('aria-checked', String(onNow));
      });
      h24.set(d.clock24h);
      brightSl.set(d.brightness);
      if (d.fit !== lastFit) { lastFit = d.fit; fitSeg.set(d.fit || 'cover'); }
      if (d.frames !== lastFrames) {
        lastFrames = d.frames;
        if (session.processed && !framesMatch(d.frames, session.processed)) dropSource();
        rebuildPreview();
        renderModes();
        renderStrip();
        renderSource();
        renderAdjustState();
      }
      renderStats();
      tickClock();
      updateCounter();
    }
    const unsub = store.subscribe((what) => { if (what === 'display' || what === 'all' || what === 'switched') sync(); });

    // İlk çizim
    renderModes();
    renderBg();
    sizeCanvas();
    sync();
    // Çözünürlük ayarı değiştiyse bellekteki kaynağı yeni boyuta göre yeniden işle.
    if (session.source && session.procKey !== `${W()}x${H()}` && framesMatch(disp().frames, session.processed)) reprocess();
    raf = requestAnimationFrame(loop);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearInterval(clockTimer);
      unsub();
      ro?.disconnect();
      for (const off of disposers) off();
      revokeUrl();
      loadToken++;
    };
  },
};
