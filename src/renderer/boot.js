// Önyükleyici: Electron dışında açılırsa geliştirme taklidini yükler, sonra uygulamayı başlatır.
window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => window.__errors.push(String(e.reason?.message || e.reason)));
if (!window.vgn) await import('./lib/devShim.js');
await import('./app.js');
