// X68 64 baytlık ayar bloğunun SAF çözümleyicisi (G/Ç yok).
// Blok `05` komutuyla okunur (bkz. docs/PROTOKOL.md §10–11).
//
// Kaynaklar:
//  - Kullanıcının X68'de gözle doğruladıkları (2026-11-18): mod, çok renk, parlaklık, hız,
//    renk (VGN HUB'da ayarlanan #5E01D2 okundu), Win kilidi.
//  - VGN HUB web sürücüsünün (drive.vgnlab.com.cn) bu bloğu okuyan/yazan kodu: bayt haritası,
//    mod numaraları, uyku süresi ve yoklama hızı tabloları. Kod kopyalanmadı, yalnızca anlamlar alındı.
//  - fatihacan1/vgn-x68-custom-firmware (MIT): ekran alanları 0x21 ekran modu (0 masaüstü, 4 özel
//    görüntü), 0x22 kare sayısı, 0x2A–0x2B kare süresi (ms, küçük uçlu).

export const PARAMS_LEN = 64;

export const PARAM_OFFSET = Object.freeze({
  PROFILE: 0x00, MODE: 0x01, BRIGHTNESS: 0x02, SPEED: 0x03, DIRECTION: 0x04, MULTICOLOR: 0x05,
  RGB: 0x06, COLOR_INDEX: 0x09, SLEEP: 0x0d, COLOR_TRIGGER: 0x12, WASD_SWAP: 0x13, KRO: 0x14,
  WIN_LOCK: 0x15, POLLING: 0x16, DEFINE_GROUP: 0x19, SIDE_MODE: 0x1a, MAC_MODE: 0x1b, LIGHT_OFF: 0x1c,
  SIDE_BRIGHTNESS: 0x1d, SIDE_SPEED: 0x1e, SIDE_MULTICOLOR: 0x1f, SIDE_COLOR: 0x20,
  SCREEN_MODE: 0x21, SCREEN_FRAMES: 0x22, SCREEN_PERIOD: 0x2a, // X68'e özgü (açık kaynak X68 projesi)
  CLOCK: 0x23, RTC_FLAG: 0x29,
});

/** X68 ışık modu baytı → kısa Türkçe ad (VGN HUB'daki sırayla aynı numaralar). */
export const MODE_NAMES = Object.freeze({
  0x01: 'Akış (dalga)', 0x02: 'Renkli bulutlar', 0x03: 'Zirve dönüşü', 0x04: 'Işık yargısı', 0x05: 'Nefes',
  0x06: 'Sabit', 0x07: 'Kar adımı (tepkili)', 0x08: 'Dalgacıklar', 0x09: 'Dörtnala', 0x0a: 'Karanlık dalga',
  0x0b: 'Çiçekler', 0x0c: 'Meteor', 0x0d: 'Kanat', 0x0e: 'Nehir akışı', 0x0f: 'Yağmur', 0x10: 'Sol-sağ',
  0x11: 'Birlik', 0x12: 'Hız tutkusu', 0x13: 'Özel (tuş tuş)', 0x14: 'Kapalı',
});

/** Mod baytı → uygulamadaki efekt (yaklaşık). 0x01 ayrıca çok renk bayrağına bakar. */
const MODE_TO_EFFECT = Object.freeze({
  0x04: 'spectrum', 0x05: 'breath', 0x06: 'static', 0x07: 'reactive', 0x08: 'ripple',
  0x0f: 'rain', 0x13: 'custom', 0x14: 'off',
});

/** Bayt 0x16 → Hz (VGN HUB: 0=1000, 1=500, 2=250, 3=125). */
const WIRE_TO_POLLING = Object.freeze({ 0: 1000, 1: 500, 2: 250, 3: 125 });

/** Bayt 0x0D–0x0E (küçük uçlu saniye) → dakika. 0xFFFF = kapalı (VGN HUB tablosu). */
const SLEEP_SECONDS_TO_MIN = Object.freeze({ 0xffff: 0, 60: 1, 180: 3, 300: 5, 600: 10, 1800: 30 });

/** Kullanıcının klavyede gözle doğruladığı alanlar. */
export const USER_VERIFIED = Object.freeze(['modeByte', 'multicolor', 'brightnessLevel', 'speedLevel', 'color', 'winLock']);
/** VGN HUB'ın kendi kodundaki anlamla eşleşen (kullanıcı ayrıca denemedi) alanlar. */
export const HUB_MAPPED = Object.freeze(['direction', 'pollingRate', 'lightOn', 'sleepMinutes', 'nkro', 'wasdSwap', 'macMode']);

