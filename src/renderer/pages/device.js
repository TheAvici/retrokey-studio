// Cihaz sayfası: etkin (sahte) cihaz, gerçek klavyenin salt-okunur algılanması,
// HID tanımlayıcısı okuma ve cihaz komut günlüğü.
import { $, h, esc, icon, call, toast, modal, segmented } from '../components/ui.js';
import { hex, hexDump, shortenPath, formatTime } from '../lib/pageHelpers.js';

const CONN = { usb: 'Kablolu (USB)', '2.4g': '2.4 GHz alıcı', bt: 'Bluetooth' };
const MODE_NAME = { usb: 'Kablolu', '2.4g': '2.4G alıcı' };
const MAX_LOG = 200;

export default {
  id: 'device', stage: 'compact', title: 'Cihaz', short: 'Cihaz', icon: 'device', subtitle: 'Bağlantı, pil ve donanım bilgisi',

  async mount(root, ctx) {
    const { store, api } = ctx;
    let alive = true;

    root.appendChild(h(`
      <div class="page-grid pg-device">
        <div class="card span-5">
          <h2>Etkin cihaz <span class="right" data-ref="kind"></span></h2>
          <div data-ref="dev"></div>
          <div class="mock-ctl" data-ref="mockCtl" hidden>
            <label class="label">Bağlantı modu (sahte cihaz)</label>
            <div data-ref="conn"></div>
            <p class="hint">Sahte cihazda bağlantı türünü değiştirerek arayüzün kablosuz durumdaki davranışını deneyebilirsiniz.</p>
          </div>
        </div>

        <div class="card span-7">
          <h2>Gerçek klavye algılama <span class="right"><button class="btn sm" data-act="scan">${icon('refresh')}<span>Yeniden tara</span></button></span></h2>
          <div class="scan-sum" data-ref="scanSum"></div>
          <div class="tbl-wrap" data-ref="tblWrap"></div>
          <div class="ro-note">
            ${icon('lock')}
            <div><b>Salt-okunur.</b> Gerçek klavye yalnızca listelenir ve HID tanımlayıcısı okunur; klavyeye hiçbir veri gönderilmez.
            Yazma, protokol doğrulanana ve sizin açık onayınız alınana kadar kilitlidir.</div>
          </div>
          <div class="row docs">
            <button class="btn sm ghost" data-act="doc" data-doc="arastirma">${icon('device')}<span>Araştırma notları</span></button>
            <button class="btn sm ghost" data-act="doc" data-doc="protokol">${icon('layers')}<span>Protokol belgesi</span></button>
          </div>
        </div>

        <div class="card span-12">
          <h2>Komut günlüğü <span class="right"><span class="muted" data-ref="logCount"></span>
            <button class="btn sm" data-act="clear">${icon('trash')}<span>Temizle</span></button></span></h2>
          <div class="log lcd" data-ref="log" role="log" aria-live="off"></div>
          <p class="hint">Sahte cihaza gönderilen komutlar. Temizle yalnızca bu görünümü boşaltır.</p>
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
        ref('kind').innerHTML = '<span class="badge red">YOK</span>';
        box.innerHTML = '<div class="list-empty">Cihaz bilgisi alınamadı.</div>';
        ref('mockCtl').hidden = true;
        return;
      }
      const mock = d.kind === 'mock';
      ref('kind').innerHTML = mock ? '<span class="badge orange">SAHTE CİHAZ</span>' : '<span class="badge teal">GERÇEK · SALT-OKUNUR</span>';
      const b = d.battery;
      const lvl = b?.level ?? null;
      const battery = lvl == null ? '<span class="muted">bilinmiyor</span>'
        : `<span class="batt"><span class="cell"><span class="fill ${lvl <= 20 ? 'low' : ''}" style="width:${lvl}%"></span></span><span class="mono">${lvl}%</span>${b.charging ? '<span class="badge green">ŞARJ</span>' : ''}</span>`;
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
          <dt>Yazma</dt><dd>${d.writable ? (mock ? 'Açık (yalnızca bellekte)' : 'Açık') : '<span class="badge">KİLİTLİ</span>'}</dd>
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
          <span class="big">${s.found ? 'X68 BULUNDU' : 'X68 BULUNAMADI'}</span>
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
    });

    const unsub = store.subscribe((what) => {
      if (!alive) return;
      if (what === 'device' || what === 'all' || what === 'switched') renderDevice();
      if (what === 'scan' || what === 'all' || what === 'switched') renderScan();
    });

    renderDevice();
    renderScan();
    if (!store.device) store.refreshDevice();

    return () => { alive = false; unsub(); try { offLog?.(); } catch { /* yoksay */ } };
  },
};
