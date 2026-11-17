import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  eventCodeToAction, createRecorder, eventsToSteps, mergeDelays, analyzeSteps, textToSteps,
  clearMacroRefs, macroRefs, newMacroId, uniqueName, stepTimeline,
} from '../src/shared/macroTools.js';
import { defaultKeymap, normalizeMacro, normalizeProfile, defaultProfile, MAX_MACRO_STEPS } from '../src/shared/profile.js';
import { isValidAction } from '../src/shared/keycodes.js';

test('makro: KeyboardEvent.code eylem koduna çevrilir', () => {
  assert.equal(eventCodeToAction('KeyA'), 'KeyA');
  assert.equal(eventCodeToAction('ShiftLeft'), 'ShiftLeft');
  assert.equal(eventCodeToAction('Numpad5'), 'Digit5');
  assert.equal(eventCodeToAction('NumpadEnter'), 'Enter');
  assert.equal(eventCodeToAction('AudioVolumeUp'), 'VolumeUp');
  assert.equal(eventCodeToAction('F13'), null);
  assert.equal(eventCodeToAction(''), null);
  assert.equal(eventCodeToAction('Fn'), null);
});

test('makro: kayıt gecikmeleri ölçer, tekrarları atlar, basılı tuşları bırakır', () => {
  const steps = eventsToSteps([
    { type: 'down', code: 'ShiftLeft', t: 1000 },
    { type: 'down', code: 'KeyA', t: 1050 },
    { type: 'down', code: 'KeyA', t: 1080 }, // otomatik tekrar
    { type: 'up', code: 'KeyA', t: 1120.4 },
  ]);
  assert.deepEqual(steps, [
    { type: 'down', code: 'ShiftLeft' },
    { type: 'delay', ms: 50 },
    { type: 'down', code: 'KeyA' },
    { type: 'delay', ms: 70 },
    { type: 'up', code: 'KeyA' },
    { type: 'up', code: 'ShiftLeft' },
  ]);
  assert.deepEqual(analyzeSteps(steps), { heldAtEnd: [], orphanUps: [] });
});

test('makro: gecikmesiz ve sabit gecikmeli kayıt', () => {
  const ev = [{ type: 'down', code: 'KeyB', t: 0 }, { type: 'up', code: 'KeyB', t: 500 }];
  assert.deepEqual(eventsToSteps(ev, { recordDelays: false }), [{ type: 'down', code: 'KeyB' }, { type: 'up', code: 'KeyB' }]);
  assert.deepEqual(eventsToSteps(ev, { recordDelays: false, fixedDelay: 20 }),
    [{ type: 'down', code: 'KeyB' }, { type: 'delay', ms: 20 }, { type: 'up', code: 'KeyB' }]);
  // Yalnızca keyup gelen tuş (ör. PrintScreen) basma+bırakma olur
  assert.deepEqual(eventsToSteps([{ type: 'up', code: 'PrintScreen', t: 0 }]),
    [{ type: 'down', code: 'PrintScreen' }, { type: 'up', code: 'PrintScreen' }]);
});

test('makro: kayıt adım sınırını aşmaz ve sonda tuşları bırakabilir', () => {
  const rec = createRecorder({ recordDelays: false, maxSteps: 5 });
  assert.ok(rec.push('down', 'KeyA', 0));
  assert.ok(rec.push('down', 'KeyB', 1));
  assert.ok(rec.push('up', 'KeyB', 2));
  assert.equal(rec.push('down', 'KeyC', 3), false); // 3 + 1 + 2 bırakma > 5
  assert.ok(rec.full);
  const steps = rec.finish();
  assert.ok(steps.length <= 5);
  assert.deepEqual(analyzeSteps(steps).heldAtEnd, []);
  const big = createRecorder({ recordDelays: true });
  for (let i = 0; i < 1000; i++) { big.push('down', 'KeyA', i * 10); big.push('up', 'KeyA', i * 10 + 5); }
  assert.ok(big.finish().length <= MAX_MACRO_STEPS);
});

