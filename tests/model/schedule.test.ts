import { moveUnit, resizeUnit, removeUnit, relayout, affectedByShift, laneUnits } from '../../src/model/schedule';
import { buildWeeks, unitEnd } from '../../src/model/weeks';
import { newEvent, newUnit } from '../../src/model/defaults';
import type { Plan, Unit } from '../../src/model/types';

function plan(units: Unit[], breaks: number[] = [], nWeeks = 12): Plan {
  const weeks = buildWeeks('2026-08-31', '2026-12-31').slice(0, nWeeks);
  for (const b of breaks) weeks[b].isBreak = true;
  return {
    schemaVersion: 1, id: 'p', yearLabel: '2026-27', weeks,
    subjects: [
      { id: 'math', name: 'Math', accent: '', fill: '', text: '' },
      { id: 'sci', name: 'Sci', accent: '', fill: '', text: '' },
    ],
    units, events: [], themes: [], flags: [], outcomes: [],
  };
}
const u = (id: string, start: number, length: number, extra: Partial<Unit> = {}) =>
  newUnit({ id, name: id, subjectIds: ['math'], start, length, ...extra });
const get = (p: Plan, id: string) => p.units.find((x) => x.id === id)!;

test('laneUnits sorts by start', () => {
  const p = plan([u('B', 2, 2), u('A', 0, 2), u('S', 0, 1, { subjectIds: ['sci'] })]);
  expect(laneUnits(p, 'math').map((x) => x.id)).toEqual(['A', 'B']);
});

test('push moves later flowing units by the same amount', () => {
  const p = resizeUnit(plan([u('A', 0, 2), u('B', 2, 2), u('C', 5, 2)]), 'A', 3, 'push');
  expect(get(p, 'A').length).toBe(3);
  expect(get(p, 'B').start).toBe(3);
  expect(get(p, 'C').start).toBe(6);
});

test('only leaves others', () => {
  const p = resizeUnit(plan([u('A', 0, 2), u('B', 2, 2), u('C', 5, 2)]), 'A', 3, 'only');
  expect(get(p, 'A').length).toBe(3);
  expect(get(p, 'B').start).toBe(2);
  expect(get(p, 'C').start).toBe(5);
});

test('push skips a pinned unit', () => {
  const p = resizeUnit(plan([u('A', 0, 2), u('C', 2, 1), u('P', 4, 2, { pinned: true }), u('B', 6, 2)]), 'A', 4, 'push');
  expect(get(p, 'C').start).toBe(6);
  expect(get(p, 'B').start).toBe(8);
  expect(get(p, 'P').start).toBe(4);
});

test('break weeks are skipped when pushing', () => {
  const p = resizeUnit(plan([u('A', 0, 2), u('B', 2, 2)], [4]), 'A', 3, 'push');
  expect(get(p, 'B').start).toBe(3);
  expect(unitEnd(p.weeks, 3, 2)).toBe(5);
});

test('close the gap on shorten', () => {
  const p = resizeUnit(plan([u('A', 0, 3), u('B', 3, 2)]), 'A', 1, 'close');
  expect(get(p, 'B').start).toBe(1);
});

test('leave the gap on shorten', () => {
  const p = resizeUnit(plan([u('A', 0, 3), u('B', 3, 2)]), 'A', 1, 'leave');
  expect(get(p, 'B').start).toBe(3);
});

test('remove with close', () => {
  const p = removeUnit(plan([u('A', 0, 3), u('B', 3, 2)]), 'A', 'close');
  expect(p.units.map((x) => x.id)).toEqual(['B']);
  expect(get(p, 'B').start).toBe(0);
});

test('remove with leave', () => {
  const p = removeUnit(plan([u('A', 0, 3), u('B', 3, 2)]), 'A', 'leave');
  expect(get(p, 'B').start).toBe(3);
});

test('moving a unit with push shifts later units', () => {
  const p = moveUnit(plan([u('A', 0, 2), u('B', 2, 2)]), 'A', 1, 'push');
  expect(get(p, 'A').start).toBe(1);
  expect(get(p, 'B').start).toBe(3);
});

