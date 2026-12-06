import type { Outcome } from './types';

/** Column order shared with the classroom tool's outcome CSV. */
export const OUTCOMES_HEADER = 'subject,strand,learning_outcome,code,description';

/** RFC 4180 rows: quoted cells may hold commas, doubled quotes and line breaks. */
function rows(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      out.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    out.push(row);
  }
  return out;
}

export function parseOutcomesCsv(text: string): { outcomes: Outcome[]; errors: string[] } {
  const all = rows(text.replace(/^﻿/, ''));
  const header = (all[0] ?? []).map((h) => h.trim().toLowerCase()).join(',');
  if (header !== OUTCOMES_HEADER) return { outcomes: [], errors: [`The first row must be: ${OUTCOMES_HEADER}`] };
  const outcomes: Outcome[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  all.slice(1).forEach((r, i) => {
    const rowNo = i + 2;
    if (r.every((c) => !c.trim())) return;
    const [subject = '', strand = '', learningOutcome = '', code = '', description = ''] = r.map((c) => c.trim());
    if (!code) {
      errors.push(`Row ${rowNo}: no code — skipped`);
      return;
    }
    if (seen.has(code)) {
      errors.push(`Row ${rowNo}: code ${code} appears twice — skipped`);
      return;
    }
    seen.add(code);
    outcomes.push({ subject, strand, learningOutcome, code, description });
  });
  return { outcomes, errors };
}

const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function outcomesToCsv(outcomes: Outcome[]): string {
  const lines = outcomes.map((o) => [o.subject, o.strand, o.learningOutcome, o.code, o.description].map(cell).join(','));
  return [OUTCOMES_HEADER, ...lines].join('\r\n') + '\r\n';
}
