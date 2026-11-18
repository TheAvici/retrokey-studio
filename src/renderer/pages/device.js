// Cihaz sayfası: etkin (sahte) cihaz, gerçek klavyenin salt-okunur algılanması,
// HID tanımlayıcısı okuma ve cihaz komut günlüğü.
import { setReal } from '../lib/store.js';
import { $, h, esc, icon, call, toast, modal, segmented, confirmBox } from '../components/ui.js';
import { hex, hexDump, shortenPath, formatTime, uniqueName } from '../lib/pageHelpers.js';
import { defaultProfile } from '../../shared/profile.js';
import { EFFECT_BY_ID, EFFECT_BY_MODE } from '../../shared/effects.js';
import { applyProfile, diffBlocks, planBlockWrite, describePackets } from '../../device/protocol/x68Write.js';

const CONN = { usb: 'Kablolu (USB)', '2.4g': '2.4 GHz alıcı', bt: 'Bluetooth' };
const MODE_NAME = { usb: 'Kablolu', '2.4g': '2.4G alıcı' };
const MAX_LOG = 200;
const SPEED_NAME = ['en yavaş', 'yavaş', 'orta', 'hızlı', 'en hızlı'];
const pad2 = (n) => String(n).padStart(2, '0');
let lastParams = null; // son okuma (sayfa değişse de kalır)

