import { useEffect, useState } from 'react';

export default function YearPicker({
  listYears,
  onOpen,
  onNew,
  onImport,
}: {
  listYears: () => Promise<{ yearLabel: string; fileId: string }[]>;
  onOpen: (fileId: string) => void;
  onNew: () => void;
  onImport?: () => void;
}) {
  const [years, setYears] = useState<{ yearLabel: string; fileId: string }[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    listYears()
      .then(setYears)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [listYears]);

  return (
    <section className="year-picker">
      <h2>Your years</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {years === null && !error && <p>Loading…</p>}
      {years?.length === 0 && <p>No years yet. Start one to begin planning.</p>}
      <ul>
        {years?.map((y) => (
          <li key={y.fileId}>
            <span>{y.yearLabel}</span>
            <button type="button" onClick={() => onOpen(y.fileId)} aria-label={`Open ${y.yearLabel}`}>
              Open
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="primary" onClick={onNew}>
        New year
      </button>
      {onImport && (
        <button type="button" onClick={onImport}>
          Import year
        </button>
      )}
    </section>
  );
}
