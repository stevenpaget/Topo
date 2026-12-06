import { SUBJECT_PALETTES, layThemes, newEvent, newLesson, newPlan, newTheme, newUnit } from './defaults';
import { newId } from './ids';
import type { EventType, Plan, Unit, Week } from './types';
import { isTeaching, teachingOffset, unitEnd } from './weeks';

/*
 * Plain-text year format, readable by a teacher and writable by a chat assistant:
 *
 *   # 2026-27
 *   First Monday: 2026-08-31
 *   Last day: 2027-06-24
 *   Break: 2026-12-21 · Winter break
 *   ## Week notes        wk 2: Sep 7 Labour Day
 *   ## Themes            Sense of Belonging · wk 1–6
 *   ## <Class name>      Unit name · wk 1–4 [· with: PE] [· pinned]
 *                          outcomes: A, B | note: … | sub: … | prompt: … | link: label | url
 *                          - wk 2: lesson title    (or "- title" for unscheduled)
 *   ## Events            Name · wk 5[–6] [· capstone|trip|non-instructional|school] [· dates text]
 *
 * "wk N" always counts teaching weeks (break weeks are not numbered), as on a master schedule.
 */

export type YearTextResult = { plan: Plan | null; errors: string[]; warnings: string[] };

const EVENT_TYPES: EventType[] = ['capstone', 'trip', 'non-instructional', 'school'];
const RANGE = /^wk\s*(\d+)(?:\s*(?:–|—|-|to)\s*(\d+))?$/i;
const SEP = /\s+[·|]\s+/;

function weekContaining(weeks: Week[], iso: string): number {
  return weeks.findIndex((w, i) => w.mondayISO <= iso && (i === weeks.length - 1 || weeks[i + 1].mondayISO > iso));
}

function teachingIndexes(weeks: Week[]): number[] {
  return weeks.map((_, i) => i).filter((i) => isTeaching(weeks, i));
}

/** Teaching-week number (1-based) of calendar week i; a break week counts as the next teaching week. */
function teachingNumber(weeks: Week[], i: number): number {
  let n = 0;
  for (let j = 0; j < weeks.length && j <= i; j++) if (isTeaching(weeks, j)) n++;
  return isTeaching(weeks, i) ? n : n + 1;
}

