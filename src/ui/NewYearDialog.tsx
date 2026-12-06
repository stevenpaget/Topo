import { useMemo, useState } from 'react';
import { layThemes, newPlan } from '../model/defaults';
import type { Plan } from '../model/types';
import { buildWeeks } from '../model/weeks';

function isMonday(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number);
  return !Number.isNaN(Date.UTC(y, m - 1, d)) && new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 1;
}

export type YearSource = { yearLabel: string; load: () => Promise<Plan> };

export default function NewYearDialog({
  onCreate,
  onCancel,
  sources = [],
}: {
  onCreate: (plan: Plan) => void;
  onCancel: () => void;
  /** Earlier years whose classes and outcomes can seed the new year. */
  sources?: YearSource[];
}) {
  const [from, setFrom] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [breaks, setBreaks] = useState<Set<number>>(new Set());

  const error = !first ? '' : !isMonday(first) ? 'First day must be a Monday' : last && last <= first ? 'Last day must be after the first day' : '';
  const weeks = useMemo(() => (first && last && !error ? buildWeeks(first, last) : []), [first, last, error]);

  function toggle(i: number) {
    const next = new Set(breaks);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setBreaks(next);
  }

  async function create() {
    const plan = newPlan(first, last);
    plan.weeks = plan.weeks.map((w, i) => ({ ...w, isBreak: breaks.has(i) }));
    plan.themes = layThemes(plan.weeks);
    const source = sources.find((s) => s.yearLabel === from);
    if (source) {
      setBusy(true);
      setLoadError('');
      try {
        const prev = await source.load();
        plan.subjects = structuredClone(prev.subjects);
        plan.outcomes = structuredClone(prev.outcomes);
      } catch (e) {
        setLoadError(`Could not read ${source.yearLabel}: ${e instanceof Error ? e.message : String(e)}`);
        return;
      } finally {
        setBusy(false);
      }
    }
    onCreate(plan);
  }

  return (
    <div className="dialog" role="dialog" aria-labelledby="new-year-title">
      <h2 id="new-year-title">New school year</h2>
      <div className="field-row">
        <label>
          First Monday
          <input type="date" value={first} onChange={(e) => setFirst(e.target.value)} />
        </label>
        <label>
          Last day
          <input type="date" value={last} onChange={(e) => setLast(e.target.value)} />
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {sources.length > 0 && (
        <label>
          Classes and outcomes
          <select value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="">Topo defaults (no outcomes)</option>
            {sources.map((s) => (
              <option key={s.yearLabel} value={s.yearLabel}>{`Copy from ${s.yearLabel}`}</option>
            ))}
          </select>
        </label>
      )}
      {loadError && <p className="error" role="alert">{loadError}</p>}
      {weeks.length > 0 && (
        <>
          <p>Tick the weeks with no classes (winter break, spring break and so on). You can change these later.</p>
          <ol className="week-list">
            {weeks.map((w, i) => (
              <li key={w.mondayISO}>
                <label>
                  <input
                    type="checkbox"
                    checked={breaks.has(i)}
                    onChange={() => toggle(i)}
                    aria-label={`Break — Week ${i + 1} · ${w.label}`}
                  />
                  Week {i + 1} · {w.label}
                </label>
              </li>
            ))}
          </ol>
        </>
      )}
      <div className="actions">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="primary" onClick={() => void create()} disabled={!weeks.length || busy}>
          Create year
        </button>
      </div>
    </div>
  );
}
