import { SCHEMA_VERSION, type Plan } from './types';

export class MigrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MigrationError';
  }
}

/** Upgrade functions keyed by the version they upgrade FROM. */
const migrations: Record<number, (p: any) => any> = {};

const arr = (v: unknown) => (Array.isArray(v) ? v : []);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {});

function normalise(p: any): Plan {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: str(p.id),
    yearLabel: str(p.yearLabel),
    weeks: arr(p.weeks).map((w: any) => ({ mondayISO: str(w.mondayISO), label: str(w.label), isBreak: !!w.isBreak, note: str(w.note) })),
    subjects: arr(p.subjects).map((s: any) => ({ id: str(s.id), name: str(s.name), accent: str(s.accent), fill: str(s.fill), text: str(s.text) })),
    units: arr(p.units).map((u: any) => ({
      id: str(u.id),
      name: str(u.name) || 'Untitled unit',
      subjectIds: arr(u.subjectIds),
      start: Number(u.start) || 0,
      length: Math.max(1, Number(u.length) || 1),
      pinned: !!u.pinned,
      subheadings: arr(u.subheadings),
      notes: str(u.notes),
      links: arr(u.links),
      outcomeCodes: arr(u.outcomeCodes),
      prompt: str(u.prompt),
      flagIds: arr(u.flagIds),
      lessons: arr(u.lessons).map((l: any) => ({
        id: str(l.id),
        title: str(l.title),
        weekOffset: typeof l.weekOffset === 'number' ? l.weekOffset : null,
        outcomeCodes: arr(l.outcomeCodes),
        prompt: str(l.prompt),
        notes: str(l.notes),
        done: !!l.done,
      })),
      themeNotes: obj(u.themeNotes),
    })),
    events: arr(p.events).map((e: any) => ({
      id: str(e.id),
      name: str(e.name) || 'Untitled event',
      type: ['capstone', 'trip', 'non-instructional', 'school'].includes(e.type) ? e.type : 'school',
      start: Number(e.start) || 0,
      end: Math.max(Number(e.end) || 0, Number(e.start) || 0),
      datesText: str(e.datesText),
      notes: str(e.notes),
      links: arr(e.links),
      unitIds: arr(e.unitIds),
      flagIds: arr(e.flagIds),
    })),
    themes: arr(p.themes).map((t: any) => ({
      id: str(t.id),
      name: str(t.name) || 'Untitled theme',
      start: Number(t.start) || 0,
      end: Math.max(Number(t.end) || 0, Number(t.start) || 0),
      description: str(t.description),
      journalPrompts: arr(t.journalPrompts),
      reflectionTools: arr(t.reflectionTools),
      capstoneEventId: typeof t.capstoneEventId === 'string' ? t.capstoneEventId : null,
      notes: str(t.notes),
    })),
    flags: arr(p.flags),
    outcomes: arr(p.outcomes)
      .map((o: any) => ({
        subject: str(o?.subject),
        strand: str(o?.strand),
        learningOutcome: str(o?.learningOutcome),
        code: str(o?.code).trim(),
        description: str(o?.description),
      }))
      .filter((o: { code: string }) => o.code),
  };
}

export function migrate(raw: unknown): { plan: Plan; migrated: boolean } {
  const p = raw as any;
  if (!p || typeof p !== 'object' || typeof p.schemaVersion !== 'number' || !Array.isArray(p.weeks)) {
    throw new MigrationError('Not a Topo file');
  }
  if (p.schemaVersion > SCHEMA_VERSION) {
    throw new MigrationError('Made by a newer version of Topo — refresh the page');
  }
  let current = p;
  let migrated = false;
  for (let v = p.schemaVersion; v < SCHEMA_VERSION; v++) {
    const step = migrations[v];
    if (!step) throw new MigrationError(`No upgrade from version ${v}`);
    current = step(current);
    migrated = true;
  }
  return { plan: normalise(current), migrated };
}
