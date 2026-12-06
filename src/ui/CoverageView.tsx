import { Fragment, useMemo, useState } from 'react';
import { subjectMatches, suggestOutcomes } from '../model/outcomeMatch';
import type { Plan, Unit } from '../model/types';
import { isTeaching, unitEnd } from '../model/weeks';
import { usePlan } from './PlanContext';

function teachingNo(plan: Plan, i: number): number {
  let n = 0;
  for (let j = 0; j <= i && j < plan.weeks.length; j++) if (isTeaching(plan.weeks, j)) n++;
  return Math.max(1, n);
}

function weeksLabel(plan: Plan, u: Unit): string {
  const a = teachingNo(plan, u.start);
  const b = teachingNo(plan, unitEnd(plan.weeks, u.start, u.length));
  return b > a ? `wk ${a}–${b}` : `wk ${a}`;
}

/** Outcomes × units grid for one outcome subject at a time: see gaps, click a cell to link. */
export default function CoverageView() {
  const { plan, dispatch } = usePlan();
  const subjects = useMemo(() => [...new Set(plan.outcomes.map((o) => o.subject))], [plan.outcomes]);
  const [subject, setSubject] = useState(subjects[0] ?? '');
  const [onlyGaps, setOnlyGaps] = useState(false);
  const current = subjects.includes(subject) ? subject : (subjects[0] ?? '');

  const outcomes = plan.outcomes.filter((o) => o.subject === current);
  const units = useMemo(
    () =>
      plan.units
        .filter((u) => u.subjectIds.some((id) => subjectMatches(plan.subjects.find((s) => s.id === id)?.name ?? '', current)))
        .sort((a, b) => a.start - b.start || a.name.localeCompare(b.name)),
    [plan.units, plan.subjects, current],
  );
  const suggested = useMemo(() => new Map(units.map((u) => [u.id, new Set(suggestOutcomes(plan, u).map((o) => o.code))])), [plan, units]);

  const onUnit = (u: Unit, code: string) => u.outcomeCodes.includes(code);
  const onLesson = (u: Unit, code: string) => u.lessons.some((l) => l.outcomeCodes.includes(code));
  const unitCount = (code: string) => units.filter((u) => onUnit(u, code) || onLesson(u, code)).length;
  const covered = outcomes.filter((o) => unitCount(o.code) > 0).length;
  const rows = onlyGaps ? outcomes.filter((o) => unitCount(o.code) === 0) : outcomes;
  const strands = [...new Set(rows.map((o) => o.strand))];

  function toggle(u: Unit, code: string) {
    const outcomeCodes = onUnit(u, code) ? u.outcomeCodes.filter((c) => c !== code) : [...u.outcomeCodes, code];
    const order = plan.outcomes.map((o) => o.code);
    outcomeCodes.sort((a, b) => (order.indexOf(a) + 1 || 1e9) - (order.indexOf(b) + 1 || 1e9));
    dispatch({ type: 'unit/update', id: u.id, patch: { outcomeCodes } });
  }

  if (!plan.outcomes.length) {
    return (
      <section className="coverage-view" aria-label="Coverage">
        <p className="empty">No outcomes in this year yet. Import a CSV on the Outcomes tab, then come back here to see which units cover them.</p>
      </section>
    );
  }

  return (
    <section className="coverage-view" aria-label="Coverage">
      <div className="coverage-bar">
        <label className="inline">
          Outcomes for
          <select value={current} onChange={(e) => setSubject(e.target.value)}>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <strong>{`${covered} of ${outcomes.length} outcomes linked`}</strong>
        <label className="inline">
          <input type="checkbox" checked={onlyGaps} onChange={(e) => setOnlyGaps(e.target.checked)} />
          Only unlinked outcomes
        </label>
        <span className="legend">
          <span className="swatch linked" /> linked <span className="swatch via-lesson" /> on a lesson <span className="swatch suggested" /> suggested
        </span>
      </div>
      {units.length === 0 ? (
        <p className="empty">{`No units in a class that matches “${current}”.`}</p>
      ) : (
        <div className="coverage-scroll">
          <table className="coverage-grid">
            <thead>
              <tr>
                <th className="corner" scope="col">
                  Outcome
                </th>
                {units.map((u) => (
                  <th key={u.id} scope="col" className="unit-head" title={`${u.name} · ${weeksLabel(plan, u)}`}>
                    <span className="unit-name">{u.name}</span>
                    <span className="unit-weeks">{weeksLabel(plan, u)}</span>
                  </th>
                ))}
                <th scope="col" className="count-head">
                  Units
                </th>
              </tr>
            </thead>
            <tbody>
              {strands.map((strand) => (
                <Fragment key={strand}>
                  {strand && (
                    <tr className="strand-row">
                      <td colSpan={units.length + 2}>{strand}</td>
                    </tr>
                  )}
                  {rows
                    .filter((o) => o.strand === strand)
                    .map((o) => {
                      const n = unitCount(o.code);
                      return (
                        <tr key={o.code} className={n === 0 ? 'gap' : undefined}>
                          <th scope="row" className="outcome-head" title={o.description}>
                            <span className="outcome-code">{o.code}</span>
                            <span className="outcome-desc">{o.description}</span>
                          </th>
                          {units.map((u) => {
                            const linked = onUnit(u, o.code);
                            const lesson = !linked && onLesson(u, o.code);
                            const hint = !linked && !lesson && suggested.get(u.id)?.has(o.code);
                            return (
                              <td key={u.id}>
                                <button
                                  type="button"
                                  className={`cov-cell${linked ? ' linked' : ''}${lesson ? ' via-lesson' : ''}${hint ? ' suggested' : ''}`}
                                  aria-pressed={linked}
                                  aria-label={`${o.code} in ${u.name}`}
                                  title={lesson ? 'Linked on a lesson — click to add to the unit' : hint ? 'Suggested — click to link' : undefined}
                                  onClick={() => toggle(u, o.code)}
                                />
                              </td>
                            );
                          })}
                          <td className="count">{n}</td>
                        </tr>
                      );
                    })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
