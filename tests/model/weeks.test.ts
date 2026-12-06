import { buildWeeks, yearLabelFor, unitEnd, addTeachingWeeks, snapToTeaching, isTeaching, weekOfLesson } from '../../src/model/weeks';
import { newUnit, newLesson } from '../../src/model/defaults';

test('buildWeeks labels Monday–Friday spans', () => {
  const w = buildWeeks('2026-08-31', '2026-09-18');
  expect(w.map((x) => x.label)).toEqual(['Aug 31–Sep 4', 'Sep 7–11', 'Sep 14–18']);
  expect(w[0]).toEqual({ mondayISO: '2026-08-31', label: 'Aug 31–Sep 4', isBreak: false, note: '' });
});

test('buildWeeks includes the week containing the last day', () => {
  expect(buildWeeks('2027-08-30', '2028-06-30')).toHaveLength(44);
});

test('buildWeeks rejects a non-Monday start', () => {
  expect(() => buildWeeks('2026-09-01', '2026-09-18')).toThrow();
});

test('yearLabelFor', () => {
  expect(yearLabelFor('2027-08-30')).toBe('2027-28');
  expect(yearLabelFor('2099-08-31')).toBe('2099-00');
});

describe('teaching-week arithmetic', () => {
  const weeks = buildWeeks('2026-08-31', '2026-10-09'); // 6 weeks
  weeks[2].isBreak = true;

  test('unit length skips break weeks (spec §7.2)', () => {
    expect(unitEnd(weeks, 1, 3)).toBe(4); // weeks 1, 3, 4
  });
  test('addTeachingWeeks forwards and backwards', () => {
    expect(addTeachingWeeks(weeks, 1, 1)).toBe(3);
    expect(addTeachingWeeks(weeks, 3, -1)).toBe(1);
    expect(addTeachingWeeks(weeks, 0, -5)).toBe(0);
    expect(addTeachingWeeks(weeks, 4, 0)).toBe(4);
  });
  test('snapToTeaching', () => {
    expect(snapToTeaching(weeks, 2)).toBe(3);
    expect(snapToTeaching(weeks, 1)).toBe(1);
  });
  test('beyond the year counts as teaching', () => {
    expect(isTeaching(weeks, 99)).toBe(true);
    expect(isTeaching(weeks, 2)).toBe(false);
    expect(unitEnd(weeks, 5, 3)).toBe(7);
  });
  test('weekOfLesson is relative to unit start', () => {
    const u = newUnit({ subjectIds: ['s'], start: 1, length: 3 });
    expect(weekOfLesson(weeks, u, newLesson({ weekOffset: 1 }))).toBe(3);
    expect(weekOfLesson(weeks, u, newLesson({ weekOffset: null }))).toBeNull();
  });
});
