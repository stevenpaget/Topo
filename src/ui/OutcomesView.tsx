import { useMemo, useState } from 'react';
import { OUTCOMES_HEADER, outcomesToCsv, parseOutcomesCsv } from '../model/outcomesCsv';
import type { Outcome, Plan } from '../model/types';
import { usePlan } from './PlanContext';

type Preview = { outcomes: Outcome[]; errors: string[] };

/** Unit names that use each outcome code (on the unit or one of its lessons). */
function usage(plan: Plan): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const u of plan.units) {
    const codes = new Set([...u.outcomeCodes, ...u.lessons.flatMap((l) => l.outcomeCodes)]);
    for (const c of codes) m.set(c, [...(m.get(c) ?? []), u.name]);
  }
  return m;
}

function groupBy<T>(items: T[], key: (t: T) => string): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const t of items) m.set(key(t), [...(m.get(key(t)) ?? []), t]);
  return [...m];
}

function matches(o: Outcome, query: string): boolean {
  const hay = `${o.code} ${o.description} ${o.strand} ${o.learningOutcome} ${o.subject}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function OutcomesView() {
  const { plan, dispatch } = usePlan();
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const used = useMemo(() => usage(plan), [plan]);
  const shown = useMemo(() => plan.outcomes.filter((o) => matches(o, query)), [plan.outcomes, query]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setPreview(parseOutcomesCsv(await file.text()));
  }

  const missing = preview ? [...used.keys()].filter((c) => !preview.outcomes.some((o) => o.code === c)) : [];
  const summary = preview
    ? groupBy(preview.outcomes, (o) => o.subject || 'No subject')
        .map(([s, list]) => `${s} (${list.length})`)
        .join(', ')
    : '';

  return (
    <section className="outcomes-view" aria-label="Outcomes">
      <div className="outcomes-bar">
        <input type="search" aria-label="Search outcomes" placeholder="Search outcomes" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="button-like">
          Import CSV
          <input
            type="file"
            accept=".csv,text/csv"
            className="visually-hidden"
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        <button type="button" onClick={() => download(`Topo outcomes ${plan.yearLabel}.csv`, outcomesToCsv(plan.outcomes))} disabled={!plan.outcomes.length}>
          Export CSV
        </button>
      </div>

      {preview && (
        <div className="import-preview" role="dialog" aria-label="Import outcomes">
          {preview.errors.length > 0 && (
            <ul className="error">
              {preview.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {preview.outcomes.length > 0 && (
            <>
              <p>
                <strong>{`${preview.outcomes.length} outcomes: ${summary}`}</strong>
              </p>
              <p>{`This replaces the ${plan.outcomes.length} outcomes in ${plan.yearLabel}.`}</p>
              {missing.length > 0 && (
                <p className="warning">
                  {`${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} used in this year's plan but ${missing.length === 1 ? 'is' : 'are'} not in the new list. ${missing.length === 1 ? 'It stays' : 'They stay'} on ${missing.length === 1 ? 'its' : 'their'} units, marked as unknown.`}
                </p>
              )}
            </>
          )}
          <div className="actions">
            <button type="button" onClick={() => setPreview(null)}>
              Cancel
            </button>
            {preview.outcomes.length > 0 && (
              <button
                type="button"
                className="primary"
                onClick={() => {
                  dispatch({ type: 'outcomes/replace', outcomes: preview.outcomes });
                  setPreview(null);
                }}
              >
                Replace outcomes
              </button>
            )}
          </div>
        </div>
      )}

      {plan.outcomes.length === 0 ? (
        <p className="empty">
          No outcomes in this year yet. Import a CSV with the columns <code>{OUTCOMES_HEADER}</code>.
        </p>
      ) : (
        groupBy(shown, (o) => o.subject || 'No subject').map(([subject, list]) => {
          const id = `outcomes-${subject.replace(/\W+/g, '-')}`;
          return (
            <section key={subject} className="outcome-subject" aria-labelledby={id}>
              <h3 id={id}>{subject}</h3>
              {groupBy(list, (o) => o.strand).map(([strand, items]) => (
                <div key={strand} className="outcome-strand">
                  {strand && <h4>{strand}</h4>}
                  <ul>
                    {items.map((o) => (
                      <li key={o.code}>
                        <span className="outcome-code">{o.code}</span>
                        <span className="outcome-text">
                          {o.description}
                          {o.learningOutcome && <small>{o.learningOutcome}</small>}
                          {used.get(o.code) && <small className="used">{`Used in ${used.get(o.code)!.join(', ')}`}</small>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          );
        })
      )}
      {plan.outcomes.length > 0 && shown.length === 0 && <p className="empty">No outcomes match “{query}”.</p>}
    </section>
  );
}
