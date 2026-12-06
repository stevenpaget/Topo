import { useCallback, useEffect, useState } from 'react';
import EventPanel from './EventPanel';
import ThemeSpanPanel from './ThemeSpanPanel';
import UnitPanel from './UnitPanel';
import WeekView from './WeekView';
import YearView, { type OpenTarget } from './YearView';

type Tab = 'week' | 'year';

export default function YearScreen({ initialTab = 'week' }: { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [open, setOpen] = useState<OpenTarget | null>(null);
  const close = useCallback(() => setOpen(null), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('.popover')) close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  return (
    <div className={`year-screen${open ? ' with-panel' : ''}`}>
      <div className="main-area">
        <div className="tabs" role="tablist" aria-label="View">
          <button type="button" role="tab" aria-selected={tab === 'week'} onClick={() => setTab('week')}>
            This week
          </button>
          <button type="button" role="tab" aria-selected={tab === 'year'} onClick={() => setTab('year')}>
            Year
          </button>
        </div>
        {tab === 'week' ? <WeekView onOpen={setOpen} /> : <YearView onOpen={setOpen} />}
      </div>
      {open?.kind === 'unit' && <UnitPanel key={open.id} unitId={open.id} isNew={open.isNew} onClose={close} />}
      {open?.kind === 'event' && <EventPanel key={open.id} eventId={open.id} isNew={open.isNew} onClose={close} />}
      {open?.kind === 'theme' && <ThemeSpanPanel key={open.id} themeId={open.id} isNew={open.isNew} onClose={close} />}
    </div>
  );
}