test('integrated unit pushes both lanes', () => {
  const p = moveUnit(
    plan([u('I', 2, 2, { subjectIds: ['math', 'sci'] }), u('M', 4, 1), u('S', 4, 1, { subjectIds: ['sci'] })]),
    'I', 3, 'push',
  );
  expect(get(p, 'M').start).toBe(5);
  expect(get(p, 'S').start).toBe(5);
});

test('propagation through an integrated unit', () => {
  const p = resizeUnit(
    plan([u('A', 0, 2), u('J', 2, 2, { subjectIds: ['math', 'sci'] }), u('K', 4, 1, { subjectIds: ['sci'] })]),
    'A', 3, 'push',
  );
  expect(get(p, 'J').start).toBe(3);
  expect(get(p, 'K').start).toBe(5);
});

test('pushed past the year is kept (Review Focus 5)', () => {
  const p = resizeUnit(plan([u('A', 0, 2), u('B', 10, 2)]), 'A', 4, 'push');
  expect(get(p, 'B').start).toBe(12);
  expect(p.units).toHaveLength(2);
});

test('events never move and are ignored for collisions', () => {
  const base = plan([u('A', 0, 2), u('B', 2, 2)]);
  base.events = [newEvent({ id: 'E', start: 3, end: 5 })];
  const p = resizeUnit(base, 'A', 3, 'push');
  expect(p.events[0]).toMatchObject({ start: 3, end: 5 });
  expect(get(p, 'B').start).toBe(3);
});

test('moved unit is placed exactly where asked', () => {
  const p = moveUnit(plan([u('A', 0, 2), u('P', 4, 2, { pinned: true })]), 'A', 4, 'only');
  expect(get(p, 'A').start).toBe(4);
});

test('move snaps a break start to the next teaching week', () => {
  const p = moveUnit(plan([u('A', 0, 2)], [3]), 'A', 3, 'only');
  expect(get(p, 'A').start).toBe(4);
});

test('affectedByShift', () => {
  const p = plan([u('A', 0, 2), u('B', 2, 2), u('C', 5, 2)]);
  expect(affectedByShift(p, 'A', 0, 3)).toEqual(['B', 'C']);
  expect(affectedByShift(p, 'C', 5, 3)).toEqual([]);
  expect(affectedByShift(p, 'A', 0, 2)).toEqual([]);
});

test('relayout after a new break (Review Focus 4)', () => {
  const base = plan([u('A', 0, 2), u('B', 2, 2), u('P', 1, 1, { subjectIds: ['sci'], pinned: true })]);
  base.weeks[1].isBreak = true;
  const p = relayout(base);
  expect(unitEnd(p.weeks, get(p, 'A').start, 2)).toBe(2);
  expect(get(p, 'B').start).toBe(3);
  expect(get(p, 'P').start).toBe(1);
});

test('relayout moves a unit off a break start', () => {
  const base = plan([u('A', 2, 1)]);
  base.weeks[2].isBreak = true;
  expect(get(relayout(base), 'A').start).toBe(3);
});

test('input plan is not mutated', () => {
  const base = plan([u('A', 0, 2), u('B', 2, 2)]);
  const snapshot = JSON.stringify(base);
  resizeUnit(base, 'A', 3, 'push');
  expect(JSON.stringify(base)).toBe(snapshot);
});

test('relayout keeps overlaps the teacher already accepted', () => {
  const base = plan([u('A', 0, 3), u('X', 1, 1), u('B', 4, 1)]); // X deliberately overlaps A
  const prevWeeks = base.weeks.map((w) => ({ ...w }));
  base.weeks[2].isBreak = true;
  const p = relayout(base, prevWeeks);
  expect(get(p, 'X').start).toBe(1);
  expect(get(p, 'B').start).toBe(4); // A now covers 0, 1, 3 — B at 4 is still clear
  expect(get(relayout(base), 'X').start).toBe(4); // without history, X is moved after A
});