export default {
  id: 'device', stage: 'compact', title: 'Cihaz', short: 'Cihaz', icon: 'device', subtitle: 'Bağlantı, pil ve donanım bilgisi',

  async mount(root, ctx) {
    const { store, api } = ctx;
    let alive = true;

    root.appendChild(h(`
      <div class="page-grid pg-device">
        <div class="card span-12">
          <h2>Klavyedeki ayarlar <span class="right"><span class="muted" data-ref="paramsTime"></span>
            <button class="btn sm primary" data-act="readParams">${icon('download')}<span>Klavyeden oku</span></button></span></h2>
          <div data-ref="params"></div>
          <p class="hint">Yalnızca okuma paketleri ve pil sorgusu gönderilir; her okuma yedek olarak saklanır.
          <span class="tag-v">doğrulandı</span> klavyede teyit edildi · <span class="tag-h">VGN HUB</span> resmi yazılımla aynı anlam.</p>
        </div>

        <div class="card span-12 wp">
          <h2>Klavyeye yaz <span class="right"><span class="badge wp-lock" data-ref="wpState"></span></span></h2>
          <div class="wp-bar">
            <label class="wp-sel"><span class="label">Neyi yazacağız?</span><span data-ref="wpMode"></span></label>
            <label class="wp-sel"><span class="label">Klavyedeki durum (temel)</span><select class="input" data-ref="wpBase"></select></label>
            <label class="wp-sel" data-ref="wpTargetBox" hidden><span class="label">Geri dönülecek yedek</span><select class="input" data-ref="wpTarget"></select></label>
          </div>
          <div data-ref="wpBody"></div>
          <div class="row wp-actions">
            <button class="btn primary" type="button" data-act="wpWrite" data-ref="wpWriteBtn">${icon('upload')}<span>Klavyeye yaz</span></button>
            <button class="btn sm" type="button" data-act="wpPackets">Gönderilecek paketleri göster</button>
          </div>
          <p class="hint" title="Bilinmeyen baytlar (saat, ekran, yan ışık) korunur. Tuş tuş renkler, tuş atamaları ve makrolar bu bloğun parçası değildir.">Yalnızca ışık ve klavye ayarları yazılır, yalnızca kablo bağlıyken. Önce yedek alınır, sonra geri okunup doğrulanır.</p>
        </div>

        <div class="card span-5">
          <h2>Etkin cihaz <span class="right" data-ref="kind"></span></h2>
          <div data-ref="dev"></div>
          <div class="mock-ctl" data-ref="mockCtl" hidden>
            <label class="label">Bağlantı modu (sahte cihaz)</label>
            <div data-ref="conn"></div>
            <p class="hint">Arayüzün kablosuz davranışını denemek için.</p>
          </div>
        </div>

        <div class="card span-7">
          <h2>Gerçek klavye algılama <span class="right"><button class="btn sm" data-act="scan">${icon('refresh')}<span>Yeniden tara</span></button></span></h2>
          <div class="scan-sum" data-ref="scanSum"></div>
          <div class="tbl-wrap" data-ref="tblWrap"></div>
          <div class="ro-note">
            ${icon('lock')}
            <div><b>Salt okunur.</b> Klavye listelenir; HID tanımlayıcısı ve istenirse ayar bloğu okunur. Yazma, onayınız alınana kadar kilitli.</div>
          </div>
          <div class="row docs">
            <button class="btn sm ghost" data-act="doc" data-doc="arastirma">${icon('device')}<span>Araştırma notları</span></button>
            <button class="btn sm ghost" data-act="doc" data-doc="protokol">${icon('layers')}<span>Protokol belgesi</span></button>
          </div>
        </div>

        <div class="card span-12">
          <h2>Komut günlüğü <span class="right"><span class="muted" data-ref="logCount"></span>
            <button class="btn sm" data-act="clear">${icon('trash')}<span>Temizle</span></button></span></h2>
          <div class="log term" data-ref="log" role="log" aria-live="off" title="Temizle yalnızca bu görünümü boşaltır"></div>
          <p class="hint">Sahte cihaza gönderilen komutlar.</p>
        </div>
      </div>`));

    const grid = $('.pg-device', root);
    const ref = (n) => $(`[data-ref="${n}"]`, grid);

    // ---- Etkin cihaz ----
    const connSeg = segmented([{ id: 'usb', name: 'Kablolu' }, { id: '2.4g', name: '2.4G' }, { id: 'bt', name: 'Bluetooth' }],
      store.device?.connection || 'usb', async (mode) => {
        try {
          await call(api.device.setMockConnection(mode));
          await store.refreshDevice();
        } catch { renderDevice(); }
      });
    ref('conn').appendChild(connSeg);

    function renderDevice() {
      const d = store.device;
      const box = ref('dev');
      if (!d) {
        ref('kind').innerHTML = '<span class="badge red">yok</span>';
        box.innerHTML = '<div class="list-empty">Cihaz bilgisi alınamadı.</div>';
        ref('mockCtl').hidden = true;
        return;
      }
      const mock = d.kind === 'mock';
      ref('kind').innerHTML = mock ? '<span class="badge orange">sahte cihaz</span>' : '<span class="badge teal">gerçek · salt okunur</span>';
      const b = d.battery;
      const lvl = b?.level ?? null;
      const battery = lvl == null ? '<span class="muted">bilinmiyor</span>'
        : `<span class="batt"><span class="cell"><span class="fill ${lvl <= 20 ? 'low' : ''}" style="width:${lvl}%"></span></span><span class="mono">${lvl}%</span>${b.charging ? '<span class="badge green">şarj oluyor</span>' : ''}</span>`;
      const connIcon = d.connection === 'usb' ? 'usb' : d.connection === 'bt' ? 'bluetooth' : 'wireless';
      box.innerHTML = `
        <div class="dev-head">
          <span class="dev-ic">${icon(connIcon)}</span>
          <div><div class="dev-name">${esc(d.name)}</div><div class="muted mono">${hex(d.vid)} : ${hex(d.pid)}</div></div>
        </div>
        <dl class="kv">
          <dt>Bağlantı</dt><dd>${esc(CONN[d.connection] || d.connection || '—')}</dd>
          <dt>Pil</dt><dd>${battery}</dd>
          <dt>Firmware</dt><dd class="mono">${esc(d.firmware || '—')}</dd>
          <dt>Yazma</dt><dd>${d.writable ? (mock ? 'Açık (yalnızca bellekte)' : 'Açık') : '<span class="badge">kilitli</span>'}</dd>
        </dl>`;
      ref('mockCtl').hidden = !mock;
      if (mock) connSeg.set(d.connection);
    }

    // ---- Tarama ----
    function renderScan() {
      const s = store.scan;
      const sum = ref('scanSum');
      const wrap = ref('tblWrap');
      if (!s) {
        sum.innerHTML = '<div class="scan-state"><span class="dot"></span><span>Henüz taranmadı.</span></div>';
        wrap.innerHTML = '';
        return;
      }
      const modes = s.modes?.length ? s.modes.map((m) => MODE_NAME[m] || m).join(', ') : '—';
      sum.innerHTML = `
        <div class="scan-state ${s.found ? 'ok' : ''}">
          <span class="dot"></span>
          <span class="big">${s.found ? 'X68 bulundu' : 'X68 bulunamadı'}</span>
        </div>
        <dl class="kv inline">
          <dt>Mod</dt><dd>${esc(modes)}</dd>
          <dt>X68 arabirimi</dt><dd class="mono">${s.interfaces?.length || 0}</dd>
          <dt>Toplam HID</dt><dd class="mono">${s.totalHidDevices ?? 0}</dd>
        </dl>
        ${s.hidAvailable === false ? `<div class="warn-line">${icon('warn')}<span>HID erişimi yok: ${esc(s.error || 'bilinmeyen hata')}</span></div>` : ''}`;
      if (!s.interfaces?.length) {
        wrap.innerHTML = `<div class="list-empty">${s.hidAvailable === false ? 'HID kitaplığı yüklenemediği için tarama yapılamadı.' : 'Klavyeyi kablo ya da 2.4G alıcıyla bağlayıp yeniden tarayın.'}</div>`;
        return;
      }
      wrap.innerHTML = `
        <table class="tbl">
          <thead><tr><th>Yol</th><th title="Arabirim (interface)">Arb.</th><th>Usage page</th><th>Usage</th><th>Ürün</th><th></th></tr></thead>
          <tbody>${s.interfaces.map((d, i) => `
            <tr>
              <td class="mono path" title="${esc(d.path)}">${esc(shortenPath(d.path, 26))}</td>
              <td class="mono">${d.interface ?? '—'}</td>
              <td class="mono">${hex(d.usagePage)}</td>
              <td class="mono">${hex(d.usage, 2)}</td>
              <td class="prod">${esc(d.product || "—")}<div class="muted mono sm">${MODE_NAME[d.productId === 0x5088 ? '2.4g' : 'usb']} · ${hex(d.productId)}</div></td>
              <td><button class="btn sm" data-act="desc" data-i="${i}">Tanımlayıcıyı oku</button></td>
            </tr>`).join('')}
          </tbody>
        </table>`;
    }

    async function doScan(btn) {
      if (btn) btn.disabled = true;
      try {
        store.scan = await call(api.device.scan());
        store.emit('scan');
        toast(store.scan.found ? `X68 bulundu (${store.scan.interfaces.length} arabirim)` : 'X68 bulunamadı', store.scan.found ? 'ok' : 'info');
      } catch { /* bildirim call() içinde */ }
      finally { if (btn && alive) btn.disabled = false; }
    }

    async function showDescriptor(d, btn) {
      btn.disabled = true;
      let res;
      try { res = await call(api.device.readDescriptor(d.path)); }
      catch { return; }
      finally { if (alive) btn.disabled = false; }
      const bytes = res.bytes || [];
      const dump = hexDump(bytes);
      const body = h(`
        <div class="desc">
          <div class="desc-meta mono">${esc(d.product || 'X68')} · arabirim ${d.interface ?? '—'} · ${hex(d.usagePage)}/${hex(d.usage, 2)} · ${bytes.length} bayt</div>
          <div class="desc-sec">
            <div class="row between"><span class="label">Çözümlenmiş</span><button class="btn sm ghost" data-copy="text">${icon('copy')}<span>Kopyala</span></button></div>
            <pre class="desc-pre">${esc(res.text || '(boş)')}</pre>
          </div>
          <div class="desc-sec">
            <div class="row between"><span class="label">Ham baytlar (hex)</span><button class="btn sm ghost" data-copy="hex">${icon('copy')}<span>Kopyala</span></button></div>
            <pre class="desc-pre hex">${esc(dump || '(boş)')}</pre>
          </div>
        </div>`);
      const texts = { text: res.text || '', hex: dump };
      body.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-copy]');
        if (!b) return;
        try { await navigator.clipboard.writeText(texts[b.dataset.copy]); toast('Panoya kopyalandı', 'info'); }
        catch { toast('Panoya kopyalanamadı', 'error'); }
      });
      await modal({
        title: 'HID report descriptor',
        body,
        buttons: [{ label: 'Kapat', kind: 'primary', value: true }],
        onOpen: (c) => c.closest('.modal').classList.add('pg-device-modal'),
      });
    }

    // ---- Klavyedeki ayarlar (05 okuma) ----
    function renderParams() {
      const box = ref('params');
      const res = lastParams;
      ref('paramsTime').textContent = res ? `Son okuma ${formatTime(res.time)}${res.mode ? ` · ${res.mode}` : ''}` : '';
      if (!res) {
        box.innerHTML = '<div class="list-empty">Henüz okunmadı. Klavyeyi kablo ya da 2.4G alıcıyla bağlayıp "Klavyeden oku"ya basın.</div>';
        return;
      }
      const d = res.decoded;
      const v = (field) => (d.verified?.includes(field) ? ' <span class="tag-v">doğrulandı</span>'
        : d.hubMapped?.includes(field) ? ' <span class="tag-h" title="VGN HUB yazılımındaki anlamla aynı">VGN HUB</span>' : ' <span class="tag-g">tahmin</span>');
      const onOff = (x) => (x ? 'Açık' : 'Kapalı');
      const sleep = d.sleepMinutes == null ? '—' : d.sleepMinutes === 0 ? 'Kapalı' : `${d.sleepMinutes} dk`;
      const eff = d.effect ? (EFFECT_BY_ID[d.effect]?.name || d.effect) : 'karşılığı yok';
      const bytes = (d.hex.match(/../g) || []).map((x) => parseInt(x, 16));
      const c = d.clock;
      box.innerHTML = `
        <div class="params">
          <dl class="kv">
            <dt>Pil</dt><dd>${res.battery ? `<span class="mono">%${res.battery.level}</span> <span class="tag-v">doğrulandı</span>` : '<span class="muted">okunamadı</span>'}</dd>
            <dt>Işıklar</dt><dd>${onOff(d.lightOn !== false)}${v('lightOn')}</dd>
            <dt>Işık modu</dt><dd>${esc(d.modeName)} <span class="mono muted">0x${d.modeByte.toString(16).padStart(2, '0')}</span>${v('modeByte')}</dd>
            <dt>Uygulamadaki efekt</dt><dd>${esc(eff)}</dd>
            <dt>Çok renk</dt><dd>${d.multicolor ? 'Açık' : 'Kapalı'}${v('multicolor')}</dd>
            <dt>Parlaklık</dt><dd class="mono">${d.brightnessLevel} / 4${v('brightnessLevel')}</dd>
            <dt>Hız</dt><dd>${d.speedLevel == null ? '—' : `${esc(SPEED_NAME[d.speedLevel])} <span class="mono muted">${d.speedLevel}/4</span>`}${v('speedLevel')}</dd>
            <dt>Renk</dt><dd><span class="sw" style="background:${esc(d.color)}"></span><span class="mono">${esc(d.color)}</span>${v('color')}</dd>
            <dt>Yön</dt><dd>${d.direction ? 'Ters' : 'Normal'}${v('direction')}</dd>
            <dt>Win kilidi</dt><dd>${d.winLock ? 'Açık' : 'Kapalı'}${v('winLock')}</dd>
            <dt>Tuş geçişi</dt><dd>${d.nkro === false ? '6 tuş' : 'Tüm tuşlar (NKRO)'}${v('nkro')}</dd>
            <dt>WASD ↔ oklar</dt><dd>${onOff(d.wasdSwap)}${v('wasdSwap')}</dd>
            <dt>Mac modu</dt><dd>${onOff(d.macMode)}${v('macMode')}</dd>
            <dt>Uyku süresi</dt><dd>${sleep}${v('sleepMinutes')}</dd>
            <dt>Yoklama hızı</dt><dd class="mono">${d.pollingRate ? `${d.pollingRate} Hz` : '—'}${v('pollingRate')}</dd>
            <dt>Ekran modu</dt><dd>${d.screen ? (d.screen.mode === 4 ? `Özel görüntü · ${d.screen.frames} kare` : d.screen.mode === 0 ? 'Masaüstü (saat)' : `Kod ${d.screen.mode}`) : '—'}</dd>
            <dt>Son yazılan saat</dt><dd class="mono">${pad2(c.day)}.${pad2(c.month)} ${pad2(c.hour)}:${pad2(c.minute)}:${pad2(c.second)}</dd>
          </dl>
          <div class="params-side">
            <pre class="desc-pre hex">${esc(hexDump(bytes))}</pre>
            <div class="row">
              <button class="btn" data-act="applyParams">${icon('check')}<span>Açık profile aktar</span></button>
              <button class="btn" data-act="newFromParams">${icon('plus')}<span>Yeni profil olarak kaydet</span></button>
            </div>
            <p class="hint">Okunan ışık ve ayarları profile kopyalar; klavyeye bir şey yazılmaz.</p>
          </div>
        </div>`;
    }

    async function doReadParams(btn) {
      btn.disabled = true;
      try {
        lastParams = await call(api.device.readParams());
        setReal({ battery: lastParams.battery, mode: lastParams.mode, time: lastParams.time, noReply: !lastParams.battery });
        if (!alive) return;
        renderParams();
        renderBaseOptions(); ref('wpBase').value = 'last'; renderPlan(); loadBackups();
        toast(`Klavye ayarları okundu: ${lastParams.decoded.modeName}${lastParams.battery ? ` · pil %${lastParams.battery.level}` : ''}`, 'ok');
      } catch { /* bildirim call() içinde */ }
      finally { if (alive) btn.disabled = false; }
    }

    /** Klavyedeki ayarlarla temiz, yeni bir profil oluşturup ona geçer (tuş atama ve makrolar varsayılan). */
    async function newFromParams(btn) {
      const patch = lastParams?.patch;
      if (!patch) return;
      btn.disabled = true;
      try {
        const d = new Date(lastParams.time);
        const name = uniqueName(`Klavyeden ${pad2(d.getDate())}.${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`, store.profiles);
        const p = defaultProfile(name);
        Object.assign(p.lighting, patch.lighting);
        Object.assign(p.settings, patch.settings);
        await store.adoptProfile(p);
      } catch { /* bildirim call() içinde */ }
      finally { if (alive) btn.disabled = false; }
    }

    function applyParams() {
      const patch = lastParams?.patch;
      if (!patch) return;
      store.update('lighting', (l) => Object.assign(l, patch.lighting));
      store.update('settings', (s) => Object.assign(s, patch.settings));
      toast('Okunan ayarlar profile aktarıldı (kaydetmeyi unutmayın)', 'ok');
    }

    // ---- Yazma planı (yalnızca gösterim; gönderme kilitli) ----
    let wpMode = 'profile';
    let backups = [];
    const hexToBytes = (hx) => Uint8Array.from(hx.match(/../g).map((x) => parseInt(x, 16)));
    const wpModeSeg = segmented([{ id: 'profile', name: 'Açık profil' }, { id: 'restore', name: 'Bir yedeğe dön' }], wpMode, (v) => { wpMode = v; renderPlan(); });
    ref('wpMode').appendChild(wpModeSeg);

    function fmtValue(off, v) {
      if (off === 0x01) return EFFECT_BY_MODE[v]?.name || `0x${v.toString(16)}`;
      if (off === 0x02) return `${v}/4`;
      if (off === 0x03) return v <= 4 ? `${4 - v}/4` : String(v);
      if (off === 0x04) return v ? 'Ters' : 'Normal';
      if (off === 0x05 || off === 0x13 || off === 0x15) return v ? 'Açık' : 'Kapalı';
      if (off === 0x14) return v ? 'Tüm tuşlar' : '6 tuş';
      if (off === 0x16) return ({ 0: '1000 Hz', 1: '500 Hz', 2: '250 Hz', 3: '125 Hz' })[v] || String(v);
      if (off === 0x1c) return v ? 'Kapalı' : 'Açık';
      return `0x${v.toString(16).padStart(2, '0')}`;
    }
    function renderBaseOptions() {
      const sel = ref('wpBase');
      const prev = sel.value;
      const opts = [];
      if (lastParams) opts.push(`<option value="last">Son okuma · ${esc(formatTime(lastParams.time))}${lastParams.mode ? ` · ${esc(lastParams.mode)}` : ''}</option>`);
      backups.forEach((b) => opts.push(`<option value="f:${esc(b.file)}">Yedek · ${esc(b.created.replace('T', ' ').slice(0, 19))}${b.mode ? ` · ${esc(b.mode)}` : ''}</option>`));
      sel.innerHTML = opts.join('') || '<option value="">Önce "Klavyeden oku" (ya da yedek yok)</option>';
      if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
      const prevT = ref('wpTarget').value;
      ref('wpTarget').innerHTML = backups.map((b) => `<option value="f:${esc(b.file)}">${esc(b.created.replace('T', ' ').slice(0, 19))}${b.mode ? ` · ${esc(b.mode)}` : ''}</option>`).join('') || '<option value="">Yedek yok</option>';
      if ([...ref('wpTarget').options].some((o) => o.value === prevT)) ref('wpTarget').value = prevT;
    }
    const backupOf = (v) => (v?.startsWith('f:') ? backups.find((b) => b.file === v.slice(2)) : null);
    const blockOf = (v) => (v === 'last' && lastParams ? hexToBytes(lastParams.decoded.hex) : backupOf(v) ? hexToBytes(backupOf(v).hex) : null);
    function currentPlan() {
      const base = blockOf(ref('wpBase').value);
      if (!base) return null;
      const target = wpMode === 'profile' ? applyProfile(base, store.profile) : blockOf(ref('wpTarget').value);
      if (!target) return null;
      return { base, target, diff: diffBlocks(base, target) };
    }
    function renderPlan() {
      queueMicrotask(renderWriteState);
      ref('wpTargetBox').hidden = wpMode !== 'restore';
      const body = ref('wpBody');
      const plan = currentPlan();
      if (!plan) { body.innerHTML = '<div class="list-empty">Plan için klavyedeki durumu seçin: önce "Klavyeden oku" ya da kayıtlı bir yedek.</div>'; return; }
      if (!plan.diff.length) { body.innerHTML = '<div class="list-empty">Fark yok: klavyeye yazılacak bir değişiklik olmazdı.</div>'; return; }
      body.innerHTML = `
        <table class="tbl wp-tbl">
          <thead><tr><th>Bayt</th><th>Alan</th><th>Klavyede</th><th></th><th>Yazılacak</th></tr></thead>
          <tbody>${planRows(plan).map((r) => `
            <tr><td class="mono">${esc(r.at)}</td><td>${esc(r.name)}</td>
            <td>${r.before}</td><td class="muted">→</td><td><b>${r.after}</b></td></tr>`).join('')}
          </tbody>
        </table>
        <p class="hint">${plan.diff.length} bayt değişirdi. Gönderim sırası: başla (01) → ayar yaz (06) ×2 → bitir (02).</p>`;
    }
    /** Fark satırlarını okunur hâle getirir: renk (3 bayt) ve uyku süresi (2 bayt) tek satır. */
    function planRows({ base, target, diff }) {
      const rows = [];
      const offs = new Set(diff.map((d) => d.offset));
      const sw = (c) => `<span class="sw" style="background:${c}"></span><span class="mono">${c}</span>`;
      const rgb = (b) => `#${[6, 7, 8].map((i) => b[i].toString(16).padStart(2, '0')).join('')}`;
      const sleep = (b) => { const v = b[0x0d] | (b[0x0e] << 8); return v === 0xffff ? 'Kapalı' : v === 0 ? 'ayarsız (0)' : ({ 60: '1 dk', 180: '3 dk', 300: '5 dk', 600: '10 dk', 1800: '30 dk' })[v] || `${v} sn`; };
      for (const d of diff) {
        if (d.offset >= 6 && d.offset <= 8) {
          if (d.offset === Math.min(...[6, 7, 8].filter((o) => offs.has(o)))) rows.push({ at: '0x06–08', name: 'Renk', before: sw(rgb(base)), after: sw(rgb(target)) });
          continue;
        }
        if (d.offset === 0x0d || d.offset === 0x0e) {
          if (d.offset === (offs.has(0x0d) ? 0x0d : 0x0e)) rows.push({ at: '0x0D–0E', name: 'Uyku süresi', before: esc(sleep(base)), after: esc(sleep(target)) });
          continue;
        }
        rows.push({ at: `0x${d.offset.toString(16).padStart(2, '0')}`, name: d.name, before: esc(fmtValue(d.offset, d.before)), after: esc(fmtValue(d.offset, d.after)) });
      }
      return rows;
    }
    async function loadBackups() {
      try { backups = await call(api.device.listBackups(), { quiet: true }) || []; } catch { backups = []; }
      if (!alive) return;
      renderBaseOptions();
      renderPlan();
    }
    const wired = () => !!store.scan?.modes?.includes('usb');
    function renderWriteState() {
      const btn = ref('wpWriteBtn'); if (!btn) return;
      const w = wired();
      btn.disabled = !w || !currentPlan()?.diff.length;
      btn.title = w ? '' : 'Klavyeye yazmak için kabloyla bağlayın (2.4G üzerinden yazma kapalı)';
      ref('wpState').innerHTML = w ? `${icon('usb')}kablolu` : `${icon('lock')}kablo gerekir`;
    }
    async function doWrite(btn) {
      const plan = currentPlan();
      if (!plan?.diff.length) return;
      const restoring = wpMode === 'restore';
      const ok = await confirmBox('Klavyeye yaz', `${planRows(plan).length} ayar klavyeye yazılacak${restoring ? ' (seçili yedekten)' : ''}. Önce mevcut ayarların yedeği alınır, sonra geri okunup doğrulanır.`, 'Yaz');
      if (!ok) return;
      btn.disabled = true;
      try {
        const res = restoring
          ? await call(api.device.restoreBackup(backupOf(ref('wpTarget').value)?.file))
          : await call(api.device.writeSettings({ lighting: store.profile.lighting, settings: store.profile.settings }));
        toast(res.changed ? 'Klavyeye yazıldı ve doğrulandı' : 'Klavyedeki ayarlar zaten aynı', 'ok');
        lastParams = await call(api.device.readParams(), { quiet: true }).catch(() => lastParams);
        if (!alive) return;
        renderParams(); renderBaseOptions(); ref('wpBase').value = 'last'; renderPlan(); loadBackups();
      } catch { /* bildirim call() içinde */ }
      finally { if (alive) renderWriteState(); }
    }

    async function showPackets() {
      const plan = currentPlan();
      if (!plan) { toast('Önce bir temel durum seçin', 'info'); return; }
      const rows = describePackets(planBlockWrite(plan.target));
      const body = h(`<div class="desc">
        <div class="desc-meta">Bu paketler <b>gönderilmez</b>; yalnızca inceleme içindir.</div>
        <pre class="desc-pre hex">${esc(rows.map((r) => `${r.name.padEnd(9)} ${r.head}${r.data ? `\n          ${r.data}` : ''}`).join('\n'))}</pre>
      </div>`);
      await modal({ title: 'Yazma paketleri (gönderilmez)', body, buttons: [{ label: 'Kapat', kind: 'primary', value: true }], onOpen: (c) => c.closest('.modal').classList.add('pg-device-modal') });
    }
    ref('wpBase').addEventListener('change', renderPlan);
    ref('wpTarget').addEventListener('change', renderPlan);

    // ---- Günlük ----
    const logEl = ref('log');
    let logCount = 0;
    const row = (e) => {
      const el = document.createElement('div');
      el.className = `ln ${e.dir === 'in' ? 'in' : 'out'}`;
      el.innerHTML = `<span class="t">${formatTime(e.time, true)}</span><span class="d">${e.dir === 'in' ? '◄' : '►'}</span><span class="x">${esc(e.text)}</span>${e.bytes ? `<span class="b">${e.bytes} B</span>` : ''}`;
      return el;
    };
    const updateCount = () => {
      ref('logCount').textContent = `${logCount} kayıt`;
      if (!logCount && !$('.ln, .empty', logEl)) logEl.innerHTML = '<div class="empty">&gt; günlük boş_</div>';
    };
    const addLog = (entries) => {
      if (!entries.length) return;
      const nearBottom = logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight < 30;
      $('.empty', logEl)?.remove();
      const frag = document.createDocumentFragment();
      for (const e of entries.slice(-MAX_LOG)) frag.appendChild(row(e));
      logEl.appendChild(frag);
      while (logEl.childElementCount > MAX_LOG) logEl.firstElementChild.remove();
      logCount = logEl.childElementCount;
      updateCount();
      if (nearBottom) logEl.scrollTop = logEl.scrollHeight;
    };
    updateCount();
    const offLog = api.device.onLog((e) => { if (alive) addLog([e]); });
    call(api.device.log(), { quiet: true }).then((list) => {
      if (!alive || !Array.isArray(list)) return;
      addLog(list);
      logEl.scrollTop = logEl.scrollHeight;
    }).catch(() => {});

    // ---- Olaylar ----
    grid.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.act;
      if (act === 'scan') doScan(btn);
      else if (act === 'desc') {
        const d = store.scan?.interfaces?.[+btn.dataset.i];
        if (d) showDescriptor(d, btn);
      } else if (act === 'clear') { logEl.innerHTML = ''; logCount = 0; updateCount(); }
      else if (act === 'doc') call(api.app.openExternalDocs(btn.dataset.doc)).catch(() => {});
      else if (act === 'readParams') doReadParams(btn);
      else if (act === 'applyParams') applyParams();
      else if (act === 'newFromParams') newFromParams(btn);
      else if (act === 'wpPackets') showPackets();
      else if (act === 'wpWrite') doWrite(btn);
    });

    const unsub = store.subscribe((what) => {
      if (!alive) return;
      if (what === 'device' || what === 'all' || what === 'switched') renderDevice();
      if (what === 'scan' || what === 'all' || what === 'switched') { renderScan(); renderWriteState(); }
      if (['lighting', 'settings', 'all', 'switched'].includes(what) && wpMode === 'profile') renderPlan();
    });

    renderDevice();
    renderScan();
    renderParams();
    renderBaseOptions();
    renderPlan();
    loadBackups();
    if (!store.device) store.refreshDevice();

    return () => { alive = false; unsub(); try { offLog?.(); } catch { /* yoksay */ } };
  },
};
