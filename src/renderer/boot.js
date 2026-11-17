// Önyükleyici: Electron dışında açılırsa geliştirme taklidini yükler, sonra uygulamayı başlatır.
if (!window.vgn) await import('./lib/devShim.js');
await import('./app.js');
