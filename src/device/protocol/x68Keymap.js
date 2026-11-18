// X68 tuş tablosu: uygulamadaki eylemler ↔ klavyenin 3 baytlık tuş kodları. SAF, G/Ç YOK.
// =============================================================================
//  HİÇBİR ŞEY GÖNDERMEZ. Tablo okuma (08/26) ve yazma (09/27) komutları burada yalnızca
//  paket PLANI olarak üretilir; gönderme kullanıcının onayı olmadan açılmaz.
// =============================================================================
//
// Kaynak: VGN HUB web sürücüsünün aynı aileye (320F:5055, rapor 4) ait kodu (2026-11-18 incelendi;
// kod kopyalanmadı, yalnızca biçim bilgisi alındı):
//  - Temel katman: oku 0x08, yaz 0x09. Fn katmanı: oku 0x26, yaz 0x27.
//  - Tablo 128 yuva × 3 bayt = 384 bayt. Kablolu yazma: 01, 7 parça (6×56 + 48), 02.
//  - Klavye tuşu  [0x20, değiştirici bitleri, HID kullanım kodu]   ör. A = 20 00 04, Sağ Shift = 20 20 00 (X68'de okundu)
//  - Medya tuşu   [0x30, kullanım düşük bayt, kullanım yüksek bayt] ör. Sessiz = 30 E2 00 (X68'de DOĞRULANMADI)
//  - Fn tuşu      [0xA0, 0x01, 0x00] (X68'de okundu)
//  - Makro        [0x70, makro sırası, tekrar]  (aynı firmware ailesinde; X68'de DOĞRULANMADI)
//  - Boş/devre dışı [0x00, 0x00, 0x00]
// Hangi yuvanın hangi fiziksel tuş olduğu X68 için BİLİNMİYOR: VGN HUB'da X68'in tuş haritası yok.
// Bulmanın güvenli yolu: tabloyu bir kez 08 ile okumak; fabrika tablosunda her yuva kendi tuşunun
// kodunu taşıdığı için slotMapFromTable() eşlemeyi kendiliğinden çıkarır.
import { buildPacket, wrapSession } from './evision.js';
import { ACTION_BY_CODE, isMacroAction } from '../../shared/keycodes.js';
import { KEYS } from '../../shared/layout.js';
import { macroRepeatByte } from './x68Macros.js';

export const KEY_CMD = Object.freeze({ READ: 0x08, WRITE: 0x09, FN_READ: 0x26, FN_WRITE: 0x27 });
export const KEY_SLOTS = 128;
export const TABLE_LEN = KEY_SLOTS * 3; // 384
/** Kablolu yazmadaki parçalar (VGN HUB ile aynı): [ofset, uzunluk] */
export const WIRED_CHUNKS = Object.freeze([[0, 56], [56, 56], [112, 56], [168, 56], [224, 56], [280, 56], [336, 48]]);

// X68'in gerçek fabrika tablosu (2026-11-19, 08 ile okundu): klavye tuşu türü 0x20, Fn = A0 01 00.
// Aynı ailenin diğer modellerinde (VGN HUB) klavye tuşu 0x10, Fn F0 FF 01 idi; çözerken ikisi de tanınır.
export const TYPE = Object.freeze({ NONE: 0x00, KEY: 0x20, KEY_ALT: 0x10, CONSUMER: 0x30, MACRO: 0x70, FN: 0xa0, FN_ALT: 0xf0 });

