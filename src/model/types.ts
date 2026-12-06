export const SCHEMA_VERSION = 1;

export interface Plan {
  schemaVersion: number;
  id: string;
  yearLabel: string; // e.g. '2027-28'
  weeks: Week[];
  subjects: Subject[];
  units: Unit[];
  events: TopoEvent[];
  themes: Theme[];
  flags: Flag[];
  outcomes: Outcome[]; // this year's curriculum outcomes; each year keeps its own list
}

/** One assessable outcome, in the classroom tool's CSV shape (subject,strand,learning_outcome,code,description). */
export interface Outcome {
  subject: string;
  strand: string;
  learningOutcome: string;
  code: string;
  description: string;
}

export interface Week {
  mondayISO: string;
  label: string;
  isBreak: boolean;
  note: string;
}

export interface Subject {
  id: string;
  name: string;
  accent: string;
  fill: string;
  text: string;
}

export interface Link {
  label: string;
  url: string;
}

export interface Unit {
  id: string;
  name: string;
  subjectIds: string[]; // more than one = integrated
  start: number; // week index
  length: number; // teaching weeks, >= 1
  pinned: boolean;
  subheadings: string[];
  notes: string;
  links: Link[];
  outcomeCodes: string[];
  prompt: string;
  flagIds: string[];
  lessons: Lesson[];
  themeNotes: Record<string, string>; // key = theme id
}

export interface Lesson {
  id: string;
  title: string;
  weekOffset: number | null; // teaching weeks from unit start; null = unscheduled
  outcomeCodes: string[];
  prompt: string;
  notes: string;
  done: boolean;
}

export type EventType = 'capstone' | 'trip' | 'non-instructional' | 'school';

export interface TopoEvent {
  id: string;
  name: string;
  type: EventType;
  start: number; // inclusive week index
  end: number; // inclusive week index
  datesText: string;
  notes: string;
  links: Link[];
  unitIds: string[];
  flagIds: string[];
}

export interface Theme {
  id: string;
  name: string;
  start: number;
  end: number;
  description: string;
  journalPrompts: string[];
  reflectionTools: string[];
  capstoneEventId: string | null;
  notes: string;
}

export interface Flag {
  id: string;
  label: string;
  colour: string;
}
