// Uygulama makroları → X68 makro bloğu. SAF, G/Ç YOK; hiçbir şey göndermez.
//
// Biçim (VGN HUB'ın bu aile için kullandığı ve evision.js encodeMacroBlob ile aynı):
//   [AA 55][toplam u16][adet u16][10 bayt 0][her makro için adres u16]
//   her makro: [olay sayısı u16][0 u16] + olaylar (4 bayt: gecikme u16, tür|0x80 basış, kod)
//   tür 10 = klavye (kod = HID kullanım kodu), tür 1 = fare (kod = düğme biti).
// Bilinmeyenler (X68'de doğrulanmadı): olaydaki gecikmenin "olaydan sonra" mı "önce" mi beklendiği,
// makro belleğinin boyutu (aynı ailede 48 × 128 = 6144 bayt görüldü), fare düğmesi bitlerinin sırası.
import { encodeMacroBlob, buildWriteChunks, wrapSession, CMD, MACRO_EVENT } from './evision.js';
import { ACTION_BY_CODE } from '../../shared/keycodes.js';

export const MACRO_CAPACITY_GUESS = 48 * 128; // bayt (tahmin)
const MOUSE_BITS = Object.freeze({ MouseLeft: 1, MouseRight: 2, MouseMiddle: 4, MouseBack: 8, MouseForward: 16 });

/**
 * Bir makronun adımlarını X68 olaylarına çevirir. Gecikme adımları bir önceki tuş olayının
 * bekleme süresine eklenir. Karşılığı olmayan eylemler (medya, klavye işlevleri) atlanır.
 * @returns {{events: {delay:number,type:number,code:number,down:boolean}[], skipped: string[]}}
 */
export function macroToEvents(macro) {
  const events = [], skipped = [];
  for (const step of macro.steps || []) {
    if (step.type === 'delay') {
      if (events.length) events[events.length - 1].delay = Math.min(0xffff, events[events.length - 1].delay + step.ms);
      continue;
    }
    const down = step.type === 'down';
    const a = ACTION_BY_CODE[step.code];
    if (a?.usage != null) events.push({ delay: 0, type: MACRO_EVENT.KEY, code: a.usage, down });
    else if (Object.hasOwn(MOUSE_BITS, step.code)) events.push({ delay: 0, type: MACRO_EVENT.MOUSE, code: MOUSE_BITS[step.code], down });
    else skipped.push(step.code);
  }
  return { events, skipped: [...new Set(skipped)] };
}

/** Tüm makrolar → blok + özet. */
export function encodeMacros(macros) {
  const per = macros.map((m) => ({ id: m.id, ...macroToEvents(m) }));
  const blob = encodeMacroBlob(per.map((p) => p.events));
  return {
    blob,
    bytes: blob.length,
    capacity: MACRO_CAPACITY_GUESS,
    fits: blob.length <= MACRO_CAPACITY_GUESS,
    perMacro: Object.fromEntries(per.map((p) => [p.id, { events: p.events.length, bytes: 4 + 2 + 4 * p.events.length, skipped: p.skipped }])),
  };
}

/** Makro bloğunu yazma paketleri (YALNIZCA PLAN; gönderilmez): 01, 15 × parça, 02. */
export function planMacroWrite(macros) {
  const { blob } = encodeMacros(macros);
  return wrapSession(buildWriteChunks(CMD.WRITE_MACROS, Array.from(blob), 0));
}

/**
 * Makronun tuşa atanırken kullanılan tekrar baytı (VGN HUB: tür 2 → 255, sayı → 1..254).
 * Hangi tekrar türünün 255 olduğu X68'de doğrulanmadı.
 */
export function macroRepeatByte(macro) {
  if (!macro) return 0;
  if (macro.repeat === 'count') return Math.max(1, Math.min(254, macro.count || 1));
  if (macro.repeat === 'toggle' || macro.repeat === 'hold') return 255;
  return 0;
}
