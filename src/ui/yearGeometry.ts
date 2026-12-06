import type { Unit, Week } from '../model/types';
import { unitEnd } from '../model/weeks';

export const WEEK_PX_MIN = 22;
export const WEEK_PX_MAX = 60;
export const WEEK_PX_DEFAULT = 36;

export function barColumns(weeks: Week[], unit: Unit): { from: number; to: number } {
  const end = Math.min(unitEnd(weeks, unit.start, unit.length), weeks.length - 1);
  return { from: unit.start + 1, to: end + 1 };
}

export function beyondYear(weeks: Week[], unit: Unit): boolean {
  return unit.start >= weeks.length;
}

export function pxToWeekDelta(dx: number, weekPx: number): number {
  return Math.round(dx / weekPx) || 0;
}

export function currentWeekIndex(weeks: Week[], today: Date): number {
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  for (let i = 0; i < weeks.length; i++) {
    const [y, m, d] = weeks[i].mondayISO.split('-').map(Number);
    const mon = Date.UTC(y, m - 1, d);
    if (t >= mon && t < mon + 7 * 86_400_000) return i;
  }
  return -1;
}