test('makro: gecikme birleştirme ve tutarsızlık analizi', () => {
  assert.deepEqual(mergeDelays([
    { type: 'delay', ms: 10 }, { type: 'delay', ms: 0 }, { type: 'delay', ms: 15 },
    { type: 'down', code: 'KeyA' }, { type: 'delay', ms: 0 }, { type: 'up', code: 'KeyA' },
  ]), [{ type: 'delay', ms: 25 }, { type: 'down', code: 'KeyA' }, { type: 'up', code: 'KeyA' }]);
  assert.deepEqual(analyzeSteps([{ type: 'up', code: 'KeyX' }, { type: 'down', code: 'KeyY' }]),
    { heldAtEnd: ['KeyY'], orphanUps: ['KeyX'] });
});

test('makro: metinden adımlar (Shift ile büyük harf, desteklenmeyen karakterler)', () => {
  const { steps, skipped } = textToSteps('Hi 1!ç');
  assert.deepEqual(skipped, ['ç']);
  assert.deepEqual(steps.slice(0, 4), [
    { type: 'down', code: 'ShiftLeft' }, { type: 'down', code: 'KeyH' }, { type: 'up', code: 'KeyH' }, { type: 'up', code: 'ShiftLeft' },
  ]);
  assert.deepEqual(steps.slice(4, 6), [{ type: 'down', code: 'KeyI' }, { type: 'up', code: 'KeyI' }]);
  assert.equal(steps[6].code, 'Space');
  assert.equal(steps.at(-2).code, 'Digit1');
  assert.equal(steps.at(-1).code, 'ShiftLeft');
  for (const s of steps) assert.ok(isValidAction(s.code), s.code);
  const withDelay = textToSteps('ab', { delay: 30 }).steps;
  assert.deepEqual(withDelay[2], { type: 'delay', ms: 30 });
  assert.equal(withDelay.length, 5);
  assert.deepEqual(analyzeSteps(textToSteps('A~\n\t').steps), { heldAtEnd: [], orphanUps: [] });
});

test('makro: üretilen makro normalizeMacro\'dan aynen geçer', () => {
  const m = { id: newMacroId(), name: 'Test', repeat: 'once', count: 1, steps: textToSteps('Ab', { delay: 5 }).steps };
  assert.match(m.id, /^[a-z0-9-]{1,40}$/i);
  assert.deepEqual(normalizeMacro(m), m);
});

test('makro: silinen makronun tuş atamaları varsayılana döner', () => {
  const p = defaultProfile();
  p.macros.push({ id: 'm-a', name: 'A', repeat: 'once', count: 1, steps: [] }, { id: 'm-b', name: 'B', repeat: 'once', count: 1, steps: [] });
  p.keymap.base.q = 'Macro:m-a';
  p.keymap.fn['1'] = 'Macro:m-a';
  p.keymap.base.w = 'Macro:m-b';
  assert.deepEqual(macroRefs(p.keymap, 'm-a'), [{ layer: 'base', id: 'q' }, { layer: 'fn', id: '1' }]);
  p.macros.splice(0, 1);
  assert.equal(clearMacroRefs(p.keymap, 'm-a', defaultKeymap()), 2);
  assert.equal(p.keymap.base.q, 'KeyQ');
  assert.equal(p.keymap.fn['1'], 'F1');
  assert.equal(p.keymap.base.w, 'Macro:m-b');
  assert.deepEqual(normalizeProfile(p).warnings, []);
});

test('makro: kimlik, ad ve zaman çizelgesi yardımcıları', () => {
  let i = 0;
  const seq = [0.5, 0.5, 0.25];
  const id = newMacroId([`m-${(0.5).toString(36).slice(2, 10)}`], () => seq[i++]);
  assert.equal(id, `m-${(0.25).toString(36).slice(2, 10)}`);
  assert.equal(uniqueName('Makro', []), 'Makro');
  assert.equal(uniqueName('Makro', ['Makro', 'Makro 2']), 'Makro 3');
  const tl = stepTimeline([{ type: 'down', code: 'KeyA' }, { type: 'delay', ms: 100 }, { type: 'up', code: 'KeyA' }], { gap: 10 });
  assert.deepEqual(tl.events.map((e) => e.at), [0, 10, 110]);
  assert.equal(tl.total, 120);
});
