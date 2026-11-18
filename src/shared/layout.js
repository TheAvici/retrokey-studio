// VGN X68 tuş düzeni (68 tuş). Konumlar "u" biriminde (1u = standart tuş).
// Geometri X68 ürün fotoğrafından çıkarıldı (2026-11-18): 15u ana blok, sağda 2×2 tuş grubu
// (satır 0–1), Enter'ın sağında tuş yok (rozet alanı), ok tuşları ana bloktan ayrık.
// Sağ üst 2×2 grup: Insert / PgUp, Delete / PgDn (beyaz X68 fotoğrafındaki etiketler).
// Enter'ın sağında tuş yok: klavyenin 1.06" ekranı orada (SCREEN_SLOT).
// Ekran (display) sağ üstte ayrı bir modül olarak çizilir.

/** @typedef {{id:string,label:string,sub?:string,x:number,y:number,w:number,h?:number,code:string,kind:'alpha'|'mod'|'accent',tone?:string}} KeyDef */

// Boşluk: ['_', '', genişlik]. tone: tuşun renk rolü (esc, enter, hot, nav, arrow, bslash); her tema kendi rengini verir.
const GAP = (w) => ['_', '', w];
const rows = [
  // [id, label, width, code, kind, sub, tone]
  [
    ['esc', 'Esc', 1, 'Escape', 'accent', '', 'esc'],
    ['1', '1', 1, 'Digit1', 'alpha', '!'], ['2', '2', 1, 'Digit2', 'alpha', '@'],
    ['3', '3', 1, 'Digit3', 'alpha', '#'], ['4', '4', 1, 'Digit4', 'alpha', '$'],
    ['5', '5', 1, 'Digit5', 'alpha', '%'], ['6', '6', 1, 'Digit6', 'alpha', '^'],
    ['7', '7', 1, 'Digit7', 'alpha', '&'], ['8', '8', 1, 'Digit8', 'alpha', '*'],
    ['9', '9', 1, 'Digit9', 'alpha', '('], ['0', '0', 1, 'Digit0', 'alpha', ')'],
    ['minus', '-', 1, 'Minus', 'alpha', '_'], ['equal', '=', 1, 'Equal', 'alpha', '+'],
    ['bksp', 'Backspace', 2, 'Backspace', 'mod', '', 'hot'],
    GAP(0.25),
    ['ins', 'Insert', 1, 'Insert', 'mod', '', 'nav'],
    ['pgup', 'PgUp', 1, 'PageUp', 'mod', '', 'nav'],
  ],
  [
    ['tab', 'Tab', 1.5, 'Tab', 'mod'],
    ['q', 'Q', 1, 'KeyQ', 'alpha'], ['w', 'W', 1, 'KeyW', 'alpha'], ['e', 'E', 1, 'KeyE', 'alpha'],
    ['r', 'R', 1, 'KeyR', 'alpha'], ['t', 'T', 1, 'KeyT', 'alpha'], ['y', 'Y', 1, 'KeyY', 'alpha'],
    ['u', 'U', 1, 'KeyU', 'alpha'], ['i', 'I', 1, 'KeyI', 'alpha'], ['o', 'O', 1, 'KeyO', 'alpha'],
    ['p', 'P', 1, 'KeyP', 'alpha'], ['lbr', '[', 1, 'BracketLeft', 'alpha', '{'],
    ['rbr', ']', 1, 'BracketRight', 'alpha', '}'], ['bslash', '\\', 1.5, 'Backslash', 'mod', '|', 'bslash'],
    GAP(0.25),
    ['del', 'Delete', 1, 'Delete', 'mod', '', 'nav'],
    ['pgdn', 'PgDn', 1, 'PageDown', 'mod', '', 'nav'],
  ],
  [
    ['caps', 'Caps', 1.75, 'CapsLock', 'mod'],
    ['a', 'A', 1, 'KeyA', 'alpha'], ['s', 'S', 1, 'KeyS', 'alpha'], ['d', 'D', 1, 'KeyD', 'alpha'],
    ['f', 'F', 1, 'KeyF', 'alpha'], ['g', 'G', 1, 'KeyG', 'alpha'], ['h', 'H', 1, 'KeyH', 'alpha'],
    ['j', 'J', 1, 'KeyJ', 'alpha'], ['k', 'K', 1, 'KeyK', 'alpha'], ['l', 'L', 1, 'KeyL', 'alpha'],
    ['semi', ';', 1, 'Semicolon', 'alpha', ':'], ['quote', "'", 1, 'Quote', 'alpha', '"'],
    ['enter', 'Enter', 2.25, 'Enter', 'accent', '', 'enter'],
  ],
  [
    ['lshift', 'Shift', 2.25, 'ShiftLeft', 'mod'],
    ['z', 'Z', 1, 'KeyZ', 'alpha'], ['x', 'X', 1, 'KeyX', 'alpha'], ['c', 'C', 1, 'KeyC', 'alpha'],
    ['v', 'V', 1, 'KeyV', 'alpha'], ['b', 'B', 1, 'KeyB', 'alpha'], ['n', 'N', 1, 'KeyN', 'alpha'],
    ['m', 'M', 1, 'KeyM', 'alpha'], ['comma', ',', 1, 'Comma', 'alpha', '<'],
    ['period', '.', 1, 'Period', 'alpha', '>'], ['slash', '/', 1, 'Slash', 'alpha', '?'],
    ['rshift', 'Shift', 2.75, 'ShiftRight', 'mod', '', 'hot'],
    GAP(0.25),
    ['up', '↑', 1, 'ArrowUp', 'mod', '', 'arrow'],
  ],
  [
    ['lctrl', 'Ctrl', 1.25, 'ControlLeft', 'mod'],
    ['lwin', 'Win', 1.25, 'MetaLeft', 'mod'],
    ['lalt', 'Alt', 1.25, 'AltLeft', 'mod'],
    ['space', '', 6.25, 'Space', 'alpha'],
    ['ralt', 'Alt', 1.25, 'AltRight', 'mod', '', 'hot'],
    ['fn', 'Fn', 1.25, 'Fn', 'accent', '', 'hot'],
    ['rctrl', 'Ctrl', 1.25, 'ControlRight', 'mod', '', 'hot'],
    GAP(0.5),
    ['left', '←', 1, 'ArrowLeft', 'mod', '', 'arrow'],
    ['down', '↓', 1, 'ArrowDown', 'mod', '', 'arrow'],
    ['right', '→', 1, 'ArrowRight', 'mod', '', 'arrow'],
  ],
];

