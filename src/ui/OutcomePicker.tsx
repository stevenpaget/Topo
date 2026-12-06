import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { outcomesForUnit, suggestOutcomes } from '../model/outcomeMatch';
import type { Outcome, Plan, Unit } from '../model/types';

function matches(o: Outcome, query: string): boolean {
  const hay = `${o.code} ${o.description} ${o.strand} ${o.learningOutcome} ${o.subject}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

function groupBy<T>(items: T[], key: (t: T) => string): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const t of items) m.set(key(t), [...(m.get(key(t)) ?? []), t]);
  return [...m];
}

function StrandBox({ label, codes, selected, onSet }: { label: string; codes: string[]; selected: Set<string>; onSet: (codes: string[], on: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const n = codes.filter((c) => selected.has(c)).length;
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = n > 0 && n < codes.length;
  }, [n, codes.length]);
  return (
    <label className="strand-box">
      <input ref={ref} type="checkbox" checked={n === codes.length} onChange={(e) => onSet(codes, e.target.checked)} aria-label={`All of ${label}`} />
      {label}
    </label>
  );
}

function OutcomeBox({ o, checked, onToggle }: { o: Outcome; checked: boolean; onToggle: () => void }) {
  return (
    <label className="outcome-box">
      <input type="checkbox" checked={checked} onChange={onToggle} aria-label={`${o.code} ${o.description}`} />
      <span className="outcome-code">{o.code}</span>
      <span>{o.description}</span>
    </label>
  );
}

/** Checklist of the year's outcomes for one unit, with suggestions. Changes apply as they are ticked. */
export default function OutcomePicker({ plan, unit, onChange, onClose }: { plan: Plan; unit: Unit; onChange: (codes: string[]) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const selected = useMemo(() => new Set(unit.outcomeCodes), [unit.outcomeCodes]);
  const pool = useMemo(() => (all ? plan.outcomes : outcomesForUnit(plan, unit)), [all, plan, unit]);
  const shown = useMemo(() => pool.filter((o) => matches(o, query)), [pool, query]);
  const suggestions = useMemo(() => (query ? [] : suggestOutcomes(plan, unit)), [plan, unit, query]);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  /** Keep codes in the year list's order; codes not in the list stay at the end. */
  function commit(next: Set<string>) {
    const order = plan.outcomes.map((o) => o.code);
    const known = order.filter((c) => next.has(c));
    const unknown = unit.outcomeCodes.filter((c) => next.has(c) && !order.includes(c));
    onChange([...known, ...unknown]);
  }
  const toggle = (code: string) => {
    const next = new Set(selected);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    commit(next);
  };
  const setMany = (codes: string[], on: boolean) => {
    const next = new Set(selected);
    for (const c of codes) {
      if (on) next.add(c);
      else next.delete(c);
    }
    commit(next);
  };

  const bySubject = groupBy(shown, (o) => o.subject || 'No subject');

  return createPortal(
    <div className="picker-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} tabIndex={-1} className="popover outcome-picker" role="dialog" aria-label={`Choose outcomes for ${unit.name}`}>
        <header>
          <h2>{`Outcomes for ${unit.name}`}</h2>
          <span className="count">{`${selected.size} linked`}</span>
        </header>
        <div className="picker-bar">
          <input type="search" aria-label="Search outcomes" placeholder="Search outcomes" value={query} onChange={(e) => setQuery(e.target.value)} />
          <label className="inline">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
            Show all classes
          </label>
        </div>
        <div className="picker-body">
          {plan.outcomes.length === 0 && <p className="empty">This year has no outcomes yet. Import a CSV on the Outcomes tab.</p>}
          {plan.outcomes.length > 0 && pool.length === 0 && <p className="empty">No outcomes match this unit’s classes. Tick “Show all classes”.</p>}
          {suggestions.length > 0 && (
            <fieldset className="suggested" aria-label="Suggested">
              <legend>Suggested from this unit’s name, lessons and notes</legend>
              {suggestions.map((o) => (
                <OutcomeBox key={o.code} o={o} checked={selected.has(o.code)} onToggle={() => toggle(o.code)} />
              ))}
            </fieldset>
          )}
          {bySubject.map(([subject, list]) => (
            <section key={subject} className="picker-subject">
              {(bySubject.length > 1 || all) && <h3>{subject}</h3>}
              {groupBy(list, (o) => o.strand || 'Other').map(([strand, items]) => (
                <fieldset key={strand}>
                  <legend>
                    <StrandBox label={strand} codes={items.map((o) => o.code)} selected={selected} onSet={setMany} />
                  </legend>
                  {items.map((o) => (
                    <OutcomeBox key={o.code} o={o} checked={selected.has(o.code)} onToggle={() => toggle(o.code)} />
                  ))}
                </fieldset>
              ))}
            </section>
          ))}
        </div>
        <footer>
          <button type="button" className="primary" onClick={onClose}>
            Done
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