const unbcd = (b) => (b >> 4) * 10 + (b & 0x0f);
const hex2 = (n) => n.toString(16).padStart(2, '0');

/**
 * @param {ArrayLike<number>} bytes 64 bayt
 */
export function decodeParams(bytes) {
  const b = Uint8Array.from(bytes);
  if (b.length !== PARAMS_LEN) throw new RangeError(`ayar bloğu ${PARAMS_LEN} bayt olmalı (gelen: ${b.length})`);
  const O = PARAM_OFFSET;
  const modeByte = b[O.MODE];
  const multicolor = b[O.MULTICOLOR] !== 0;
  const lightOn = b[O.LIGHT_OFF] === 0 && modeByte !== 0x14;
  const brightnessLevel = Math.min(b[O.BRIGHTNESS], 4);
  const speedRaw = b[O.SPEED];
  const speedLevel = speedRaw <= 4 ? 4 - speedRaw : null; // kayıttaki değer = 4 − hız
  let effect = MODE_TO_EFFECT[modeByte] ?? null;
  if (modeByte === 0x01) effect = multicolor ? 'rainbow' : 'wave';
  if (!lightOn) effect = 'off';
  const sleepSec = b[O.SLEEP] | (b[O.SLEEP + 1] << 8);
  const c = b.slice(O.CLOCK, O.CLOCK + 6);
  return {
    hex: Array.from(b, hex2).join(''),
    profile: b[O.PROFILE],
    modeByte,
    modeName: MODE_NAMES[modeByte] || `Bilinmeyen (0x${hex2(modeByte)})`,
    effect,
    lightOn,
    multicolor,
    brightnessLevel,
    speedLevel,
    direction: b[O.DIRECTION],
    color: `#${hex2(b[O.RGB])}${hex2(b[O.RGB + 1])}${hex2(b[O.RGB + 2])}`,
    colorIndex: b[O.COLOR_INDEX],
    sleepSeconds: sleepSec,
    sleepMinutes: SLEEP_SECONDS_TO_MIN[sleepSec] ?? null,
    wasdSwap: b[O.WASD_SWAP] !== 0,
    nkro: b[O.KRO] !== 0, // 0 = 6 tuş sınırı (VGN HUB "6 tuşlu rollover'a geç")
    winLock: b[O.WIN_LOCK] !== 0,
    pollingRate: WIRE_TO_POLLING[b[O.POLLING]] ?? null,
    macMode: b[O.MAC_MODE] !== 0,
    sideLight: { mode: b[O.SIDE_MODE], brightness: b[O.SIDE_BRIGHTNESS], speed: b[O.SIDE_SPEED], multicolor: b[O.SIDE_MULTICOLOR] !== 0, colorIndex: b[O.SIDE_COLOR] },
    screen: { mode: b[O.SCREEN_MODE], frames: b[O.SCREEN_FRAMES], periodMs: b[O.SCREEN_PERIOD] | (b[O.SCREEN_PERIOD + 1] << 8) },
    kroFlag: b[O.KRO],
    clock: { second: unbcd(c[0]), minute: unbcd(c[1]), hour: unbcd(c[2]), weekday: unbcd(c[3]), day: unbcd(c[4]), month: unbcd(c[5]) },
    verified: [...USER_VERIFIED],
    hubMapped: [...HUB_MAPPED],
  };
}

/**
 * Çözülmüş bloktan uygulama profiline aktarılabilecek alanlar.
 * Yalnızca karşılığı olan alanlar döner; renk yalnızca tek renkli modlarda aktarılır.
 */
export function paramsToProfilePatch(d) {
  const lighting = {};
  if (d.effect) lighting.effect = d.effect;
  lighting.brightness = d.brightnessLevel * 25;
  if (d.speedLevel != null) lighting.speed = d.speedLevel + 1; // 0..4 → 1..5
  lighting.direction = d.direction ? 'left' : 'right';
  if (!d.multicolor) lighting.color = d.color;
  const settings = { winLock: d.winLock };
  if (d.pollingRate) settings.pollingRate = d.pollingRate;
  if (typeof d.nkro === 'boolean') settings.nkro = d.nkro;
  if (d.sleepMinutes != null) settings.sleepMinutes = d.sleepMinutes;
  return { lighting, settings };
}
