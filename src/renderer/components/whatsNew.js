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

/** İlk açılış: uygulamanın ne yaptığını ve güvenli modu kısaca anlatır. */
export async function showWelcome() {
  const body = h(`<div class="welcome">
    <p class="wl-lead">RetroKey Studio, VGN X68 için resmi olmayan bir ayar uygulamasıdır.</p>
    <ol>
      <li><b>Güvenli mod:</b> Klavyeye yalnızca ışık ve klavye ayarları yazılır; yalnızca kablo bağlıyken, önce yedek alınıp
        sonra doğrulanarak. Tuş atama, makro ve ekran şimdilik yalnızca uygulamada denenir; firmware'e hiç dokunulmaz.</li>
      <li><b>Klavyeni tanıt:</b> Cihaz sayfasında <b>Klavyeden oku</b> ile ışık ayarlarını ve pili gör, istersen yeni profil olarak kaydet.</li>
      <li><b>Görünüm:</b> Ayar → Tema'dan klavyenin renk düzenini seç: Retro (krem) ya da Back in the Game (mor).</li>
      <li><b>Tepside çalışır:</b> Pencereyi kapatınca uygulama saatin yanındaki tepsiye iner; çıkmak için sağ tık → Çıkış.</li>
    </ol>
  </div>`);
  await modal({ title: 'Hoş geldin', body, buttons: [{ label: 'Başla', kind: 'primary', value: true }] });
}