export function parseYearText(text: string): YearTextResult {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const errors: string[] = [];
  const warnings: string[] = [];

  // Pass 1: the calendar header.
  let first = '';
  let last = '';
  const breaks: { iso: string; note: string; line: number }[] = [];
  lines.forEach((raw, i) => {
    const line = raw.trim();
    let m: RegExpMatchArray | null;
    if ((m = /^first monday:\s*(\d{4}-\d{2}-\d{2})/i.exec(line))) first = m[1];
    else if ((m = /^last day:\s*(\d{4}-\d{2}-\d{2})/i.exec(line))) last = m[1];
    else if ((m = /^break:\s*(\d{4}-\d{2}-\d{2})(?:\s*[·|]\s*(.*))?$/i.exec(line))) breaks.push({ iso: m[1], note: (m[2] ?? '').trim(), line: i + 1 });
  });
  if (!first) errors.push('Missing “First Monday: YYYY-MM-DD”.');
  if (!last) errors.push('Missing “Last day: YYYY-MM-DD”.');
  if (errors.length) return { plan: null, errors, warnings };
  if (new Date(`${first}T00:00:00Z`).getUTCDay() !== 1) return { plan: null, errors: [`First Monday must be a Monday (${first} is not).`], warnings };
  if (last <= first) return { plan: null, errors: ['Last day must be after the First Monday.'], warnings };

  const plan = newPlan(first, last);
  for (const b of breaks) {
    const i = weekContaining(plan.weeks, b.iso);
    if (i < 0 || b.iso > last) {
      warnings.push(`Line ${b.line}: break ${b.iso} is outside the year — skipped.`);
      continue;
    }
    plan.weeks[i] = { ...plan.weeks[i], isBreak: true, note: b.note };
  }
  plan.themes = layThemes(plan.weeks);
  const teach = teachingIndexes(plan.weeks);

  /** Resolve "wk A–B" to calendar indexes, clamping to the year. */
  function range(field: string, lineNo: number): { start: number; end: number } | null {
    const m = RANGE.exec(field.trim());
    if (!m) return null;
    const a = Number(m[1]);
    let b = m[2] ? Number(m[2]) : a;
    if (b < a) b = a;
    if (a < 1 || a > teach.length) {
      warnings.push(`Line ${lineNo}: wk ${a} is past the last teaching week (${teach.length}) — skipped.`);
      return { start: -1, end: -1 };
    }
    if (b > teach.length) {
      warnings.push(`Line ${lineNo}: wk ${b} is past the last teaching week (${teach.length}) — shortened.`);
      b = teach.length;
    }
    return { start: teach[a - 1], end: teach[b - 1] };
  }

  function subjectId(name: string): string {
    const found = plan.subjects.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (found) return found.id;
    const s = { id: newId(), name, ...SUBJECT_PALETTES.other };
    plan.subjects.push(s);
    warnings.push(`“${name}” is not one of the default classes — added it.`);
    return s.id;
  }

  // Pass 2: sections.
  let section: 'header' | 'notes' | 'themes' | 'events' | 'subject' = 'header';
  let subject = '';
  let unit: Unit | null = null;
  let themesGiven = false;
  const skip = (n: number, line: string) => warnings.push(`Line ${n}: not understood — skipped: “${line}”`);

  lines.forEach((raw, i) => {
    const n = i + 1;
    const line = raw.trim();
    if (!line || line.startsWith('//')) return;
    let m: RegExpMatchArray | null;
    if ((m = /^##\s*(.+)$/.exec(line))) {
      const name = m[1].trim();
      unit = null;
      if (/^week notes$/i.test(name)) section = 'notes';
      else if (/^themes$/i.test(name)) {
        section = 'themes';
        if (!themesGiven) plan.themes = [];
        themesGiven = true;
      } else if (/^events$/i.test(name)) section = 'events';
      else {
        section = 'subject';
        subject = subjectId(name);
      }
      return;
    }
    if (/^#\s/.test(line) || /^(first monday|last day|break):/i.test(line)) return;

    if (section === 'notes') {
      if ((m = /^wk\s*(\d+)\s*[:·|]\s*(.+)$/i.exec(line))) {
        const r = range(`wk ${m[1]}`, n);
        if (r && r.start >= 0) plan.weeks[r.start] = { ...plan.weeks[r.start], note: m[2].trim() };
      } else skip(n, line);
      return;
    }

    // Everything before the first "wk" field is the name (names may contain "·" themselves).
    const parts = line.split(SEP);
    const wkAt = parts.findIndex((f, k) => k > 0 && RANGE.test(f.trim()));
    const fields = wkAt > 0 ? [parts.slice(0, wkAt).join(' · '), ...parts.slice(wkAt)] : parts;
    if (section === 'themes' || section === 'events') {
      const r = fields[1] ? range(fields[1], n) : null;
      if (!r) return skip(n, line);
      if (r.start < 0) return;
      if (section === 'themes') {
        plan.themes.push(newTheme({ name: fields[0], start: r.start, end: r.end }));
      } else {
        const rest = fields.slice(2);
        const type = EVENT_TYPES.find((t) => rest[0]?.toLowerCase() === t);
        const datesText = (type ? rest.slice(1) : rest).join(' · ');
        plan.events.push(newEvent({ name: fields[0], start: r.start, end: r.end, type: type ?? 'school', datesText }));
      }
      return;
    }

    if (section !== 'subject') return skip(n, line);

    // Lesson or unit detail lines belong to the most recent unit.
    if ((m = /^-\s*(.+)$/.exec(line))) {
      if (!unit) return skip(n, line);
      const lm = /^wk\s*(\d+)\s*:\s*(.+)$/i.exec(m[1]);
      if (lm) {
        const r = range(`wk ${lm[1]}`, n);
        const offset = r && r.start >= 0 ? teachingOffset(plan.weeks, unit.start, r.start) : null;
        unit.lessons.push(newLesson({ title: lm[2].trim(), weekOffset: offset }));
      } else unit.lessons.push(newLesson({ title: m[1].trim() }));
      return;
    }
    if ((m = /^(outcomes|note|sub|prompt|link):\s*(.*)$/i.exec(line))) {
      if (!unit) return skip(n, line);
      const key = m[1].toLowerCase();
      const val = m[2].trim();
      if (key === 'outcomes') unit.outcomeCodes.push(...val.split(/[,;]/).map((c) => c.trim()).filter((c) => c && !unit!.outcomeCodes.includes(c)));
      else if (key === 'note') unit.notes = unit.notes ? `${unit.notes}\n${val}` : val;
      else if (key === 'sub') unit.subheadings.push(val);
      else if (key === 'prompt') unit.prompt = unit.prompt ? `${unit.prompt}\n${val}` : val;
      else {
        const [label, url] = val.split(/\s*\|\s*/);
        if (url && /^https?:\/\//i.test(url)) unit.links.push({ label, url });
        else warnings.push(`Line ${n}: link needs “label | https://…” — skipped.`);
      }
      return;
    }
    const r = fields[1] ? range(fields[1], n) : null;
    if (!r) {
      unit = null;
      return skip(n, line);
    }
    if (r.start < 0) {
      unit = null;
      return;
    }
    const extra = fields.slice(2);
    const withNames = extra.flatMap((f) => (/^with:/i.test(f) ? f.replace(/^with:/i, '').split(',').map((s) => s.trim()).filter(Boolean) : []));
    unit = newUnit({
      name: fields[0],
      subjectIds: [subject, ...withNames.map(subjectId).filter((id) => id !== subject)],
      start: r.start,
      length: teachingOffset(plan.weeks, r.start, r.end) + 1,
      pinned: extra.some((f) => /^pinned$/i.test(f)),
    });
    plan.units.push(unit);
  });

  return { plan, errors, warnings };
}

export function planToYearText(plan: Plan): string {
  const { weeks } = plan;
  const wk = (i: number) => teachingNumber(weeks, i);
  const span = (a: number, b: number) => {
    const x = wk(a);
    let endIdx = b;
    while (endIdx > a && !isTeaching(weeks, endIdx)) endIdx--;
    const y = wk(endIdx);
    return y > x ? `wk ${x}–${y}` : `wk ${x}`;
  };
  const out: string[] = [`# ${plan.yearLabel}`, `First Monday: ${weeks[0]?.mondayISO ?? ''}`];
  const lastMonday = weeks.at(-1)?.mondayISO ?? '';
  const lastDay = lastMonday ? new Date(Date.parse(`${lastMonday}T00:00:00Z`) + 4 * 86_400_000).toISOString().slice(0, 10) : '';
  out.push(`Last day: ${lastDay}`);
  weeks.forEach((w) => w.isBreak && out.push(`Break: ${w.mondayISO}${w.note ? ` · ${w.note}` : ''}`));

  const notes = weeks.map((w, i) => (!w.isBreak && w.note ? `wk ${wk(i)}: ${w.note}` : '')).filter(Boolean);
  if (notes.length) out.push('', '## Week notes', ...notes);

  if (plan.themes.length) out.push('', '## Themes', ...plan.themes.map((t) => `${t.name} · ${span(t.start, t.end)}`));

  for (const s of plan.subjects) {
    const units = plan.units.filter((u) => u.subjectIds[0] === s.id).sort((a, b) => a.start - b.start);
    if (!units.length) continue;
    out.push('', `## ${s.name}`);
    for (const u of units) {
      const others = u.subjectIds.slice(1).map((id) => plan.subjects.find((x) => x.id === id)?.name).filter(Boolean);
      out.push([u.name, span(u.start, unitEnd(weeks, u.start, u.length)), ...(others.length ? [`with: ${others.join(', ')}`] : []), ...(u.pinned ? ['pinned'] : [])].join(' · '));
      if (u.outcomeCodes.length) out.push(`  outcomes: ${u.outcomeCodes.join(', ')}`);
      for (const line of u.notes ? u.notes.split('\n') : []) out.push(`  note: ${line}`);
      for (const h of u.subheadings) out.push(`  sub: ${h}`);
      for (const line of u.prompt ? u.prompt.split('\n') : []) out.push(`  prompt: ${line}`);
      for (const l of u.links) out.push(`  link: ${l.label} | ${l.url}`);
      for (const l of u.lessons) {
        out.push(l.weekOffset === null ? `  - ${l.title}` : `  - wk ${wk(u.start) + l.weekOffset}: ${l.title}`);
      }
    }
  }

  if (plan.events.length) {
    out.push('', '## Events');
    for (const e of [...plan.events].sort((a, b) => a.start - b.start)) {
      out.push([e.name, span(e.start, e.end), e.type, ...(e.datesText ? [e.datesText] : [])].join(' · '));
    }
  }
  return out.join('\n') + '\n';
}
