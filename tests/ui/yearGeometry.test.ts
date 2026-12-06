import { barColumns, beyondYear, pxToWeekDelta, currentWeekIndex } from '../../src/ui/yearGeometry';
import { buildWeeks } from '../../src/model/weeks';
import { newUnit } from '../../src/model/defaults';

const weeks = buildWeeks('2026-08-31', '2026-11-20'); // 12 weeks
weeks[2].isBreak = true;

test('barColumns spans teaching weeks, 1-based inclusive', () => {
  expect(barColumns(weeks, newUnit({ subjectIds: ['s'], start: 1, length: 3 }))).toEqual({ from: 2, to: 5 });
});

test('barColumns clamps to the last week', () => {
  expect(barColumns(weeks, newUnit({ subjectIds: ['s'], start: 10, length: 4 }))).toEqual({ from: 11, to: 12 });
});

test('beyondYear', () => {
  expect(beyondYear(weeks, newUnit({ subjectIds: ['s'], start: 12 }))).toBe(true);
  expect(beyondYear(weeks, newUnit({ subjectIds: ['s'], start: 11 }))).toBe(false);
});

test('pxToWeekDelta rounds to the nearest week and never returns -0', () => {
  expect(pxToWeekDelta(55, 36)).toBe(2);
  expect(pxToWeekDelta(-17, 36)).toBe(0);
  expect(pxToWeekDelta(-19, 36)).toBe(-1);
});

test('currentWeekIndex', () => {
  expect(currentWeekIndex(weeks, new Date('2026-09-09T12:00:00'))).toBe(1);
  expect(currentWeekIndex(weeks, new Date('2026-09-13T12:00:00'))).toBe(1); // Sunday still that week
  expect(currentWeekIndex(weeks, new Date('2026-08-01T12:00:00'))).toBe(-1);
  expect(currentWeekIndex(weeks, new Date('2027-01-05T12:00:00'))).toBe(-1);
});
