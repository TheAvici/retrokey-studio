// =============================================================================
//  UNVERIFIED — never sent; packets are built for review only.
//  DOĞRULANMADI — klavyeye HİÇ gönderilmedi; paketler yalnızca incelemek için üretilir.
// =============================================================================
//
// Evision (VID 0x320F) yapılandırma protokolü için SAF paket kurucuları.
// Bu dosyada hiçbir G/Ç (I/O) yoktur: node-hid yok, write yok, feature report yok.
// Fonksiyonlar yalnızca Uint8Array döndürür. realDevice.js'e BAĞLANMAMIŞTIR ve
// kullanıcının açık onayı olmadan bağlanmamalıdır.
//
// Kaynaklar (ayrıntı: docs/PROTOKOL.md):
//  - AeonStrikerCLI re/spec (320F:5055, aynı vendor koleksiyonu; GPL-2.0 — kod
//    kopyalanmadı, yalnızca protokol bilgisi kullanıldı).
//  - OpenRGB EVisionV2KeyboardController (rapor 4, 64 bayt, 01/02/03/05/06/0B/12/13).
//  - Yerel salt-okunur keşif: X68'de MI_01 Col04 = usage page 0xFF1C, usage 0x92,
//    rapor ID 4, 63+1 = 64 bayt giriş/çıkış. (Bu kısım X68 üzerinde DOĞRULANDI.)
//
// Paket düzeni (64 bayt, rapor ID dahil):
//   [0]=0x04 rapor ID  [1..2]=sağlama toplamı (LE)  [3]=komut  [4]=uzunluk
//   [5..6]=ofset (LE)  [7]=0x00  [8..63]=veri (en fazla 56 bayt, sıfırla doldurulur)
//   Sağlama toplamı = bayt 3..63 toplamı & 0xFFFF.
//
// X68'e özgü durum: komut baytları ve kayıt düzeni AEON Striker'dan alınmıştır;
// X68'in aynı firmware ailesini kullandığı yalnızca TAHMİNDİR (bkz. PROTOKOL.md).

export const REPORT_ID = 0x04;
export const PACKET_LEN = 64;
export const HEADER_LEN = 8;
export const CHUNK = 56; // PACKET_LEN - HEADER_LEN

/** Komut baytları. Yorumdaki "R" okuma, "W" yazma (kalıcı değişiklik yapabilir). */
export const CMD = Object.freeze({
  BEGIN: 0x01, //            oturum başı
  END: 0x02, //              oturum sonu (büyük ihtimalle flash'a kaydeder)
  READ_INFO: 0x03, //        R: 34 bayt cihaz bilgisi
  READ_CONFIG: 0x05, //      R: yapılandırma belleği (profil kaydı)
  WRITE_CONFIG: 0x06, //     W: yapılandırma belleği
  READ_KEY_TABLE: 0x07, //   R: tuş tablosu (slot başına 3 bayt)
  WRITE_KEYMAP: 0x09, //     W: tuş tablosu
  READ_CUSTOM_COLORS: 0x0a, // R: (yalnızca OpenRGB V2'de görüldü)
  WRITE_CUSTOM_COLORS: 0x0b, // W: tuş başına renk bankası
  STREAM_COLORS: 0x12, //    W: canlı renk karesi (kalıcı değil)
  END_STREAM: 0x13, //       (yalnızca OpenRGB V2'de görüldü)
  WRITE_MACROS: 0x15, //     W: makro bloğu
  READ_LED_TABLE: 0x1b, //   R: slot -> LED dizini
  LIGHTING_RESUME: 0x1c, //  ışıkları yeniden başlat
  GET_BATTERY: 0x1a, //      R: pil yüzdesi (VGN HUB; X68'de 2026-11-18 doğrulandı)
});

/** Yalnızca okuma yapan komutlar (ilk güvenli test bunlarla sınırlı tutulmalı). */
export const READ_ONLY_COMMANDS = Object.freeze([CMD.READ_INFO, CMD.READ_CONFIG, CMD.READ_KEY_TABLE, CMD.READ_LED_TABLE, CMD.GET_BATTERY]);
export const isReadOnlyCommand = (cmd) => READ_ONLY_COMMANDS.includes(cmd);

export const INFO_LEN = 34;
export const RECORD_LEN = 26;
export const RECORD_STRIDE = 25; // AEON uygulaması P*25 kullanır; OpenRGB V2 P*0x40+1. P>=1 için DOĞRULANMADI.
export const CUSTOM_GROUP_STRIDE = 0x200;
export const MACRO_MAGIC = 0x55aa;

