// Tuş atamada kullanılabilecek eylemler. Her eylem: {code, label, group}
// HID kullanım kodları (usage) gerçek protokol çözüldüğünde eşlenecek; şimdilik
// yalnızca standart klavye kullanımları için USB HID Usage ID verilmiştir.

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const L = (code, label, group, usage) => ({ code, label, group, usage });

export const ACTIONS = [
  ...letters.map((c, i) => L(`Key${c}`, c, 'Harfler', 0x04 + i)),
  ...'1234567890'.split('').map((d, i) => L(`Digit${d}`, d, 'Rakamlar', 0x1e + i)),
  L('Enter', 'Enter', 'Düzen', 0x28), L('Escape', 'Esc', 'Düzen', 0x29),
  L('Backspace', 'Backspace', 'Düzen', 0x2a), L('Tab', 'Tab', 'Düzen', 0x2b),
  L('Space', 'Boşluk', 'Düzen', 0x2c), L('Minus', '-', 'Semboller', 0x2d),
  L('Equal', '=', 'Semboller', 0x2e), L('BracketLeft', '[', 'Semboller', 0x2f),
  L('BracketRight', ']', 'Semboller', 0x30), L('Backslash', '\\', 'Semboller', 0x31),
  L('Semicolon', ';', 'Semboller', 0x33), L('Quote', "'", 'Semboller', 0x34),
  L('Backquote', '`', 'Semboller', 0x35), L('Comma', ',', 'Semboller', 0x36),
  L('Period', '.', 'Semboller', 0x37), L('Slash', '/', 'Semboller', 0x38),
  L('CapsLock', 'Caps Lock', 'Düzen', 0x39),
  ...Array.from({ length: 12 }, (_, i) => L(`F${i + 1}`, `F${i + 1}`, 'F Tuşları', 0x3a + i)),
  L('PrintScreen', 'PrtSc', 'Düzen', 0x46), L('ScrollLock', 'ScrLk', 'Düzen', 0x47),
  L('Pause', 'Pause', 'Düzen', 0x48), L('Insert', 'Insert', 'Gezinme', 0x49),
  L('Home', 'Home', 'Gezinme', 0x4a), L('PageUp', 'PgUp', 'Gezinme', 0x4b),
  L('Delete', 'Delete', 'Gezinme', 0x4c), L('End', 'End', 'Gezinme', 0x4d),
  L('PageDown', 'PgDn', 'Gezinme', 0x4e), L('ArrowRight', '→', 'Gezinme', 0x4f),
  L('ArrowLeft', '←', 'Gezinme', 0x50), L('ArrowDown', '↓', 'Gezinme', 0x51),
  L('ArrowUp', '↑', 'Gezinme', 0x52), L('ContextMenu', 'Menü', 'Düzen', 0x65),
  L('ControlLeft', 'Sol Ctrl', 'Değiştiriciler', 0xe0), L('ShiftLeft', 'Sol Shift', 'Değiştiriciler', 0xe1),
  L('AltLeft', 'Sol Alt', 'Değiştiriciler', 0xe2), L('MetaLeft', 'Sol Win', 'Değiştiriciler', 0xe3),
  L('ControlRight', 'Sağ Ctrl', 'Değiştiriciler', 0xe4), L('ShiftRight', 'Sağ Shift', 'Değiştiriciler', 0xe5),
  L('AltRight', 'Sağ Alt', 'Değiştiriciler', 0xe6), L('MetaRight', 'Sağ Win', 'Değiştiriciler', 0xe7),
  L('Fn', 'Fn', 'Özel'),
  // Medya (Consumer page)
  L('MediaPlayPause', 'Oynat/Duraklat', 'Medya'), L('MediaNext', 'Sonraki', 'Medya'),
  L('MediaPrev', 'Önceki', 'Medya'), L('MediaStop', 'Durdur', 'Medya'),
  L('VolumeUp', 'Ses +', 'Medya'), L('VolumeDown', 'Ses −', 'Medya'), L('VolumeMute', 'Sessiz', 'Medya'),
  L('LaunchCalc', 'Hesap Makinesi', 'Medya'), L('LaunchMail', 'E-posta', 'Medya'),
  L('LaunchBrowser', 'Tarayıcı', 'Medya'), L('MyComputer', 'Bilgisayarım', 'Medya'),
  // Fare
  L('MouseLeft', 'Fare Sol', 'Fare'), L('MouseRight', 'Fare Sağ', 'Fare'), L('MouseMiddle', 'Fare Orta', 'Fare'),
  L('MouseBack', 'Fare Geri', 'Fare'), L('MouseForward', 'Fare İleri', 'Fare'),
  // Klavye işlevleri
  L('WinLock', 'Win Kilidi', 'Klavye'), L('BrightnessUp', 'Parlaklık +', 'Klavye'),
  L('BrightnessDown', 'Parlaklık −', 'Klavye'), L('EffectSpeedUp', 'Efekt Hızı +', 'Klavye'),
  L('EffectSpeedDown', 'Efekt Hızı −', 'Klavye'), L('NextEffect', 'Sonraki Efekt', 'Klavye'), L('NextColor', 'Renk Değiştir', 'Klavye'),
  L('ToggleLight', 'Işık Aç/Kapa', 'Klavye'), L('NextDisplayMode', 'Sonraki Ekran', 'Klavye'), L('PrevDisplayMode', 'Önceki Ekran', 'Klavye'),
  L('ModeUSB', 'Kablolu Mod', 'Klavye'), L('Mode24G', '2.4G Mod', 'Klavye'),
  L('ModeBT1', 'Bluetooth 1', 'Klavye'), L('ModeBT2', 'Bluetooth 2', 'Klavye'), L('ModeBT3', 'Bluetooth 3', 'Klavye'),
  L('BatteryCheck', 'Pil Göster', 'Klavye'),
  L('Disabled', 'Devre dışı', 'Özel'),
];

export const ACTION_BY_CODE = Object.fromEntries(ACTIONS.map((a) => [a.code, a]));
export const ACTION_GROUPS = [...new Set(ACTIONS.map((a) => a.group))];

/** Makro eylemi kodu "Macro:<id>" biçimindedir. */
export const isMacroAction = (code) => typeof code === 'string' && code.startsWith('Macro:');
export const macroAction = (id) => `Macro:${id}`;

export function actionLabel(code, macros = []) {
  if (!code) return '';
  if (isMacroAction(code)) {
    const id = code.slice(6);
    const m = macros.find((x) => x.id === id);
    return m ? `Makro: ${m.name}` : 'Makro (silinmiş)';
  }
  return ACTION_BY_CODE[code]?.label ?? code;
}

export function isValidAction(code, macros = []) {
  if (isMacroAction(code)) return macros.some((m) => m.id === code.slice(6));
  return typeof code === 'string' && Object.hasOwn(ACTION_BY_CODE, code);
}
