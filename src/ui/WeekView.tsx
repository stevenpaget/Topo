import { useState } from 'react';
import type { Lesson, Unit } from '../model/types';
import { teachingOffset, unitEnd, weekOfLesson } from '../model/weeks';
import { copyText } from './fields';
import { usePlan } from './PlanContext';
import type { OpenTarget } from './YearView';
import { currentWeekIndex } from './yearGeometry';

function landingWeek(mondays: string[], today: Date): number {
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  if (!mondays.length || iso < mondays[0]) return 0;
  return mondays.length - 1;
}

export default function WeekView({ today = new Date(), onOpen = () => {} }: { today?: Date; onOpen?: (t: OpenTarget) => void }) {
  const { plan, dispatch } = usePlan();
  const todayIndex = (() => {
    const i = currentWeekIndex(plan.weeks, today);
    return i >= 0 ? i : landingWeek(plan.weeks.map((w) => w.mondayISO), today);
  })();
  const [index, setIndex] = useState(todayIndex);
  const [copied, setCopied] = useState('');
  const i = Math.min(Math.max(0, index), plan.weeks.length - 1);
  const week = plan.weeks[i];
  if (!week) return <p>This year has no weeks.</p>;

  const end = (u: Unit) => unitEnd(plan.weeks, u.start, u.length);
  const lessonsHere = (u: Unit): Lesson[] => u.lessons.filter((l) => weekOfLesson(plan.weeks, u, l) === i);
  const events = plan.events.filter((e) => e.start <= i && e.end >= i);
  const themes = plan.themes.filter((t) => t.start <= i && t.end >= i);

  async function copy(text: string) {
    setCopied((await copyText(text)) ? 'Prompt copied' : 'Could not copy — select the text and copy it instead');
  }

  return (
    <section className="week-view">
      <div className="week-nav">
        <button type="button" aria-label="Previous week" onClick={() => setIndex(i - 1)} disabled={i === 0}>←</button>
        <h2>
          Week {i + 1} · {week.label}
        </h2>
        <button type="button" aria-label="Next week" onClick={() => setIndex(i + 1)} disabled={i === plan.weeks.length - 1}>→</button>
        <button type="button" onClick={() => setIndex(todayIndex)}>Today</button>
        {week.isBreak && <span className="badge">Break</span>}
      </div>
      {week.note && <p className="week-note">{week.note}</p>}
      {copied && <p className="copied" role="status">{copied}</p>}

      <div className="week-grid">
        {plan.subjects.map((s) => {
          const units = plan.units.filter((u) => u.subjectIds.includes(s.id));
          const active = units.filter((u) => u.start <= i && end(u) >= i);
          const outside = units.filter((u) => !active.includes(u) && lessonsHere(u).length > 0);
          return (
            <section key={s.id} role="region" aria-label={s.name} className="week-subject" style={{ borderTopColor: s.accent }}>
              <h3 style={{ color: s.text }}>{s.name}</h3>
              {active.length === 0 && outside.length === 0 && <p className="empty">—</p>}
              {[...active, ...outside].map((u) => {
                const inSpan = active.includes(u);
                return (
                  <div key={u.id} className="week-unit" style={{ background: s.fill }}>
                    <button type="button" className="link" onClick={() => onOpen({ kind: 'unit', id: u.id })}>
                      {u.name}
                    </button>
                    {inSpan ? (
                      <span className="progress">{`week ${teachingOffset(plan.weeks, u.start, i) + 1} of ${u.length}`}</span>
                    ) : (
                      <span className="progress">outside unit dates</span>
                    )}
                    <ul>
                      {lessonsHere(u).map((l) => (
                        <li key={l.id}>
                          <label className="inline">
                            <input
                              type="checkbox"
                              checked={l.done}
                              aria-label={`Done: ${l.title}`}
                              onChange={(e) => dispatch({ type: 'lesson/update', unitId: u.id, id: l.id, patch: { done: e.target.checked } })}
                            />
                            <span>{l.title}</span>
                          </label>
                          {l.prompt && (
                            <button type="button" className="small" onClick={() => copy(l.prompt)} aria-label={`Copy prompt for ${l.title}`}>
                              Copy prompt
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>

      <div className="week-extra">
        <section role="region" aria-label="Events" className="week-subject">
          <h3>Events</h3>
          {events.length === 0 && <p className="empty">—</p>}
          {events.map((e) => (
            <p key={e.id}>
              <button type="button" className="link" onClick={() => onOpen({ kind: 'event', id: e.id })}>
                {e.name}
              </button>
              {e.datesText && <span className="progress"> {e.datesText}</span>}
            </p>
          ))}
        </section>
        <section role="region" aria-label="Theme" className="week-subject">
          <h3>Theme</h3>
          {themes.length === 0 && <p className="empty">—</p>}
          {themes.map((t) => (
            <div key={t.id}>
              <button type="button" className="link" onClick={() => onOpen({ kind: 'theme', id: t.id })}>
                {t.name}
              </button>
              {t.description && <p>{t.description}</p>}
            </div>
          ))}
        </section>
      </div>
    </section>
  );
}
