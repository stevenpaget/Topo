import type { Lesson, Outcome, Plan, Subject, Theme, TopoEvent, Unit, Week } from './types';
import { moveUnit, relayout, removeUnit, resizeUnit, type GapMode, type ShiftMode } from './schedule';

export type PlanAction =
  | { type: 'unit/add'; unit: Unit }
  | { type: 'unit/update'; id: string; patch: Partial<Omit<Unit, 'id' | 'start' | 'length'>> }
  | { type: 'unit/move'; id: string; start: number; mode: ShiftMode }
  | { type: 'unit/resize'; id: string; length: number; mode: ShiftMode | GapMode }
  | { type: 'unit/remove'; id: string; mode: GapMode }
  | { type: 'lesson/add'; unitId: string; lesson: Lesson }
  | { type: 'lesson/update'; unitId: string; id: string; patch: Partial<Omit<Lesson, 'id'>> }
  | { type: 'lesson/remove'; unitId: string; id: string }
  | { type: 'event/add'; event: TopoEvent }
  | { type: 'event/update'; id: string; patch: Partial<Omit<TopoEvent, 'id'>> }
  | { type: 'event/remove'; id: string }
  | { type: 'theme/add'; theme: Theme }
  | { type: 'theme/update'; id: string; patch: Partial<Omit<Theme, 'id'>> }
  | { type: 'theme/remove'; id: string }
  | { type: 'week/update'; index: number; patch: Partial<Pick<Week, 'note' | 'isBreak'>> }
  | { type: 'subject/update'; id: string; patch: Partial<Omit<Subject, 'id'>> }
  | { type: 'outcomes/replace'; outcomes: Outcome[] }
  | { type: 'plan/replace'; plan: Plan };

function named<T extends { name?: string }>(patch: T, fallback: string): T {
  if (patch.name !== undefined && !patch.name.trim()) return { ...patch, name: fallback };
  return patch;
}

function mapUnit(plan: Plan, id: string, fn: (u: Unit) => Unit): Plan {
  return { ...plan, units: plan.units.map((u) => (u.id === id ? fn(u) : u)) };
}

function spanFix<T extends { start: number; end: number }>(x: T): T {
  return x.end < x.start ? { ...x, end: x.start } : x;
}

export function planReducer(plan: Plan, action: PlanAction): Plan {
  switch (action.type) {
    case 'unit/add':
      return { ...plan, units: [...plan.units, action.unit] };
    case 'unit/update':
      return mapUnit(plan, action.id, (u) => ({ ...u, ...named(action.patch, 'Untitled unit') }));
    case 'unit/move':
      return moveUnit(plan, action.id, action.start, action.mode);
    case 'unit/resize':
      return resizeUnit(plan, action.id, action.length, action.mode);
    case 'unit/remove':
      return removeUnit(plan, action.id, action.mode);
    case 'lesson/add':
      return mapUnit(plan, action.unitId, (u) => ({ ...u, lessons: [...u.lessons, action.lesson] }));
    case 'lesson/update':
      return mapUnit(plan, action.unitId, (u) => ({
        ...u,
        lessons: u.lessons.map((l) => (l.id === action.id ? { ...l, ...action.patch } : l)),
      }));
    case 'lesson/remove':
      return mapUnit(plan, action.unitId, (u) => ({ ...u, lessons: u.lessons.filter((l) => l.id !== action.id) }));
    case 'event/add':
      return { ...plan, events: [...plan.events, spanFix(action.event)] };
    case 'event/update':
      return {
        ...plan,
        events: plan.events.map((e) => (e.id === action.id ? spanFix({ ...e, ...named(action.patch, 'Untitled event') }) : e)),
      };
    case 'event/remove':
      return {
        ...plan,
        events: plan.events.filter((e) => e.id !== action.id),
        themes: plan.themes.map((t) => (t.capstoneEventId === action.id ? { ...t, capstoneEventId: null } : t)),
      };
    case 'theme/add':
      return { ...plan, themes: [...plan.themes, spanFix(action.theme)] };
    case 'theme/update':
      return {
        ...plan,
        themes: plan.themes.map((t) => (t.id === action.id ? spanFix({ ...t, ...named(action.patch, 'Untitled theme') }) : t)),
      };
    case 'theme/remove':
      return {
        ...plan,
        themes: plan.themes.filter((t) => t.id !== action.id),
        units: plan.units.map((u) => {
          if (!(action.id in u.themeNotes)) return u;
          const { [action.id]: _removed, ...rest } = u.themeNotes;
          return { ...u, themeNotes: rest };
        }),
      };
    case 'week/update': {
      const prevWeeks = plan.weeks;
      const weeks = prevWeeks.map((w, i) => (i === action.index ? { ...w, ...action.patch } : w));
      const next = { ...plan, weeks };
      const breakChanged = action.patch.isBreak !== undefined && action.patch.isBreak !== prevWeeks[action.index]?.isBreak;
      return breakChanged ? relayout(next, prevWeeks) : next;
    }
    case 'subject/update':
      return { ...plan, subjects: plan.subjects.map((s) => (s.id === action.id ? { ...s, ...action.patch } : s)) };
    case 'outcomes/replace':
      return { ...plan, outcomes: action.outcomes };
    case 'plan/replace':
      return action.plan;
  }
}
