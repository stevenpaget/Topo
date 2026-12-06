import { newPlan, layThemes, newUnit, newEvent, newLesson, defaultSubjects, R2_THEMES } from '../../src/model/defaults';
import { buildWeeks } from '../../src/model/weeks';
import { SCHEMA_VERSION } from '../../src/model/types';

test('newPlan builds a year with defaults', () => {
  const p = newPlan('2027-08-30', '2028-06-30');
  expect(p.schemaVersion).toBe(SCHEMA_VERSION);
  expect(p.yearLabel).toBe('2027-28');
  expect(p.subjects.map((s) => s.name)).toEqual([
    'Math 7', 'Math 8', 'Science', 'Social Studies', 'Language Arts', 'PE', 'Wellness', 'Peaks / Outdoor Ed', 'Career Ed',
  ]);
  expect(p.subjects[0]).toMatchObject({ accent: '#1D9E75', fill: '#E1F5EE', text: '#085041' });
  expect(p.subjects[2].accent).toBe('#639922');
  expect(p.subjects[5].accent).toBe('#D85A30');
  expect(p.subjects[6].accent).toBe('#5F5E5A');
  expect(p.themes.map((t) => t.name)).toEqual([...R2_THEMES]);
  expect(p.themes[0]).toMatchObject({ start: 0, end: 4 });
  expect(p.themes[1]).toMatchObject({ start: 5, end: 9 });
  expect(p.units).toEqual([]);
  expect(p.events).toEqual([]);
});

test('subject ids are unique', () => {
  const ids = defaultSubjects().map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('layThemes skips break weeks and truncates at the year end', () => {
  const weeks = buildWeeks('2027-08-30', '2027-11-26'); // 13 weeks
  weeks[3].isBreak = true;
  const t = layThemes(weeks);
  expect(t[0]).toMatchObject({ start: 0, end: 5 });
  expect(t[1]).toMatchObject({ start: 6, end: 10 });
  expect(t[2]).toMatchObject({ start: 11, end: 12 });
  expect(t).toHaveLength(3);
});

test('newUnit fills defaults and names blanks', () => {
  const u = newUnit({ subjectIds: ['s'], start: 0, name: '  ' });
  expect(u).toMatchObject({ name: 'Untitled unit', length: 1, pinned: false, subheadings: [], lessons: [], themeNotes: {} });
  expect(u.id).toBeTruthy();
});

test('newEvent and newLesson defaults', () => {
  expect(newEvent({ start: 3 })).toMatchObject({ name: 'Untitled event', type: 'school', start: 3, end: 3, links: [] });
  expect(newLesson()).toMatchObject({ title: '', weekOffset: null, done: false });
});
