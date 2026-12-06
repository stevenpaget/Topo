import type { Plan, Unit, Week } from './types';
import { addTeachingWeeks, snapToTeaching, teachingOffset, unitEnd } from './weeks';

export type ShiftMode = 'push' | 'only';
export type GapMode = 'close' | 'leave';

const sharesLane = (a: Unit, b: Unit) => a.subjectIds.some((s) => b.subjectIds.includes(s));
const span = (weeks: Week[], x: Unit) => [x.start, unitEnd(weeks, x.start, x.length)] as const;
const overlaps = (weeks: Week[], a: Unit, b: Unit) => {
  const [as, ae] = span(weeks, a);
  const [bs, be] = span(weeks, b);
  return as <= be && bs <= ae;
};


export function laneUnits(plan: Plan, subjectId: string): Unit[] {
  return plan.units
    .filter((x) => x.subjectIds.includes(subjectId))
    .sort((a, b) => a.start - b.start || a.name.localeCompare(b.name));
}

function cloneUnits(plan: Plan): Unit[] {
  return plan.units.map((x) => ({ ...x }));
}

/**
 * Shift flowing units after `origin` (in every lane it occupies, propagating through
 * integrated units) by `delta` teaching weeks. Returns the ids that were shifted.
 */
function shiftLater(weeks: Week[], units: Unit[], origin: Unit, originStart: number, delta: number): Set<string> {
  const origStart = new Map(units.map((x) => [x.id, x.start]));
  origStart.set(origin.id, originStart);
  const shifted = new Set<string>([origin.id]);
  const queue: Unit[] = [origin];
  while (queue.length) {
    const src = queue.shift()!;
    const srcStart = origStart.get(src.id)!;
    for (const v of units) {
      if (shifted.has(v.id) || v.pinned || !sharesLane(src, v)) continue;
      if (origStart.get(v.id)! <= srcStart) continue;
      v.start = addTeachingWeeks(weeks, snapToTeaching(weeks, v.start), delta);
      shifted.add(v.id);
      if (v.subjectIds.length > 1) queue.push(v);
    }
  }
  shifted.delete(origin.id);
  return shifted;
}

/**
 * Move each candidate (in start order) past any unit in a shared lane that it overlaps,
 * except pairs listed in `ignore` (overlaps the teacher already accepted).
 */
function resolve(weeks: Week[], units: Unit[], candidates: Set<string>, ignore: Set<string> = new Set()): void {
  const order = units.filter((x) => candidates.has(x.id)).sort((a, b) => a.start - b.start);
  const placed = new Set<string>();
  for (const c of order) {
    let guard = 0;
    for (;;) {
      const blocker = units.find(
        (b) =>
          b.id !== c.id &&
          (!candidates.has(b.id) || placed.has(b.id)) &&
          sharesLane(b, c) &&
          !ignore.has(pairKey(b.id, c.id)) &&
          overlaps(weeks, b, c),
      );
      if (!blocker || ++guard > 1000) break;
      c.start = snapToTeaching(weeks, span(weeks, blocker)[1] + 1);
    }
    placed.add(c.id);
  }
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function change(plan: Plan, unitId: string, newStart: number, newLength: number, push: boolean): Plan {
  const units = cloneUnits(plan);
  const u = units.find((x) => x.id === unitId);
  if (!u) return plan;
  const oldStart = u.start;
  const oldEnd = unitEnd(plan.weeks, u.start, u.length);
  u.start = snapToTeaching(plan.weeks, newStart);
  u.length = Math.max(1, Math.round(newLength));
  if (push) {
    const delta = teachingOffset(plan.weeks, oldEnd, unitEnd(plan.weeks, u.start, u.length));
    if (delta !== 0) {
      const shifted = shiftLater(plan.weeks, units, u, oldStart, delta);
      resolve(plan.weeks, units, shifted);
    }
  }
  return { ...plan, units };
}

export function affectedByShift(plan: Plan, unitId: string, newStart: number, newLength: number): string[] {
  const before = new Map(plan.units.map((x) => [x.id, x.start]));
  const after = change(plan, unitId, newStart, newLength, true);
  return after.units
    .filter((x) => x.id !== unitId && x.start !== before.get(x.id))
    .sort((a, b) => before.get(a.id)! - before.get(b.id)!)
    .map((x) => x.id);
}

export function moveUnit(plan: Plan, unitId: string, newStart: number, mode: ShiftMode): Plan {
  const u = plan.units.find((x) => x.id === unitId);
  if (!u) return plan;
  return change(plan, unitId, newStart, u.length, mode === 'push');
}

export function resizeUnit(plan: Plan, unitId: string, newLength: number, mode: ShiftMode | GapMode): Plan {
  const u = plan.units.find((x) => x.id === unitId);
  if (!u) return plan;
  return change(plan, unitId, u.start, newLength, mode === 'push' || mode === 'close');
}

export function removeUnit(plan: Plan, unitId: string, mode: GapMode): Plan {
  const units = cloneUnits(plan);
  const u = units.find((x) => x.id === unitId);
  if (!u) return plan;
  if (mode === 'close') {
    const shifted = shiftLater(plan.weeks, units, u, u.start, -u.length);
    const rest = units.filter((x) => x.id !== unitId);
    resolve(plan.weeks, rest, shifted);
    return { ...plan, units: rest };
  }
  return { ...plan, units: units.filter((x) => x.id !== unitId) };
}

/**
 * Re-lay flowing units after the week list changed (e.g. a break was added).
 * Overlaps that already existed under `prevWeeks` are left alone.
 */
export function relayout(plan: Plan, prevWeeks?: Week[]): Plan {
  const ignore = new Set<string>();
  if (prevWeeks) {
    for (const a of plan.units)
      for (const b of plan.units)
        if (a.id < b.id && sharesLane(a, b) && overlaps(prevWeeks, a, b)) ignore.add(pairKey(a.id, b.id));
  }
  const units = cloneUnits(plan);
  const flowing = new Set<string>();
  for (const x of units) {
    if (x.pinned) continue;
    x.start = snapToTeaching(plan.weeks, x.start);
    flowing.add(x.id);
  }
  resolve(plan.weeks, units, flowing, ignore);
  return { ...plan, units };
}
