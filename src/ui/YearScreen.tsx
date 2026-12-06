import { useCallback, useEffect, useState } from 'react';
import { planToYearText } from '../model/yearText';
import { download } from './download';
import CoverageView from './CoverageView';
import EventPanel from './EventPanel';
import { usePlan } from './PlanContext';
import OutcomesView from './OutcomesView';
import ThemeSpanPanel from './ThemeSpanPanel';
import UnitPanel from './UnitPanel';
import WeekView from './WeekView';
import YearView, { type OpenTarget } from './YearView';

type Tab = 'week' | 'year' | 'outcomes' | 'coverage';

export default function YearScreen({ initialTab = 'week' }: { initialTab?: Tab }) {
  const { plan } = usePlan();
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
          <button type="button" role="tab" aria-selected={tab === 'outcomes'} onClick={() => setTab('outcomes')}>
            Outcomes
          </button>
          <button type="button" role="tab" aria-selected={tab === 'coverage'} onClick={() => setTab('coverage')}>
            Coverage
          </button>
          <button type="button" className="tab-action" onClick={() => download(`Topo ${plan.yearLabel}.txt`, planToYearText(plan))}>
            Export year text
          </button>
        </div>
        {tab === 'week' && <WeekView onOpen={setOpen} />}
        {tab === 'year' && <YearView onOpen={setOpen} />}
        {tab === 'outcomes' && <OutcomesView />}
        {tab === 'coverage' && <CoverageView />}
      </div>
      {open?.kind === 'unit' && <UnitPanel key={open.id} unitId={open.id} isNew={open.isNew} onClose={close} />}
      {open?.kind === 'event' && <EventPanel key={open.id} eventId={open.id} isNew={open.isNew} onClose={close} />}
      {open?.kind === 'theme' && <ThemeSpanPanel key={open.id} themeId={open.id} isNew={open.isNew} onClose={close} />}
    </div>
  );
}
