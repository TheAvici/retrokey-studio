// Sistem tepsisi simgesi: pencere kapatılınca uygulama tepside çalışmaya devam eder.
import { Tray, Menu, nativeImage } from 'electron';

/**
 * @param {{iconPath:string, onShow:()=>void, onQuit:()=>void}} opts
 * @returns {Tray}
 */
export function createTray({ iconPath, onShow, onQuit }) {
  const img = nativeImage.createFromPath(iconPath);
  const tray = new Tray(img.isEmpty() ? img : img.resize({ width: 16, height: 16, quality: 'best' }));
  tray.setToolTip('RetroKey Studio');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'RetroKey Studio\'yu aç', click: onShow },
    { type: 'separator' },
    { label: 'Çıkış', click: onQuit },
  ]));
  tray.on('click', onShow);
  tray.on('double-click', onShow);
  return tray;
}
