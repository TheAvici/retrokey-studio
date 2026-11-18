// Önyükleyici: hataları toplar; yalnızca düz tarayıcıda (http) geliştirme taklidini yükler.
window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => window.__errors.push(String(e.reason?.message || e.reason)));

if (!window.vgn) {
  if (location.protocol.startsWith('http')) {
    await import('./lib/devShim.js');
  } else {
    // Electron içinde preload yüklenmediyse sahte API'ye düşmek hatayı gizler: açıkça göster.
    window.__errors.push('preload yüklenemedi (window.vgn yok)');
    document.body.innerHTML = '<div style="padding:40px;font-family:sans-serif"><h2>Başlatma hatası</h2><p>Uygulamanın iç köprüsü (preload) yüklenemedi. Lütfen uygulamayı yeniden kurun.</p></div>';
    throw new Error('preload yüklenemedi');
  }
}
await import('./app.js');