/**
 * Işık modu baytları. 0x01–0x12 numaraları Striker/OpenRGB ile aynı; X68'de (VGN HUB kodu)
 * özel mod 0x13, KAPALI 0x14'tür (Striker'da 0x14 "özel" idi — X68'de farklı!).
 */
export const MODE = Object.freeze({
  WAVE: 0x01, CLOUD: 0x02, VORTEX: 0x03, SPECTRUM: 0x04, BREATH: 0x05, STATIC: 0x06,
  REACTION: 0x07, RIPPLES: 0x08, TRAVERSE: 0x09, STARS: 0x0a, FLOWERS: 0x0b, ROLL: 0x0c,
  WAVE_BAR: 0x0d, CARTOON: 0x0e, RAIN: 0x0f, SCAN: 0x10, SURMOUNT: 0x11, SPEED: 0x12,
  CUSTOM: 0x13, OFF: 0x14, HOST_DRIVEN: 0xfe,
});

/**
 * Uygulamadaki efekt kimliği -> Evision mod baytı. null = donanım karşılığı bilinmiyor
 * (bu efektler yalnızca önizleme/yazılım tarafında kalır). Eşleşmeler isimden tahmindir.
 */
export const EFFECT_TO_MODE = Object.freeze({
  off: MODE.OFF, // X68: mod 0x14 (VGN HUB); ayrıca bayt 0x1C ışık kapalı bayrağı
  static: MODE.STATIC, breath: MODE.BREATH, spectrum: MODE.SPECTRUM, wave: MODE.WAVE,
  rainbow: MODE.WAVE, // dalga + çok renk bayrağı
  reactive: MODE.REACTION, ripple: MODE.RIPPLES, rain: MODE.RAIN, stars: MODE.STARS,
  snake: MODE.VORTEX, scan: MODE.SCAN, custom: MODE.CUSTOM,
  pulse: null, cross: null, spiral: null, fire: null, aurora: null, gradient: null,
});

/** Tarama hızı -> kayıt baytı 22 (AEON donanımında ve X68 için VGN HUB kodunda: 0 = 1000 Hz). */
export const POLLING_RATE_TO_WIRE = Object.freeze({ 1000: 0, 500: 1, 250: 2, 125: 3 });

// ---------------------------------------------------------------- yardımcılar
function assertByte(v, name) {
  if (!Number.isInteger(v) || v < 0 || v > 0xff) throw new RangeError(`${name} 0..255 olmalı (gelen: ${v})`);
}
function assertRange(v, lo, hi, name) {
  if (!Number.isInteger(v) || v < lo || v > hi) throw new RangeError(`${name} ${lo}..${hi} olmalı (gelen: ${v})`);
}

/** Bayt 3..63 toplamı, 16 bit. */
export function checksum16(packet) {
  let s = 0;
  for (let i = 3; i < PACKET_LEN; i++) s = (s + (packet[i] ?? 0)) & 0xffff;
  return s;
}

export function verifyChecksum(packet) {
  return packet.length === PACKET_LEN && (packet[1] | (packet[2] << 8)) === checksum16(packet);
}

/**
 * Tek bir 64 baytlık paket kurar.
 * @param {number} cmd
 * @param {{offset?:number,length?:number,data?:ArrayLike<number>}} [opts]
 *   length verilmezse data uzunluğu kullanılır (okumalarda data boş, length istenen bayt).
 */
export function buildPacket(cmd, { offset = 0, length, data = [] } = {}) {
  assertByte(cmd, 'cmd');
  if (data.length > CHUNK) throw new RangeError(`tek pakette en fazla ${CHUNK} bayt veri olabilir`);
  const len = length ?? data.length;
  assertRange(len, 0, CHUNK, 'length');
  assertRange(offset, 0, 0xffff, 'offset');
  const p = new Uint8Array(PACKET_LEN);
  p[0] = REPORT_ID;
  p[3] = cmd;
  p[4] = len;
  p[5] = offset & 0xff;
  p[6] = offset >> 8;
  for (let i = 0; i < data.length; i++) { assertByte(data[i], `data[${i}]`); p[HEADER_LEN + i] = data[i]; }
  const s = checksum16(p);
  p[1] = s & 0xff;
  p[2] = s >> 8;
  return p;
}

