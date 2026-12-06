import type { Outcome, Plan, Unit } from './types';

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const NAME_FILLER = new Set(['ed', 'and', 'of', 'the', 'outcomes']);

/**
 * Does a class in the year (e.g. "Science", "PE", "Math 7") correspond to an outcome's subject
 * (e.g. "Science 7", "PE & Wellness 7", "Math 7")? Every number in the class name must appear
 * (so Math 7 never matches Math 8), and at least one of its words must.
 */
export function subjectMatches(className: string, outcomeSubject: string): boolean {
  const theirs = new Set(words(outcomeSubject));
  const mine = words(className).filter((w) => !NAME_FILLER.has(w));
  const digits = mine.filter((w) => /^\d+$/.test(w));
  const named = mine.filter((w) => !/^\d+$/.test(w));
  return digits.every((d) => theirs.has(d)) && named.some((w) => theirs.has(w));
}

/** The year's outcomes for the classes this unit belongs to, in list order. */
export function outcomesForUnit(plan: Plan, unit: Unit): Outcome[] {
  const names = unit.subjectIds.map((id) => plan.subjects.find((s) => s.id === id)?.name).filter((n): n is string => !!n);
  return plan.outcomes.filter((o) => names.some((n) => subjectMatches(n, o.subject)));
}

// Words that say nothing about content: outcome verbs, schedule words, connectives.
const STOP = new Set(
  (
    'the and for with from that this into their them they its using use uses including include various different ' +
    'real world situations situation given relate relates describe describes explain explains identify identifies ' +
    'analyze analyzes analyse analyses investigate investigates examine examines discuss discusses determine determines ' +
    'solve solves problem problems demonstrate demonstrates understand understanding create creates compare compares ' +
    'explore explores apply applies develop develops represent represents expresses express between among within ' +
    'such other each both more less what when where which while about after before unit units test tests quiz review ' +
    'launch week weeks lesson lessons project projects concept concepts work task tasks part story'
  ).split(' '),
);

function stem(w: string): string {
  let s = w.replace(/'s$/, '');
  if (s.length > 4) s = s.replace(/ies$/, 'y').replace(/(ing|ed|es|s)$/, '');
  if (s.length > 4) s = s.replace(/e$/, '');
  return s;
}

function stems(text: string): Set<string> {
  return new Set(
    words(text.replace(/[’']/g, "'"))
      .filter((w) => w.length >= 4 && !/\d/.test(w) && !STOP.has(w))
      .map(stem),
  );
}

/** Short codes the text mentions, e.g. "TP1.2", or "CE1.1–1.2" expanded to CE1.1 and CE1.2. */
function mentionedShortCodes(text: string): Set<string> {
  const found = new Set<string>();
  const range = /\b([A-Z]{1,4}\d+)\.(\d+)\s*[–—-]\s*(?:\1\.|\d+\.)?(\d+)\b/g;
  for (const m of text.matchAll(range)) {
    const [a, b] = [Number(m[2]), Number(m[3])];
    if (b >= a && b - a <= 20) for (let i = a; i <= b; i++) found.add(`${m[1]}.${i}`);
  }
  for (const m of text.matchAll(/\b([A-Z]{1,4}\d*(?:\.[A-Z0-9]+)+[a-z]?)\b/g)) found.add(m[1]);
  return found;
}

/** The part of a code after its subject prefix: SS7.TP1.2 → TP1.2. */
const shortCode = (code: string) => code.slice(code.indexOf('.') + 1);

/**
 * Outcomes this unit probably teaches, best first: codes its text mentions, then shared content
 * words with the outcome's wording, learning outcome and strand. Already-linked outcomes are left out.
 */
export function suggestOutcomes(plan: Plan, unit: Unit, limit = 8): Outcome[] {
  const text = [unit.name, ...unit.subheadings, unit.notes, ...unit.lessons.flatMap((l) => [l.title, l.notes])].join('\n');
  const codes = mentionedShortCodes(text);
  const unitWords = stems(text);
  const pool = outcomesForUnit(plan, unit);
  const outcomeWords = pool.map((o) => stems(`${o.description} ${o.learningOutcome} ${o.strand}`));
  // Rarer words count for more: "ratio" says more than "number" in a list where most outcomes mention numbers.
  const df = new Map<string, number>();
  for (const ws of outcomeWords) for (const w of ws) df.set(w, (df.get(w) ?? 0) + 1);
  const weight = (w: string) => Math.log((pool.length + 1) / (df.get(w) ?? 1));
  return pool
    .map((o, i) => {
      if (unit.outcomeCodes.includes(o.code)) return { o, i, score: 0 };
      const byCode = codes.has(o.code) || codes.has(shortCode(o.code)) ? 100 : 0;
      let shared = 0;
      for (const w of outcomeWords[i]) if (unitWords.has(w)) shared += weight(w);
      return { o, i, score: byCode + shared };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.o);
}
