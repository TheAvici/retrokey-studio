// X68 64 baytlık ayar bloğunun SAF çözümleyicisi (G/Ç yok).
// Blok `05` komutuyla okunur (bkz. docs/PROTOKOL.md §10). Düzen AEON Striker kaydıyla
// uyumlu. Kullanıcı X68'de doğruladı (2026-11-18): mod, çok renk, parlaklık, hız, renk (VGN HUB'da
// ayarlanan #5E01D2 okundu), Win kilidi. Yön ve yoklama hızı hâlâ TAHMİNDİR.

export const PARAMS_LEN = 64;

export const PARAM_OFFSET = Object.freeze({
  PROFILE: 0x00, MODE: 0x01, BRIGHTNESS: 0x02, SPEED: 0x03, DIRECTION: 0x04, MULTICOLOR: 0x05,
  RGB: 0x06, KRO: 0x14, WIN_LOCK: 0x15, POLLING: 0x16, CLOCK: 0x23, RTC_FLAG: 0x29,
});

/** Donanım mod baytı → Türkçe ad. */
export const MODE_NAMES = Object.freeze({
  0x01: 'Dalga', 0x02: 'Bulut', 0x03: 'Girdap', 0x04: 'Spektrum', 0x05: 'Nefes', 0x06: 'Sabit',
  0x07: 'Tepki', 0x08: 'Halka', 0x09: 'Geçiş', 0x0a: 'Yıldız', 0x0b: 'Çiçek', 0x0c: 'Yuvarlanma',
  0x0d: 'Dalga çubuğu', 0x0e: 'Çizgi film', 0x0f: 'Yağmur', 0x10: 'Tarama', 0x11: 'Surmount',
  0x12: 'Hız', 0x14: 'Tuş tuş (özel)', 0xfe: 'Bilgisayar kontrollü',
});

/** Donanım mod baytı → uygulamadaki efekt kimliği (yaklaşık eşleşme; dalga ayrıca çok renk bayrağına bakar). */
const MODE_TO_EFFECT = Object.freeze({
  0x03: 'snake', 0x04: 'spectrum', 0x05: 'breath', 0x06: 'static', 0x07: 'reactive', 0x08: 'ripple',
  0x0a: 'stars', 0x0f: 'rain', 0x10: 'scan', 0x14: 'custom',
});

/** Kayıt baytı 0x16 → Hz (Striker donanımında görülen sıra; X68'de DOĞRULANMADI). */
const WIRE_TO_POLLING = Object.freeze({ 0: 1000, 1: 500, 2: 250, 3: 125 });

const unbcd = (b) => (b >> 4) * 10 + (b & 0x0f);
const hex2 = (n) => n.toString(16).padStart(2, '0');

/**
 * @param {ArrayLike<number>} bytes 64 bayt
 * @returns çözülmüş alanlar; `verified` hangi alanların klavyede gözle doğrulandığını söyler
 */
export function decodeParams(bytes) {
  const b = Uint8Array.from(bytes);
  if (b.length !== PARAMS_LEN) throw new RangeError(`ayar bloğu ${PARAMS_LEN} bayt olmalı (gelen: ${b.length})`);
  const O = PARAM_OFFSET;
  const modeByte = b[O.MODE];
  const multicolor = b[O.MULTICOLOR] !== 0;
  const brightnessLevel = Math.min(b[O.BRIGHTNESS], 4);
  const speedRaw = b[O.SPEED];
  const speedLevel = speedRaw <= 4 ? 4 - speedRaw : null; // kayıttaki değer = 4 − hız
  let effect = MODE_TO_EFFECT[modeByte] ?? null;
  if (modeByte === 0x01) effect = multicolor ? 'rainbow' : 'wave';
  const c = b.slice(O.CLOCK, O.CLOCK + 6);
  return {
    hex: Array.from(b, hex2).join(''),
    profile: b[O.PROFILE],
    modeByte,
    modeName: MODE_NAMES[modeByte] || `Bilinmeyen (0x${hex2(modeByte)})`,
    effect,
    multicolor,
    brightnessLevel,
    speedLevel,
    direction: b[O.DIRECTION],
    color: `#${hex2(b[O.RGB])}${hex2(b[O.RGB + 1])}${hex2(b[O.RGB + 2])}`,
    winLock: b[O.WIN_LOCK] !== 0,
    pollingRate: WIRE_TO_POLLING[b[O.POLLING]] ?? null,
    kroFlag: b[O.KRO],
    clock: { second: unbcd(c[0]), minute: unbcd(c[1]), hour: unbcd(c[2]), weekday: unbcd(c[3]), day: unbcd(c[4]), month: unbcd(c[5]) },
    verified: ['modeByte', 'multicolor', 'brightnessLevel', 'speedLevel', 'color', 'winLock'],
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
  return { lighting, settings };
}