const MOD_BITS = Object.freeze({
  ControlLeft: 0x01, ShiftLeft: 0x02, AltLeft: 0x04, MetaLeft: 0x08,
  ControlRight: 0x10, ShiftRight: 0x20, AltRight: 0x40, MetaRight: 0x80,
});
/** Medya eylemleri → HID Consumer kullanım kodları (VGN HUB tablosundakilerle aynı). */
export const CONSUMER = Object.freeze({
  MediaPlayPause: 0xcd, MediaNext: 0xb5, MediaPrev: 0xb6, MediaStop: 0xb7,
  VolumeUp: 0xe9, VolumeDown: 0xea, VolumeMute: 0xe2,
  LaunchCalc: 0x192, LaunchMail: 0x18a, LaunchBrowser: 0x223, MyComputer: 0x194,
});
const BIT_TO_MOD = Object.fromEntries(Object.entries(MOD_BITS).map(([k, v]) => [v, k]));
const USAGE_TO_CODE = Object.fromEntries(Object.values(ACTION_BY_CODE).filter((a) => a.usage != null && !(a.code in MOD_BITS)).map((a) => [a.usage, a.code]));
const CONSUMER_TO_CODE = Object.fromEntries(Object.entries(CONSUMER).map(([k, v]) => [v, k]));

/**
 * Bir eylemi X68'in 3 baytlık koduna çevirir.
 * @returns {[number,number,number]|null} null = bu eylemin X68 karşılığı bilinmiyor (fare, klavye işlevleri)
 */
export function encodeAction(code, macros = []) {
  if (code === 'Disabled') return [0, 0, 0];
  if (code === 'Fn') return [TYPE.FN, 0x01, 0x00];
  if (Object.hasOwn(MOD_BITS, code)) return [TYPE.KEY, MOD_BITS[code], 0];
  if (Object.hasOwn(CONSUMER, code)) { const u = CONSUMER[code]; return [TYPE.CONSUMER, u & 0xff, u >> 8]; }
  if (isMacroAction(code)) {
    const idx = macros.findIndex((m) => m.id === code.slice(6));
    return idx < 0 ? null : [TYPE.MACRO, idx, macroRepeatByte(macros[idx])];
  }
  const a = ACTION_BY_CODE[code];
  if (a?.usage != null) return [TYPE.KEY, 0, a.usage];
  return null;
}

/** 3 baytlık kodu uygulama eylemine çevirir. null = tanınmayan kod. */
export function decodeTriple([t, b, c], macros = []) {
  if (t === 0 && b === 0 && c === 0) return 'Disabled';
  if ((t === TYPE.FN && b === 0x01 && c === 0x00) || (t === TYPE.FN_ALT && b === 0xff && c === 0x01)) return 'Fn';
  if (t === TYPE.KEY || t === TYPE.KEY_ALT) {
    if (c === 0 && BIT_TO_MOD[b]) return BIT_TO_MOD[b];
    if (b === 0 && USAGE_TO_CODE[c]) return USAGE_TO_CODE[c];
    return null;
  }
  if (t === TYPE.CONSUMER) return CONSUMER_TO_CODE[b | (c << 8)] ?? null;
  if (t === TYPE.MACRO) return macros[b] ? `Macro:${macros[b].id}` : null;
  return null;
}

const toTable = (bytes) => {
  const u = Uint8Array.from(bytes);
  if (u.length !== TABLE_LEN) throw new RangeError(`tuş tablosu ${TABLE_LEN} bayt olmalı`);
  return u;
};
const tripleAt = (t, slot) => [t[slot * 3], t[slot * 3 + 1], t[slot * 3 + 2]];

/**
 * Fabrika (değiştirilmemiş) temel tablodan yuva → tuş eşlemesini çıkarır: her yuvadaki kod,
 * düzendeki hangi tuşun varsayılan koduysa o yuva o tuştur.
 * @returns {{slotOf: Record<string, number>, unknownSlots: number[], missingKeys: string[]}}
 */
