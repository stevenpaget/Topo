import { useMemo, useState } from 'react';
import type { Plan } from '../model/types';
import { isTeaching } from '../model/weeks';
import { parseYearText } from '../model/yearText';
import type { YearSource } from './NewYearDialog';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function ImportYearDialog({
  onCreate,
  onCancel,
  sources = [],
  existing = [],
}: {
  onCreate: (plan: Plan) => void;
  onCancel: () => void;
  /** Earlier years whose outcome list can be copied into the imported year. */
  sources?: YearSource[];
  /** Year labels that already exist; importing one of these replaces it. */
  existing?: string[];
}) {
  const [text, setText] = useState('');
  const [from, setFrom] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const result = useMemo(() => (text.trim() ? parseYearText(text) : null), [text]);
  const plan = result?.plan ?? null;

  async function create() {
    if (!plan) return;
    const next = structuredClone(plan);
    const source = sources.find((s) => s.yearLabel === from);
    if (source) {
      setBusy(true);
      setLoadError('');
      try {
        next.outcomes = structuredClone((await source.load()).outcomes);
      } catch (e) {
        setLoadError(`Could not read ${source.yearLabel}: ${e instanceof Error ? e.message : String(e)}`);
        return;
      } finally {
        setBusy(false);
      }
    }
    onCreate(next);
  }

  const replacing = !!plan && existing.includes(plan.yearLabel);
  const teaching = plan ? plan.weeks.filter((_, i) => isTeaching(plan.weeks, i)).length : 0;
  const breakWeeks = plan ? plan.weeks.length - teaching : 0;

  return (
    <div className="dialog import-year" role="dialog" aria-labelledby="import-year-title">
      <h2 id="import-year-title">Import a year</h2>
      <p>
        Paste a year written in Topo’s text format, for example from a chat that converted your master schedule. You can also load a <code>.txt</code> file.
      </p>
      <label>
        Year text
        <textarea rows={14} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      </label>
      <label className="button-like file-button">
        Load a .txt file
        <input
          type="file"
          accept=".txt,text/plain"
          className="visually-hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) setText(await f.text());
          }}
        />
      </label>

      {result && result.errors.length > 0 && (
        <ul className="error" role="alert">
          {result.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {plan && (
        <div className="import-preview">
          <p>
            <strong>{`${plan.yearLabel} · ${plural(teaching, 'teaching week')} · ${plural(breakWeeks, 'break week')}`}</strong>
          </p>
          <ul>
            {plan.subjects
              .map((s) => [s.name, plan.units.filter((u) => u.subjectIds[0] === s.id).length] as const)
              .filter(([, n]) => n > 0)
              .map(([name, n]) => (
                <li key={name}>{`${name}: ${plural(n, 'unit')}`}</li>
              ))}
          </ul>
          <p>{`${plural(plan.events.length, 'event')} · ${plural(plan.themes.length, 'theme')}`}</p>
          {result!.warnings.length > 0 && (
            <ul className="warning">
              {result!.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {sources.length > 0 && (
        <label>
          Outcomes
          <select value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="">None (import a CSV later)</option>
            {sources.map((s) => (
              <option key={s.yearLabel} value={s.yearLabel}>{`Copy from ${s.yearLabel}`}</option>
            ))}
          </select>
        </label>
      )}
      {replacing && (
        <p className="warning">
          {`You already have a ${plan!.yearLabel} year. Importing replaces it. A backup of the current version is saved in your Drive (Topo › backups), and its outcomes are kept unless you choose others above.`}
        </p>
      )}
      {loadError && <p className="error" role="alert">{loadError}</p>}
      <div className="actions">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="primary" onClick={() => void create()} disabled={!plan || busy}>
          {replacing ? `Replace ${plan!.yearLabel}` : 'Create year'}
        </button>
      </div>
    </div>
  );
}