/**
 * Cihaz yanıtını çözer (saf). Yanıt bayt 3 komutu yansıtır, bayt 7 durum (0xFF/0xFE = hata),
 * veri bayt 8'den başlar.
 */
export function parseReply(reply, { expectCmd, length = 0 } = {}) {
  const r = Uint8Array.from(reply);
  if (r.length < HEADER_LEN) throw new RangeError('yanıt çok kısa');
  const status = r[7];
  return {
    cmd: r[3], status, ok: status !== 0xff && status !== 0xfe && (expectCmd == null || r[3] === expectCmd),
    data: r.slice(HEADER_LEN, HEADER_LEN + length),
  };
}

/** Okuma isteğini 56 baytlık parçalara böler. */
export function buildReadChunks(cmd, total, baseOffset = 0) {
  assertRange(total, 1, 0xffff, 'total');
  const out = [];
  for (let o = 0; o < total; o += CHUNK) out.push(buildPacket(cmd, { offset: baseOffset + o, length: Math.min(CHUNK, total - o) }));
  return out;
}

/** Yazma verisini 56 baytlık parçalara böler. */
export function buildWriteChunks(cmd, payload, baseOffset = 0) {
  const data = Uint8Array.from(payload);
  if (data.length === 0) throw new RangeError('boş veri');
  const out = [];
  for (let o = 0; o < data.length; o += CHUNK) out.push(buildPacket(cmd, { offset: baseOffset + o, data: data.subarray(o, o + CHUNK) }));
  return out;
}

export const buildBeginConfig = () => buildPacket(CMD.BEGIN);
export const buildEndConfig = () => buildPacket(CMD.END);
export const buildLightingResume = () => buildPacket(CMD.LIGHTING_RESUME);

/** BEGIN ... END ile sarar. */
export function wrapSession(packets) {
  return [buildBeginConfig(), ...packets, buildEndConfig()];
}

// ---------------------------------------------------------------- okumalar
export const buildReadInfo = () => buildReadChunks(CMD.READ_INFO, INFO_LEN, 0);
/** Yapılandırma belleğinden okuma (oturumsuz da çalıştığı AEON'da görüldü). */
export const buildReadConfig = (offset = 0, length = 1) => buildReadChunks(CMD.READ_CONFIG, length, offset);
export const buildReadProfileRecord = (profile = 0) => buildReadConfig(profile * RECORD_STRIDE, RECORD_LEN);
export const buildReadKeyTable = (slotCount) => buildReadChunks(CMD.READ_KEY_TABLE, slotCount * 3, 0);
export const buildReadLedTable = (slotCount) => buildReadChunks(CMD.READ_LED_TABLE, slotCount, 0);

/**
 * İlk güvenli test için okuma paketleri: yalnızca 0x05 (aktif profil baytı + profil 0 kaydı),
 * BEGIN/END YOK. Onay alınmadan gönderilmez.
 */
export function buildReadOnlyProbe() {
  return [...buildReadConfig(0, 1), ...buildReadProfileRecord(0)];
}

/** 34 baytlık cihaz bilgisini çözer. */
export function decodeDeviceInfo(info) {
  const b = Uint8Array.from(info);
  return {
    magicOk: b[0] === 0xaa && b[1] === 0x55,
    slotCount: b[5],
    macroCapacity: b[6] * 0x80,
    vid: b[21] | (b[22] << 8),
    projectId: b[23] | (b[24] << 8),
    raw: b,
  };
}

// ---------------------------------------------------------------- profil kaydı
/** 26 baytlık profil kaydını alanlara ayırır. */
export function decodeProfileRecord(rec) {
  const b = Uint8Array.from(rec);
  if (b.length !== RECORD_LEN) throw new RangeError(`kayıt ${RECORD_LEN} bayt olmalı`);
  return {
    profile: b[0], mode: b[1], brightness: b[2], speed: (4 - b[3]) & 0xff, direction: b[4],
    multicolor: b[5], color: [b[6], b[7], b[8]], surmountColor: b[18], wFlag: b[19],
    key6Flag: b[20], winLock: b[21], pollingWire: b[22], customGroup: b[25],
  };
}

/**
 * Oku-değiştir-yaz: cihazdan okunan kaydın yalnızca verilen alanlarını değiştirir.
 * Bilinmeyen baytlar (örn. 9, 20) korunur. base ZORUNLUDUR.
 */
