import { newId } from './ids';
import { SCHEMA_VERSION, type Lesson, type Plan, type Subject, type Theme, type TopoEvent, type Unit, type Week } from './types';
import { addTeachingWeeks, buildWeeks, snapToTeaching, yearLabelFor } from './weeks';

const COLOURS = {
  math: { accent: '#1D9E75', fill: '#E1F5EE', text: '#085041' },
  science: { accent: '#639922', fill: '#EAF3DE', text: '#27500A' },
  social: { accent: '#BA7517', fill: '#FAEEDA', text: '#633806' },
  la: { accent: '#7F77DD', fill: '#EEEDFE', text: '#3C3489' },
  peaks: { accent: '#D85A30', fill: '#FAECE7', text: '#712B13' },
  other: { accent: '#5F5E5A', fill: '#F1EFE8', text: '#2C2C2A' },
} as const;

export const SUBJECT_PALETTES = COLOURS;

export function defaultSubjects(): Subject[] {
  const s = (id: string, name: string, c: keyof typeof COLOURS): Subject => ({ id, name, ...COLOURS[c] });
  return [
    s('math7', 'Math 7', 'math'),
    s('math8', 'Math 8', 'math'),
    s('science', 'Science', 'science'),
    s('social', 'Social Studies', 'social'),
    s('la', 'Language Arts', 'la'),
    s('pe', 'PE', 'peaks'),
    s('wellness', 'Wellness', 'other'),
    s('peaks', 'Peaks / Outdoor Ed', 'peaks'),
    s('career', 'Career Ed', 'other'),
  ];
}

export const R2_THEMES: readonly string[] = [
  'Sense of Belonging',
  'Supporting Adaptability',
  'Positive Identity',
  'Fostering Resourcefulness',
  'Trust & Social Skills',
  'Promoting Optimism & Hope',
  'Celebrating Success',
];

const THEME_WEEKS = 5;

function nameOr(name: string | undefined, fallback: string): string {
  return name && name.trim() ? name : fallback;
}

export function newTheme(partial: Partial<Theme> & { start: number }): Theme {
  return {
    id: newId(),
    description: '',
    journalPrompts: [],
    reflectionTools: [],
    capstoneEventId: null,
    notes: '',
    end: partial.start,
    ...partial,
    name: nameOr(partial.name, 'Untitled theme'),
  };
}

export function layThemes(weeks: Week[]): Theme[] {
  const themes: Theme[] = [];
  let start = snapToTeaching(weeks, 0);
  for (const name of R2_THEMES) {
    if (start >= weeks.length) break;
    const end = Math.min(addTeachingWeeks(weeks, start, THEME_WEEKS - 1), weeks.length - 1);
    themes.push(newTheme({ name, start, end }));
    start = snapToTeaching(weeks, end + 1);
  }
  return themes;
}

export function newPlan(firstMondayISO: string, lastDayISO: string): Plan {
  const weeks = buildWeeks(firstMondayISO, lastDayISO);
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    yearLabel: yearLabelFor(firstMondayISO),
    weeks,
    subjects: defaultSubjects(),
    units: [],
    events: [],
    themes: layThemes(weeks),
    flags: [],
    outcomes: [],
  };
}

export function newUnit(partial: Partial<Unit> & { subjectIds: string[]; start: number }): Unit {
  return {
    id: newId(),
    length: 1,
    pinned: false,
    subheadings: [],
    notes: '',
    links: [],
    outcomeCodes: [],
    prompt: '',
    flagIds: [],
    lessons: [],
    themeNotes: {},
    ...partial,
    name: nameOr(partial.name, 'Untitled unit'),
  };
}

export function newEvent(partial: Partial<TopoEvent> & { start: number }): TopoEvent {
  return {
    id: newId(),
    type: 'school',
    end: partial.start,
    datesText: '',
    notes: '',
    links: [],
    unitIds: [],
    flagIds: [],
    ...partial,
    name: nameOr(partial.name, 'Untitled event'),
  };
}

export function newLesson(partial: Partial<Lesson> = {}): Lesson {
  return { id: newId(), title: '', weekOffset: null, outcomeCodes: [], prompt: '', notes: '', done: false, ...partial };
}
