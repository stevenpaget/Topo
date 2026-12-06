import { parseYearText, planToYearText } from '../../src/model/yearText';

const SAMPLE = `# 2026-27
First Monday: 2026-08-31
Last day: 2027-06-24
Break: 2026-11-09 · No school
Break: 2026-12-21 · Winter break
Break: 2026-12-28

## Week notes
wk 2: Sep 7 Labour Day

## Themes
Sense of Belonging · wk 1–6
Supporting Adaptability · wk 7–10

## Social Studies
U1 State Building · wk 1–15
  outcomes: SS7.TP1.1, SS7.TP1.2
  note: Anchor: Canada mapping assignment
  sub: Confederation story
  - wk 2: Confederation conferences and the BNA Act
  - wk 11: Treaties
  - Timeline task
U2 Systems of Government · wk 16-17 · pinned

## Math 7
C25K stats · wk 11–13 · with: PE

## Events
Bikepacking camp · wk 5 · capstone · Sep 29–Oct 2
Mobile Days · wk 9–10 · trip
Santa Shuffle 5 km · wk 13
`;

const week = (p: ReturnType<typeof parseYearText>['plan'], i: number) => p!.weeks[i];

test('builds the calendar, breaks and week notes; wk numbers count teaching weeks', () => {
  const { plan, errors, warnings } = parseYearText(SAMPLE);
  expect(errors).toEqual([]);
  expect(warnings).toEqual([]);
  expect(plan!.yearLabel).toBe('2026-27');
  expect(week(plan, 0).mondayISO).toBe('2026-08-31');
  expect(plan!.weeks.filter((w) => w.isBreak).map((w) => [w.mondayISO, w.note])).toEqual([
    ['2026-11-09', 'No school'],
    ['2026-12-21', 'Winter break'],
    ['2026-12-28', ''],
  ]);
  expect(week(plan, 1).note).toBe('Sep 7 Labour Day');
});

test('places units by teaching week, skipping breaks, with lessons, outcomes, notes and integration', () => {
  const { plan } = parseYearText(SAMPLE);
  const u1 = plan!.units.find((u) => u.name === 'U1 State Building')!;
  const social = plan!.subjects.find((s) => s.name === 'Social Studies')!;
  expect(u1.subjectIds).toEqual([social.id]);
  expect(u1.start).toBe(0);
  expect(u1.length).toBe(15);
  expect(u1.outcomeCodes).toEqual(['SS7.TP1.1', 'SS7.TP1.2']);
  expect(u1.notes).toBe('Anchor: Canada mapping assignment');
  expect(u1.subheadings).toEqual(['Confederation story']);
  expect(u1.lessons.map((l) => [l.title, l.weekOffset])).toEqual([
    ['Confederation conferences and the BNA Act', 1],
    ['Treaties', 10],
    ['Timeline task', null],
  ]);
  const u2 = plan!.units.find((u) => u.name === 'U2 Systems of Government')!;
  expect(plan!.weeks[u2.start].mondayISO).toBe('2027-01-04'); // wk 16 falls after the November and winter breaks
  expect(u2.length).toBe(2);
  expect(u2.pinned).toBe(true);
  const c25k = plan!.units.find((u) => u.name === 'C25K stats')!;
  expect(c25k.subjectIds.map((id) => plan!.subjects.find((s) => s.id === id)!.name)).toEqual(['Math 7', 'PE']);
});

test('themes and events land on the right weeks', () => {
  const { plan } = parseYearText(SAMPLE);
  expect(plan!.themes.map((t) => [t.name, t.start, t.end])).toEqual([
    ['Sense of Belonging', 0, 5],
    ['Supporting Adaptability', 6, 9],
  ]);
  const ev = (n: string) => plan!.events.find((e) => e.name === n)!;
  expect([ev('Bikepacking camp').start, ev('Bikepacking camp').type, ev('Bikepacking camp').datesText]).toEqual([4, 'capstone', 'Sep 29–Oct 2']);
  expect([ev('Mobile Days').start, ev('Mobile Days').end]).toEqual([8, 9]);
  expect(ev('Santa Shuffle 5 km').start).toBe(13); // wk 13 is after the Nov 9 break
  expect(ev('Santa Shuffle 5 km').type).toBe('school');
});

test('an unknown subject is added to the year, with a warning', () => {
  const { plan, warnings } = parseYearText('First Monday: 2026-08-31\nLast day: 2027-06-24\n\n## Drama\nScenes · wk 1–2\n');
  expect(plan!.subjects.at(-1)!.name).toBe('Drama');
  expect(warnings).toEqual(['“Drama” is not one of the default classes — added it.']);
});

test('reports what it could not read, with line numbers, and clamps weeks past the end', () => {
  const text = 'First Monday: 2026-08-31\nLast day: 2026-10-30\n\n## Science\nStructures · wk 8–12\nthis line means nothing\n';
  const { plan, warnings } = parseYearText(text);
  expect(plan!.units[0].length).toBe(2);
  expect(warnings).toEqual(['Line 5: wk 12 is past the last teaching week (9) — shortened.', 'Line 6: not understood — skipped: “this line means nothing”']);
});

test('needs a Monday start and a last day', () => {
  expect(parseYearText('First Monday: 2026-09-01\nLast day: 2027-06-24').errors).toEqual(['First Monday must be a Monday (2026-09-01 is not).']);
  expect(parseYearText('## Science').errors).toEqual(['Missing “First Monday: YYYY-MM-DD”.', 'Missing “Last day: YYYY-MM-DD”.']);
});

test('export writes the same format and reads back to the same plan shape', () => {
  const { plan } = parseYearText(SAMPLE);
  const text = planToYearText(plan!);
  expect(text).toContain('U1 State Building · wk 1–15');
  expect(text).toContain('  - wk 11: Treaties');
  const again = parseYearText(text);
  expect(again.errors).toEqual([]);
  const shape = (p: typeof plan) => ({
    weeks: p!.weeks.map((w) => [w.mondayISO, w.isBreak, w.note]),
    units: p!.units.map((u) => [u.name, u.start, u.length, u.pinned, u.outcomeCodes, u.notes, u.subheadings, u.lessons.map((l) => [l.title, l.weekOffset])]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    events: p!.events.map((e) => [e.name, e.start, e.end, e.type, e.datesText]),
    themes: p!.themes.map((t) => [t.name, t.start, t.end]),
  });
  expect(shape(again.plan)).toEqual(shape(plan));
});

test('names may themselves contain “·”; the first wk field ends the name', () => {
  const { plan, warnings } = parseYearText('First Monday: 2026-08-31\nLast day: 2027-06-24\n\n## Wellness\nSAF · FL — field cooking · wk 10\n\n## Events\nCamp · day 1 · wk 5 · trip\n');
  expect(warnings).toEqual([]);
  expect(plan!.units[0].name).toBe('SAF · FL — field cooking');
  expect(plan!.events[0].name).toBe('Camp · day 1');
});
