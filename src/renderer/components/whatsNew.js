// "Yenilikler" penceresi. Yeni sürüm ilk açıldığında bir kez gösterilir; Hakkında'dan tekrar açılabilir.
import { h, esc, modal } from './ui.js';
import { CHANGELOG } from '../../shared/changelog.js';

export async function showWhatsNew() {
  const body = h(`<div class="whats-new">${CHANGELOG.map((v, i) => `
    <section class="wn-ver ${i ? 'old' : ''}">
      <div class="wn-head"><span class="badge ${i ? '' : 'orange'}">v${esc(v.version)}</span><b>${esc(v.title)}</b><span class="muted">${esc(v.date)}</span></div>
      <ul>${v.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    </section>`).join('')}</div>`);
  await modal({ title: 'Yenilikler', body, buttons: [{ label: 'Tamam', kind: 'primary', value: true }] });
}