export function encodeProfileRecord(base, changes = {}) {
  if (!base || base.length !== RECORD_LEN) throw new RangeError(`önce cihazdan okunmuş ${RECORD_LEN} baytlık kayıt gerekli`);
  const b = Uint8Array.from(base);
  const c = changes;
  if (c.mode != null) { assertByte(c.mode, 'mode'); b[1] = c.mode; }
  if (c.brightness != null) { assertRange(c.brightness, 0, 4, 'brightness'); b[2] = c.brightness; }
  if (c.speed != null) { assertRange(c.speed, 0, 4, 'speed'); b[3] = 4 - c.speed; }
  if (c.direction != null) { assertRange(c.direction, 0, 1, 'direction'); b[4] = c.direction; }
  if (c.multicolor != null) b[5] = c.multicolor ? 1 : 0;
  if (c.color != null) {
    if (c.color.length !== 3) throw new RangeError('color [r,g,b] olmalı');
    c.color.forEach((v, i) => { assertByte(v, 'color'); b[6 + i] = v; });
  }
  if (c.surmountColor != null) { assertByte(c.surmountColor, 'surmountColor'); b[18] = c.surmountColor; }
  if (c.winLock != null) b[21] = c.winLock ? 1 : 0;
  if (c.pollingRate != null) {
    const w = POLLING_RATE_TO_WIRE[c.pollingRate];
    if (w == null) throw new RangeError('pollingRate 125/250/500/1000 olmalı');
    b[22] = w;
  }
  if (c.customGroup != null) { assertByte(c.customGroup, 'customGroup'); b[25] = c.customGroup; }
  return b;
}

/** Kaydı yazan oturum: BEGIN, 0x06 (26 bayt @ P*25), END. */
export function buildWriteProfileRecord(record) {
  const r = Uint8Array.from(record);
  if (r.length !== RECORD_LEN) throw new RangeError(`kayıt ${RECORD_LEN} bayt olmalı`);
  return wrapSession(buildWriteChunks(CMD.WRITE_CONFIG, r, r[0] * RECORD_STRIDE));
}

/**
 * Işık modu ayarı (oku-değiştir-yaz). baseRecord: cihazdan okunmuş kayıt.
 * @param {{baseRecord:Uint8Array, mode:number, brightness?:number, speed?:number,
 *          color?:number[], direction?:number, multicolor?:boolean}} o
 */
export function buildSetLedMode({ baseRecord, mode, brightness, speed, color, direction, multicolor }) {
  return buildWriteProfileRecord(encodeProfileRecord(baseRecord, { mode, brightness, speed, color, direction, multicolor }));
}

// ---------------------------------------------------------------- renkler
/**
 * LED dizinine göre RGB tamponu (slotCount*3). colors: [[r,g,b] | null, ...] LED dizini sırasıyla.
 * brightness (0..255) her kanala c*b>>8 olarak uygulanır (resmi uygulamanın yaptığı gibi).
 */
export function encodeColorBuffer(colors, slotCount, brightness = 256) {
  const buf = new Uint8Array(slotCount * 3);
  colors.forEach((rgb, led) => {
    if (!rgb || led >= slotCount) return;
    rgb.forEach((v, i) => { assertByte(v, 'renk'); buf[3 * led + i] = brightness >= 256 ? v : (v * brightness) >> 8; });
  });
  return buf;
}

/** Tuş başına renk bankası (mod 0x14): BEGIN, 0x0B parçalar @ grup*0x200, END. */
export function buildPerKeyColors(colors, { slotCount = 128, group = 0 } = {}) {
  assertRange(group, 0, 0x7f, 'group');
  return wrapSession(buildWriteChunks(CMD.WRITE_CUSTOM_COLORS, encodeColorBuffer(colors, slotCount), group * CUSTOM_GROUP_STRIDE));
}

/** Canlı kare (mod 0xFE iken): 0x12 parçalar, oturumsuz, kalıcı değil. */
export function buildDirectFrame(colors, { slotCount = 128 } = {}) {
  return buildWriteChunks(CMD.STREAM_COLORS, encodeColorBuffer(colors, slotCount), 0);
}

// ---------------------------------------------------------------- tuş haritası
export const MOD = Object.freeze({ LCTRL: 0x01, LSHIFT: 0x02, LALT: 0x04, LGUI: 0x08, RCTRL: 0x10, RSHIFT: 0x20, RALT: 0x40, RGUI: 0x80 });

