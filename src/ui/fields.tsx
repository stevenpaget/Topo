import { useEffect, useId, useRef, useState } from 'react';
import type { Link, Week } from '../model/types';

/** Text input that keeps a local draft and commits on blur or Enter. */
export function TextField({
  label,
  value,
  onCommit,
  autoFocus,
}: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  autoFocus?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(value), [value]);
  useEffect(() => {
    if (autoFocus) {
      ref.current?.focus();
      ref.current?.select();
    }
  }, [autoFocus]);
  const commit = () => {
    if (draft !== value) onCommit(draft);
  };
  return (
    <label>
      {label}
      <input
        ref={ref}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
        }}
      />
    </label>
  );
}

export function TextArea({ label, value, onCommit }: { label: string; value: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <label>
      {label}
      <textarea value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => draft !== value && onCommit(draft)} />
    </label>
  );
}

export function weekOptionLabel(weeks: Week[], i: number): string {
  return i < weeks.length ? `Week ${i + 1} · ${weeks[i].label}` : 'Beyond June';
}

export function WeekSelect({
  label,
  weeks,
  value,
  onChange,
  includeBreaks = true,
}: {
  label: string;
  weeks: Week[];
  value: number;
  onChange: (i: number) => void;
  includeBreaks?: boolean;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {value >= weeks.length && <option value={value}>Beyond June</option>}
        {weeks.map((w, i) =>
          !includeBreaks && w.isBreak ? null : (
            <option key={w.mondayISO} value={i}>
              {weekOptionLabel(weeks, i)}
              {w.isBreak ? ' (break)' : ''}
            </option>
          ),
        )}
      </select>
    </label>
  );
}

export function ListEditor({
  label,
  addLabel,
  items,
  onChange,
}: {
  label: string;
  addLabel: string;
  items: string[];
  onChange: (items: string[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    if (!draft.trim()) return;
    onChange([...items, draft.trim()]);
    setDraft('');
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <fieldset className="list-editor">
      <legend>{label}</legend>
      <ul>
        {items.map((it, i) => (
          <li key={`${i}-${it}`}>
            <EditableItem value={it} label={`${label} ${i + 1}`} onCommit={(v) => onChange(items.map((x, k) => (k === i ? v : x)).filter((x) => x.trim()))} />
            <button type="button" aria-label={`Move ${it} up`} onClick={() => move(i, -1)}>↑</button>
            <button type="button" aria-label={`Move ${it} down`} onClick={() => move(i, 1)}>↓</button>
            <button type="button" aria-label={`Remove ${it}`} onClick={() => onChange(items.filter((_, k) => k !== i))}>×</button>
          </li>
        ))}
      </ul>
      <div className="add-row">
        <input
          aria-label={addLabel}
          placeholder={addLabel}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" onClick={add}>Add</button>
      </div>
    </fieldset>
  );
}

function EditableItem({ value, label, onCommit }: { value: string; label: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return <input aria-label={label} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => draft !== value && onCommit(draft)} />;
}

export function ChipInput({
  label,
  addLabel,
  values,
  onChange,
  options,
}: {
  label: string;
  addLabel: string;
  values: string[];
  onChange: (v: string[]) => void;
  /** Known values (e.g. this year's outcome codes) offered as suggestions; chips not in the list are marked. */
  options?: { value: string; label: string }[];
}) {
  const [draft, setDraft] = useState('');
  const listId = useId();
  const known = options ? new Map(options.map((o) => [o.value, o.label])) : null;
  const add = () => {
    const v = draft.trim();
    if (!v || values.includes(v)) {
      setDraft('');
      return;
    }
    onChange([...values, v]);
    setDraft('');
  };
  return (
    <fieldset className="chip-input">
      <legend>{label}</legend>
      <div className="chips">
        {values.map((v) => (
          <span
            key={v}
            className={`code-chip${known && !known.has(v) ? ' unknown' : ''}`}
            title={known ? (known.get(v) ?? "Not in this year's outcome list") : undefined}
          >
            {v}
            <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))}>×</button>
          </span>
        ))}
        <input
          aria-label={addLabel}
          placeholder={addLabel}
          list={options ? listId : undefined}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add();
            }
          }}
          onBlur={add}
        />
        {options && (
          <datalist id={listId}>
            {options.map((o) => (
              <option key={o.value} value={o.value} label={o.label} />
            ))}
          </datalist>
        )}
      </div>
    </fieldset>
  );
}

const URL_OK = /^https?:\/\//i;

export function LinksEditor({ links, onChange }: { links: Link[]; onChange: (l: Link[]) => void }) {
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const add = () => {
    const u = url.trim();
    if (!URL_OK.test(u)) {
      setError('Links must start with http:// or https://');
      return;
    }
    onChange([...links, { label: label.trim() || u, url: u }]);
    setLabel('');
    setUrl('');
    setError('');
  };
  return (
    <fieldset className="links-editor">
      <legend>Links</legend>
      <ul>
        {links.map((l, i) => (
          <li key={`${i}-${l.url}`}>
            <a href={l.url} target="_blank" rel="noreferrer noopener">{l.label}</a>
            <button type="button" aria-label={`Remove link ${l.label}`} onClick={() => onChange(links.filter((_, k) => k !== i))}>×</button>
          </li>
        ))}
      </ul>
      <div className="add-row">
        <input aria-label="Link label" placeholder="Label (optional)" value={label} onChange={(e) => setLabel(e.target.value)} />
        <input aria-label="Link URL" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button type="button" onClick={add}>Add link</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </fieldset>
  );
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
