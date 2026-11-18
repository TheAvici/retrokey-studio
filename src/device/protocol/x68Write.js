// X68 64 baytlık ayar bloğunu DÜZENLEYEN saf fonksiyonlar + yazma paketi PLANI.
// =============================================================================
//  HİÇBİR ŞEY GÖNDERMEZ. Bu dosyada G/Ç yok. Üretilen paketler yalnızca ekranda gösterilir.
//  Gerçek gönderme realDevice.js'te WriteBlockedError ile kilitlidir ve kullanıcının
//  açık onayı olmadan açılmaz (CLAUDE.md, kural 1–2).
// =============================================================================
//
// Kural: Her zaman klavyeden OKUNAN bloğu temel al, yalnızca değişecek alanları değiştir,
// bilinmeyen baytları (yan ışık, saat, ekran, ...) olduğu gibi koru.
// Yazma sırası (X68Saat ve VGN HUB ile aynı): 01 BEGIN, 06 × 2 (56 + 8 bayt), 02 END.
import { buildWriteChunks, wrapSession, CMD } from './evision.js';
import { PARAMS_LEN, PARAM_OFFSET as O } from './x68Params.js';
import { EFFECT_BY_ID, hexToRgb } from '../../shared/effects.js';

const POLL_TO_WIRE = { 1000: 0, 500: 1, 250: 2, 125: 3 };
const SLEEP_MIN_TO_SEC = { 0: 0xffff, 1: 60, 3: 180, 5: 300, 10: 600, 30: 1800 };

/** Bayt → okunur alan adı (fark tablosu için). */
export const FIELD_NAMES = Object.freeze({
  [O.MODE]: 'Işık modu', [O.BRIGHTNESS]: 'Parlaklık', [O.SPEED]: 'Hız', [O.DIRECTION]: 'Yön',
  [O.MULTICOLOR]: 'Renkli mod', [O.RGB]: 'Renk (R)', [O.RGB + 1]: 'Renk (G)', [O.RGB + 2]: 'Renk (B)',
  [O.SLEEP]: 'Uyku (düşük bayt)', [O.SLEEP + 1]: 'Uyku (yüksek bayt)', [O.KRO]: 'Tuş geçişi',
  [O.WIN_LOCK]: 'Win kilidi', [O.POLLING]: 'Yoklama hızı', [O.LIGHT_OFF]: 'Işıklar kapalı bayrağı',
  0x23: 'Saat (saniye)', 0x24: 'Saat (dakika)', 0x25: 'Saat (saat)', 0x26: 'Saat (gün kodu)', 0x27: 'Saat (gün)', 0x28: 'Saat (ay)',
});

const toBlock = (b) => {
  const u = Uint8Array.from(b);
  if (u.length !== PARAMS_LEN) throw new RangeError(`ayar bloğu ${PARAMS_LEN} bayt olmalı`);
  return u;
};

/**
 * Profilin ışık ayarlarını okunan bloğa uygular (yeni blok döner; girdi değişmez).
 * Tuş tuş renkler (özel mod) ayrı bir tablodur, burada yalnızca modu seçilir.
 */
export function applyLighting(block, lighting) {
  const b = toBlock(block);
  const e = EFFECT_BY_ID[lighting.effect];
  if (!e) throw new Error(`bilinmeyen efekt: ${lighting.effect}`);
  if (e.id === 'off') {
    // Işıklar zaten "kapalı" bayrağıyla kapalıysa kayıtlı modu silme (geri açınca aynı efekt dönsün)
    if (!b[O.LIGHT_OFF]) b[O.MODE] = e.mode;
  } else {
    b[O.MODE] = e.mode;
    b[O.LIGHT_OFF] = 0; // efekt seçildiyse ışıklar açık
  }
  if (e.brightness) b[O.BRIGHTNESS] = Math.max(0, Math.min(4, Math.round((lighting.brightness ?? 100) / 25)));
  if (e.speed) b[O.SPEED] = 4 - Math.max(0, Math.min(4, (lighting.speed ?? 3) - 1)); // kayıt = 4 − hız
  if (e.direction) b[O.DIRECTION] = lighting.direction === 'left' ? 1 : 0;
  const multi = e.multicolor && !!lighting.multicolor;
  if (e.multicolor) b[O.MULTICOLOR] = multi ? (b[O.MULTICOLOR] || 1) : 0; // açıksa mevcut değeri koru
  if (e.color && !multi) {
    const [r, g, bl] = hexToRgb(lighting.color);
    b[O.RGB] = r; b[O.RGB + 1] = g; b[O.RGB + 2] = bl;
  }
  return b;
}