export function slotMapFromTable(bytes) {
  const t = toTable(bytes);
  const keyByDefault = Object.fromEntries(KEYS.map((k) => [k.code, k.id]));
  const slotOf = {}, unknownSlots = [];
  for (let s = 0; s < KEY_SLOTS; s++) {
    const tr = tripleAt(t, s);
    if (tr[0] === 0 && tr[1] === 0 && tr[2] === 0) continue;
    const code = decodeTriple(tr);
    const id = code && keyByDefault[code];
    if (id && !(id in slotOf)) slotOf[id] = s; else unknownSlots.push(s);
  }
  const missingKeys = KEYS.map((k) => k.id).filter((id) => !(id in slotOf));
  return { slotOf, unknownSlots, missingKeys };
}

/**
 * Bir katmanın atamalarını okunan tabloya uygular (yalnızca eşlemesi bilinen tuşlar değişir).
 * @param {ArrayLike<number>} table okunan 384 bayt
 * @param {Record<string,string>} layer {tuşKimliği: eylemKodu}
 * @param {Record<string,number>} slotOf slotMapFromTable sonucu
 * @returns {{table: Uint8Array, skipped: {id:string, code:string, reason:string}[]}}
 */
export function applyLayer(table, layer, slotOf, macros = []) {
  const t = toTable(table);
  const skipped = [];
  for (const [id, code] of Object.entries(layer)) {
    if (!(id in slotOf)) { skipped.push({ id, code, reason: 'tuşun yuvası bilinmiyor' }); continue; }
    const tr = encodeAction(code, macros);
    if (!tr) { skipped.push({ id, code, reason: "X68'de karşılığı bilinmiyor" }); continue; }
    t.set(tr, slotOf[id] * 3);
  }
  return { table: t, skipped };
}

/** Tablo okuma paketleri (PLAN): 7 parça, 08 (temel) ya da 26 (Fn). */
export function planTableRead(layer = 'base') {
  const cmd = layer === 'fn' ? KEY_CMD.FN_READ : KEY_CMD.READ;
  return WIRED_CHUNKS.map(([off, len]) => buildPacket(cmd, { offset: off, length: len }));
}

/** Tablo yazma paketleri (PLAN; gönderilmez): 01, 7 × 09/27, 02. */
export function planTableWrite(table, layer = 'base') {
  const t = toTable(table);
  const cmd = layer === 'fn' ? KEY_CMD.FN_WRITE : KEY_CMD.WRITE;
  return wrapSession(WIRED_CHUNKS.map(([off, len]) => buildPacket(cmd, { offset: off, data: Array.from(t.subarray(off, off + len)) })));
}

/** Kodu "10 00 04" biçiminde yazar. */
export const tripleHex = (tr) => (tr ? tr.map((x) => x.toString(16).padStart(2, '0')).join(' ').toUpperCase() : '—');


/**
 * X68'in fabrika temel tuş tablosu (2026-11-19, 2.4G üzerinden 08 ile okundu; 360 bayt = 120 yuva).
 * slotMapFromTable(X68_FACTORY_TABLE) → 68 tuşun yuvası. Ek yuvalar ISO/Japonca tuş kodları içeriyor.
 */
export const X68_FACTORY_TABLE_HEX = '20000020000020000020000020000020000020000020000020000020000020000020000020000020000020000020000020002920001e20001f20002020002120002220002320002420002520002620002720002d20002e20002a20004920000020002b20001420001a20000820001520001720001c20001820000c20001220001320002f20003020003120004c20000020003920000420001620000720000920000a20000b20000d20000e20000f20003320003420003220002820004b20004e20020020006420001d20001b20000620001920000520001120001020003620003720003820000020200020005220000020010020080020040020009120008b20002c20008a200088200090204000a0010020000020100020005020005120004f200000200000200000200000200000200000200000200000200000200000200000200000200000200000200000200000200000200000200000200000200000200000200000200000';
export const X68_FACTORY_TABLE = (() => {
  const b = new Uint8Array(TABLE_LEN);
  for (let i = 0; i < X68_FACTORY_TABLE_HEX.length / 2; i++) b[i] = parseInt(X68_FACTORY_TABLE_HEX.substr(i * 2, 2), 16);
  return b;
})();
