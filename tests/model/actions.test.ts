import { planReducer } from '../../src/model/actions';
import { moveUnit } from '../../src/model/schedule';
import { newUnit } from '../../src/model/defaults';
import type { Plan } from '../../src/model/types';
import fixture from '../fixtures/plan-v1.json';

const base = () => structuredClone(fixture) as Plan;
function deepFreeze<T>(o: T): T {
  Object.values(o as object).forEach((v) => v && typeof v === 'object' && deepFreeze(v));
  return Object.freeze(o);
}

test('unit/add then unit/move push matches moveUnit', () => {
  let p = planReducer(deepFreeze(base()), { type: 'unit/add', unit: newUnit({ id: 'u3', name: 'Integers', subjectIds: ['math7'], start: 2, length: 1 }) });
  const expected = moveUnit(p, 'u-ratios', 1, 'push');
  p = planReducer(deepFreeze(p), { type: 'unit/move', id: 'u-ratios', start: 1, mode: 'push' });
  expect(p.units).toEqual(expected.units);
  expect(p.units.find((u) => u.id === 'u3')!.start).toBe(3);
});

test('blank names become Untitled', () => {
  let p = planReducer(deepFreeze(base()), { type: 'unit/update', id: 'u-ratios', patch: { name: '   ' } });
  expect(p.units[0].name).toBe('Untitled unit');
  p = planReducer(p, { type: 'event/update', id: 'e-bike', patch: { name: '' } });
  expect(p.events[0].name).toBe('Untitled event');
  p = planReducer(p, { type: 'theme/update', id: 't1', patch: { name: '' } });
  expect(p.themes[0].name).toBe('Untitled theme');
});

test('week/update isBreak triggers relayout', () => {
  const start = planReducer(base(), { type: 'unit/add', unit: newUnit({ id: 'u3', name: 'Integers', subjectIds: ['math7'], start: 2, length: 1 }) });
  const p = planReducer(deepFreeze(start), { type: 'week/update', index: 1, patch: { isBreak: true } });
  expect(p.weeks[1].isBreak).toBe(true);
  expect(p.units.find((u) => u.id === 'u3')!.start).toBe(3); // Ratios now covers weeks 0 and 2
  expect(p.units.find((u) => u.id === 'u-struct')!.start).toBe(2); // other lane untouched
});

test('week note update does not relayout', () => {
  const p = planReducer(deepFreeze(base()), { type: 'week/update', index: 0, patch: { note: 'Photos' } });
  expect(p.weeks[0].note).toBe('Photos');
  expect(p.units).toEqual(base().units);
});

test('theme/remove strips themeNotes', () => {
  const p = planReducer(deepFreeze(base()), { type: 'theme/remove', id: 't1' });
  expect(p.themes).toEqual([]);
  expect(p.units[1].themeNotes).toEqual({});
});

test('event/remove clears capstone links', () => {
  const p = planReducer(deepFreeze(base()), { type: 'event/remove', id: 'e-bike' });
  expect(p.themes[0].capstoneEventId).toBeNull();
});

test('event end before start is corrected', () => {
  const p = planReducer(deepFreeze(base()), { type: 'event/update', id: 'e-bike', patch: { start: 3, end: 1 } });
  expect(p.events[0]).toMatchObject({ start: 3, end: 3 });
});

test('lesson add, update, remove', () => {
  let p = planReducer(deepFreeze(base()), { type: 'lesson/add', unitId: 'u-struct', lesson: { id: 'l9', title: 'Bridges', weekOffset: 1, outcomeCodes: [], prompt: '', notes: '', done: false } });
  p = planReducer(deepFreeze(p), { type: 'lesson/update', unitId: 'u-struct', id: 'l9', patch: { done: true } });
  expect(p.units[1].lessons[0]).toMatchObject({ title: 'Bridges', done: true });
  p = planReducer(deepFreeze(p), { type: 'lesson/remove', unitId: 'u-struct', id: 'l9' });
  expect(p.units[1].lessons).toEqual([]);
});

test('unit/remove with close pulls later units earlier', () => {
  const p = planReducer(deepFreeze(base()), { type: 'unit/remove', id: 'u-ratios', mode: 'close' });
  expect(p.units.map((u) => u.id)).toEqual(['u-struct']);
});

test('plan/replace swaps the whole plan', () => {
  const other = { ...base(), id: 'other' };
  expect(planReducer(base(), { type: 'plan/replace', plan: other }).id).toBe('other');
});

test('outcomes/replace swaps the year outcome list', () => {
  const o = { subject: 'Math 7', strand: 'Number', learningOutcome: '', code: 'M7.N1.1', description: 'x' };
  expect(planReducer(base(), { type: 'outcomes/replace', outcomes: [o] }).outcomes).toEqual([o]);
});