/** Profilin klavye ayarlarını (Win kilidi, yoklama, tuş geçişi, uyku) bloğa uygular. */
export function applySettings(block, settings) {
  const b = toBlock(block);
  if (typeof settings.winLock === 'boolean') b[O.WIN_LOCK] = settings.winLock ? (b[O.WIN_LOCK] || 1) : 0;
  if (Object.hasOwn(POLL_TO_WIRE, settings.pollingRate)) b[O.POLLING] = POLL_TO_WIRE[settings.pollingRate];
  // 0 = 6 tuş sınırı; tüm tuşlar için okunan değer 0xFF idi (değişmiyorsa mevcut değer korunur)
  if (typeof settings.nkro === 'boolean') b[O.KRO] = settings.nkro ? (b[O.KRO] || 0xff) : 0;
  // Uyku: klavyede bu baytlar hiç ayarlanmamışsa (00 00) X68 bu alanı kullanmıyor olabilir; dokunma.
  const sleepNow = b[O.SLEEP] | (b[O.SLEEP + 1] << 8);
  if (sleepNow !== 0 && Object.hasOwn(SLEEP_MIN_TO_SEC, settings.sleepMinutes)) {
    const sec = SLEEP_MIN_TO_SEC[settings.sleepMinutes];
    b[O.SLEEP] = sec & 0xff; b[O.SLEEP + 1] = sec >> 8;
  }
  return b;
}

const bcd = (n) => ((Math.floor(n / 10) << 4) | (n % 10)) & 0xff;
/**
 * Saat alanları (0x23–0x28, BCD): saniye, dakika, saat, haftanın günü (Pazar = 0), gün, ay.
 * X68Saat ve açık kaynak X68 projesiyle aynı; firmware RTC'yi yalnızca saniye ya da dakika değişince günceller.
 */
export function applyClock(block, date = new Date()) {
  const b = toBlock(block);
  b.set([bcd(date.getSeconds()), bcd(date.getMinutes()), bcd(date.getHours()), bcd(date.getDay()), bcd(date.getDate()), bcd(date.getMonth() + 1)], 0x23);
  return b;
}

/** Profilin tamamı (ışık + ayarlar) → yeni blok. */
export function applyProfile(block, profile) {
  return applySettings(applyLighting(block, profile.lighting), profile.settings);
}

/** İki blok arasındaki farklar: [{offset, name, before, after}] */
export function diffBlocks(before, after) {
  const a = toBlock(before), b = toBlock(after);
  const out = [];
  for (let i = 0; i < PARAMS_LEN; i++) {
    if (a[i] !== b[i]) out.push({ offset: i, name: FIELD_NAMES[i] || `Bayt 0x${i.toString(16).padStart(2, '0')}`, before: a[i], after: b[i] });
  }
  return out;
}

/**
 * Bloğu klavyeye yazmak için gereken paketler (YALNIZCA PLAN; gönderilmez):
 * 01 BEGIN, 06 (56 bayt @0x00), 06 (8 bayt @0x38), 02 END.
 */
export function planBlockWrite(block) {
  const b = toBlock(block);
  return wrapSession(buildWriteChunks(CMD.WRITE_CONFIG, Array.from(b), 0));
}

/** Paketleri okunur satırlara çevirir. */
export function describePackets(packets) {
  const NAMES = { [CMD.BEGIN]: 'BAŞLA', [CMD.END]: 'BİTİR', [CMD.WRITE_CONFIG]: 'AYAR YAZ' };
  return packets.map((p) => {
    const len = p[4], off = p[5] | (p[6] << 8);
    const head = Array.from(p.subarray(0, 8), (x) => x.toString(16).padStart(2, '0')).join(' ');
    const data = len ? Array.from(p.subarray(8, 8 + len), (x) => x.toString(16).padStart(2, '0')).join(' ') : '';
    return { cmd: p[3], name: NAMES[p[3]] || `0x${p[3].toString(16)}`, offset: off, length: len, head, data };
  });
}

