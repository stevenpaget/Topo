import { outcomesForUnit, subjectMatches, suggestOutcomes } from '../../src/model/outcomeMatch';
import type { Outcome, Plan, Unit } from '../../src/model/types';
import { newUnit } from '../../src/model/defaults';

const o = (subject: string, code: string, description: string, strand = '', learningOutcome = ''): Outcome => ({ subject, strand, learningOutcome, code, description });

test('class names match outcome subjects without mixing grades', () => {
  expect(subjectMatches('Math 7', 'Math 7')).toBe(true);
  expect(subjectMatches('Math 7', 'Math 8')).toBe(false);
  expect(subjectMatches('Science', 'Science 7')).toBe(true);
  expect(subjectMatches('Social Studies', 'Social Studies 7')).toBe(true);
  expect(subjectMatches('PE', 'PE & Wellness 7')).toBe(true);
  expect(subjectMatches('Wellness', 'PE & Wellness 7')).toBe(true);
  expect(subjectMatches('Peaks / Outdoor Ed', 'Peaks Outcomes')).toBe(true);
  expect(subjectMatches('Career Ed', 'Career Ed & Financial Literacy 7')).toBe(true);
  expect(subjectMatches('Science', 'Social Studies 7')).toBe(false);
});

const outcomes = [
  o('Social Studies 7', 'SS7.TP1.1', 'Constructs maps and timelines that show Canada’s shifting political boundaries.'),
  o('Social Studies 7', 'SS7.TP1.2', 'Explains the goals of the Fathers of Confederation.'),
  o('Social Studies 7', 'SS7.SY2.1', 'Sequences key events leading to Confederation.'),
  o('Science 7', 'SC7.D.2', 'Investigates and analyzes forces within structures and forces applied to them.', 'Unit D: Structures and Forces'),
  o('Science 7', 'SC7.C.2', 'Describes the nature of thermal energy.', 'Unit C: Heat and Temperature'),
  o('Career Ed & Financial Literacy 7', 'CF7.CE1.1', 'Explains the difference between jobs and careers.'),
  o('Career Ed & Financial Literacy 7', 'CF7.CE1.2', 'Evaluates how careers align with interests.'),
];
const plan = (units: Unit[]) =>
  ({
    subjects: [
      { id: 'ss', name: 'Social Studies' },
      { id: 'sci', name: 'Science' },
      { id: 'car', name: 'Career Ed' },
    ],
    units,
    outcomes,
  }) as unknown as Plan;

test('outcomesForUnit lists outcomes for every class the unit belongs to', () => {
  const u = newUnit({ name: 'Bridge', subjectIds: ['sci', 'car'], start: 0 });
  expect(outcomesForUnit(plan([u]), u).map((x) => x.code)).toEqual(['SC7.D.2', 'SC7.C.2', 'CF7.CE1.1', 'CF7.CE1.2']);
});

test('codes mentioned in lessons are suggested first, including short forms and ranges', () => {
  const u = newUnit({ name: 'U1 State Building', subjectIds: ['ss'], start: 0 });
  u.lessons = [
    { id: 'a', title: 'Confederation story; goals of the Fathers of Confederation (TP1.2)', weekOffset: 0, outcomeCodes: [], prompt: '', notes: '', done: false },
  ];
  const s = suggestOutcomes(plan([u]), u).map((x) => x.code);
  expect(s[0]).toBe('SS7.TP1.2');
  expect(s).toContain('SS7.SY2.1'); // shares "Confederation"
  const c = newUnit({ name: 'Careers', subjectIds: ['car'], start: 0 });
  c.lessons = [{ id: 'b', title: 'Concept: jobs vs careers; interests & values (CE1.1–1.2)', weekOffset: 0, outcomeCodes: [], prompt: '', notes: '', done: false }];
  expect(suggestOutcomes(plan([c]), c).map((x) => x.code).slice(0, 2)).toEqual(['CF7.CE1.1', 'CF7.CE1.2']);
});

test('word matches use the strand too, and linked or unrelated outcomes are not suggested', () => {
  const u = newUnit({ name: 'Structures & Forces', subjectIds: ['sci'], start: 0, outcomeCodes: [] });
  expect(suggestOutcomes(plan([u]), u).map((x) => x.code)).toEqual(['SC7.D.2']);
  u.outcomeCodes = ['SC7.D.2'];
  expect(suggestOutcomes(plan([u]), u)).toEqual([]);
});
