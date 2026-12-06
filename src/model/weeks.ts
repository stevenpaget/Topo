import type { Lesson, Unit, Week } from './types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86_400_000;

function parseISO(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function toISO(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function label(mondayMs: number): string {
  const mon = new Date(mondayMs);
  const fri = new Date(mondayMs + 4 * DAY_MS);
  const a = `${MONTHS[mon.getUTCMonth()]} ${mon.getUTCDate()}`;
  const b = mon.getUTCMonth() === fri.getUTCMonth() ? `${fri.getUTCDate()}` : `${MONTHS[fri.getUTCMonth()]} ${fri.getUTCDate()}`;
  return `${a}–${b}`;
}

export function buildWeeks(firstMondayISO: string, lastDayISO: string): Week[] {
  const first = parseISO(firstMondayISO);
  if (Number.isNaN(first) || new Date(first).getUTCDay() !== 1) {
    throw new Error('First day must be a Monday');
  }
  const last = parseISO(lastDayISO);
  const weeks: Week[] = [];
  for (let ms = first; ms <= last; ms += 7 * DAY_MS) {
    weeks.push({ mondayISO: toISO(ms), label: label(ms), isBreak: false, note: '' });
  }
  return weeks;
}

export function yearLabelFor(firstMondayISO: string): string {
  const y = Number(firstMondayISO.slice(0, 4));
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

export function isTeaching(weeks: Week[], i: number): boolean {
  return i >= weeks.length || !weeks[i]?.isBreak;
}

export function snapToTeaching(weeks: Week[], i: number): number {
  let j = Math.max(0, i);
  while (!isTeaching(weeks, j)) j++;
  return j;
}

export function addTeachingWeeks(weeks: Week[], i: number, n: number): number {
  let j = i;
  if (n >= 0) {
    for (let k = 0; k < n; k++) {
      j++;
      while (!isTeaching(weeks, j)) j++;
    }
    return j;
  }
  for (let k = 0; k < -n; k++) {
    let prev = j - 1;
    while (prev >= 0 && !isTeaching(weeks, prev)) prev--;
    if (prev < 0) break;
    j = prev;
  }
  return j;
}

export function unitEnd(weeks: Week[], start: number, length: number): number {
  return addTeachingWeeks(weeks, start, Math.max(1, length) - 1);
}

export function weekOfLesson(weeks: Week[], unit: Unit, lesson: Lesson): number | null {
  if (lesson.weekOffset === null) return null;
  return addTeachingWeeks(weeks, unit.start, lesson.weekOffset);
}

/** Signed count of teaching weeks moving from week a to week b. */
export function teachingOffset(weeks: Week[], a: number, b: number): number {
  if (a === b) return 0;
  const [lo, hi, sign] = a < b ? [a, b, 1] : [b, a, -1];
  let n = 0;
  for (let i = lo + 1; i <= hi; i++) if (isTeaching(weeks, i)) n++;
  return n * sign;
}