/** Enter'ın sağındaki tuşsuz alan: klavyenin ekranı burada (160×96, 5:3). */
export const SCREEN_SLOT = { x: 15.25, y: 2, w: 2 };

/** @type {KeyDef[]} */
export const KEYS = [];
rows.forEach((row, y) => {
  let x = 0;
  for (const [id, label, w, code, kind, sub, tone] of row) {
    if (id !== '_') KEYS.push({ id, label, sub: sub || undefined, x, y, w, h: 1, code, kind, tone, index: KEYS.length });
    x += w;
  }
});

// Ok tuşları gerçek klavyede ana bloğa göre biraz aşağıda durur (yalnızca çizim; satır bilgisi değişmez)
for (const k of KEYS) if (['up', 'left', 'down', 'right'].includes(k.id)) k.dy = 0.25;

export const KEY_COUNT = KEYS.length; // 68
export const LAYOUT_WIDTH = Math.max(...KEYS.map((k) => k.x + k.w)); // 17.25u
export const LAYOUT_HEIGHT = rows.length; // 5u
/** Çizim yüksekliği (aşağı kaydırılmış ok tuşları dahil). */
export const DRAW_HEIGHT = Math.max(...KEYS.map((k) => k.y + (k.dy || 0) + 1)); // 5.25u
export const KEY_BY_ID = Object.fromEntries(KEYS.map((k) => [k.id, k]));
export const KEY_BY_CODE = Object.fromEntries(KEYS.map((k) => [k.code, k]));

/**
 * Varsayılan Fn katmanı — kullanıcı gerçek X68'de denedi (2026-11-19), bayt değişimleri okumayla doğrulandı:
 *  Fn + ↑/↓ parlaklık (0x02), Fn + ←/→ hız (0x03; → daha hızlı), Fn + Insert sonraki ışık modu (0x01, sayı sırasıyla),
 *  Fn + Boşluk renk döngüsü (0x06–0x08; döngüde gökkuşağı = 0x05), Fn + Delete ışıkları tamamen kapatır/açar
 *  (ayar bloğunda iz bırakmıyor), Fn + PgUp/PgDn ekran görüntüleri arasında geçiş (tarih-saat, logo...),
 *  Fn + \ hiçbir şey yapmıyor. Fn + sayı satırı F1–F12 ve Fn + Win Win kilidi kullanıcının bilgisi.
 */
export const DEFAULT_FN_LAYER = {
  '1': 'F1', '2': 'F2', '3': 'F3', '4': 'F4', '5': 'F5', '6': 'F6',
  '7': 'F7', '8': 'F8', '9': 'F9', '0': 'F10', minus: 'F11', equal: 'F12',
  lwin: 'WinLock',
  up: 'BrightnessUp', down: 'BrightnessDown', left: 'EffectSpeedDown', right: 'EffectSpeedUp',
  ins: 'NextEffect', del: 'ToggleLight', space: 'NextColor',
  pgup: 'NextDisplayMode', pgdn: 'PrevDisplayMode',
};