/** Tuş ataması: 3 bayt [tip, b1, b2]. */
export const keyAssignment = (usage, modMask = 0) => { assertByte(usage, 'usage'); assertByte(modMask, 'modMask'); return [0x20, modMask, usage]; };
export const consumerAssignment = (usage) => { assertRange(usage, 0, 0xffff, 'usage'); return [0x30, usage & 0xff, usage >> 8]; };
export const systemAssignment = (bit) => [0x40, bit, 0]; // 01 güç, 02 uyku, 04 uyandır
export const mouseButtonAssignment = (mask) => [0x10, mask, 0];
export const disabledKeyAssignment = () => [0xa0, 0x00, 0x00];
export const fnKeyAssignment = () => [0xa0, 0x01, 0x00];
/** Makro: 0x70 idx kip (0 normal, 1 bırakınca dur, 2 basılıyken, 3 hemen bırak) veya 0x71 idx N (N kez). */
export function macroAssignment(index, mode = 0, repeat) {
  assertByte(index, 'index');
  if (repeat != null) { assertRange(repeat, 1, 255, 'repeat'); return [0x71, index, repeat]; }
  assertRange(mode, 0, 3, 'mode');
  return [0x70, index, mode];
}

/** Slot dizisi -> slotCount*3 baytlık tablo. assignments[slot] = [t,b1,b2] veya null (00 00 00). */
export function encodeKeymap(assignments, slotCount = 128) {
  const buf = new Uint8Array(slotCount * 3);
  assignments.forEach((a, slot) => {
    if (!a) return;
    if (slot >= slotCount) throw new RangeError(`slot ${slot} >= ${slotCount}`);
    a.forEach((v, i) => { assertByte(v, 'atama'); buf[3 * slot + i] = v; });
  });
  return buf;
}

/** Tuş haritası yazma: BEGIN, 0x03 (bilgi), 0x09 parçalar, END. Tablonun TAMAMI yazılır. */
export function buildKeymap(assignments, { slotCount = 128 } = {}) {
  return wrapSession([...buildReadInfo(), ...buildWriteChunks(CMD.WRITE_KEYMAP, encodeKeymap(assignments, slotCount), 0)]);
}

// ---------------------------------------------------------------- makrolar
/** Makro olayı tipleri: 10 klavye tuşu (HID kodu), 9 değiştirici (maske), 1 fare tuşu. */
export const MACRO_EVENT = Object.freeze({ KEY: 10, MODIFIER: 9, MOUSE: 1 });

/**
 * Makro bloğu: [AA 55][toplam u16][adet u16][10 bayt 0][ofsetler u16 x adet][kayıtlar...]
 * kayıt = [olay sayısı u16][0 u16][olaylar: gecikme u16, tip|0x80(basış), kod]
 * @param {Array<Array<{delay:number,type:number,code:number,down:boolean}>>} macros
 */
export function encodeMacroBlob(macros) {
  const count = macros.length;
  const total = 16 + 6 * count + 4 * macros.reduce((s, m) => s + m.length, 0);
  assertRange(total, 16, 0xffff, 'makro boyutu');
  const b = new Uint8Array(total);
  const u16 = (o, v) => { b[o] = v & 0xff; b[o + 1] = (v >> 8) & 0xff; };
  u16(0, MACRO_MAGIC); u16(2, total); u16(4, count);
  let pos = 16 + 2 * count;
  macros.forEach((events, i) => {
    u16(16 + 2 * i, pos);
    u16(pos, events.length); u16(pos + 2, 0); pos += 4;
    for (const e of events) {
      assertRange(e.delay, 0, 0xffff, 'delay'); assertRange(e.type, 0, 0x7f, 'type'); assertByte(e.code, 'code');
      u16(pos, e.delay); b[pos + 2] = e.type | (e.down ? 0x80 : 0); b[pos + 3] = e.code; pos += 4;
    }
  });
  return b;
}

/** Makro yazma: BEGIN, 0x03, 0x15 parçalar, END. capacity = bilgi baytı 6 * 128. */
export function buildMacros(macros, { capacity = 48 * 128 } = {}) {
  const blob = encodeMacroBlob(macros);
  if (blob.length > capacity) throw new RangeError(`makrolar ${blob.length} bayt, sınır ${capacity}`);
  return wrapSession([...buildReadInfo(), ...buildWriteChunks(CMD.WRITE_MACROS, blob, 0)]);
}

/** İnceleme için onaltılık döküm. */
export const toHex = (p) => Array.from(p, (x) => x.toString(16).padStart(2, '0')).join(' ');
