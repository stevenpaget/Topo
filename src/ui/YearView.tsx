import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent as RPointerEvent, type KeyboardEvent } from 'react';
import { newEvent, newTheme, newUnit } from '../model/defaults';
import { affectedByShift, laneUnits } from '../model/schedule';
import type { Plan, Subject, Unit } from '../model/types';
import { isTeaching, unitEnd } from '../model/weeks';
import ChoicePopover from './ChoicePopover';
import { usePlan } from './PlanContext';
import { WEEK_PX_DEFAULT, WEEK_PX_MAX, WEEK_PX_MIN, barColumns, beyondYear, currentWeekIndex, pxToWeekDelta } from './yearGeometry';

export type OpenTarget = { kind: 'unit' | 'event' | 'theme'; id: string; isNew?: boolean };

const LABEL_PX = 150;
const THEME_SHADES = ['var(--theme-a)', 'var(--theme-b)'];
const DRAG_THRESHOLD_PX = 4;

type Drag = { unitId: string; kind: 'move' | 'resize'; startX: number; dx: number };
type Choice = { title: string; options: { label: string; value: string }[]; onChoose: (v: string) => void };

/** Number of teaching weeks from start to end (inclusive). */
function teachingLength(plan: Plan, start: number, end: number): number {
  let n = 0;
  for (let i = start; i <= end; i++) if (isTeaching(plan.weeks, i)) n++;
  return Math.max(1, n);
}

function cellIndex(e: MouseEvent<HTMLElement>, weekPx: number, n: number): number {
  const rect = e.currentTarget.getBoundingClientRect();
  return Math.min(n - 1, Math.max(0, Math.floor((e.clientX - rect.left) / weekPx)));
}

export default function YearView({
  weekPx: fixedPx,
  today = new Date(),
  onOpen = () => {},
}: {
  weekPx?: number;
  today?: Date;
  onOpen?: (t: OpenTarget) => void;
}) {
  const { plan, dispatch } = usePlan();
  const [zoom, setZoom] = useState(WEEK_PX_DEFAULT);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [showThemes, setShowThemes] = useState(true);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [menuWeek, setMenuWeek] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const justDragged = useRef(false);
  const planRef = useRef(plan);
  planRef.current = plan;

  const weekPx = fixedPx ?? zoom;
  const n = plan.weeks.length;
  const current = currentWeekIndex(plan.weeks, today);
  const cols: CSSProperties = { gridTemplateColumns: `repeat(${n}, ${weekPx}px)` };
  const visible = plan.subjects.filter((s) => !hidden.has(s.id));
  const beyond = plan.units.filter((u) => beyondYear(plan.weeks, u));

  function toggleSubject(id: string) {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setHidden(next);
  }

  function applyMove(u: Unit, newStart: number, shiftKey: boolean) {
    const p = planRef.current;
    const start = Math.max(0, newStart);
    if (start === u.start) return;
    if (shiftKey || affectedByShift(p, u.id, start, u.length).length === 0) {
      dispatch({ type: 'unit/move', id: u.id, start, mode: 'only' });
      return;
    }
    setChoice({
      title: 'Move later units too?',
      options: [
        { label: 'Push later units', value: 'push' },
        { label: 'Move only this one', value: 'only' },
      ],
      onChoose: (v) => dispatch({ type: 'unit/move', id: u.id, start, mode: v as 'push' | 'only' }),
    });
  }

  function applyResize(u: Unit, newLength: number, shiftKey: boolean) {
    const p = planRef.current;
    const length = Math.max(1, newLength);
    if (length === u.length) return;
    const longer = length > u.length;
    const affected = affectedByShift(p, u.id, u.start, length).length > 0;
    if (shiftKey || !affected) {
      dispatch({ type: 'unit/resize', id: u.id, length, mode: longer ? 'only' : 'leave' });
      return;
    }
    setChoice(
      longer
        ? {
            title: 'Move later units too?',
            options: [
              { label: 'Push later units', value: 'push' },
              { label: 'Move only this one', value: 'only' },
            ],
            onChoose: (v) => dispatch({ type: 'unit/resize', id: u.id, length, mode: v as 'push' | 'only' }),
          }
        : {
            title: 'Close the gap?',
            options: [
              { label: 'Close the gap', value: 'close' },
              { label: 'Leave the gap', value: 'leave' },
            ],
            onChoose: (v) => dispatch({ type: 'unit/resize', id: u.id, length, mode: v as 'close' | 'leave' }),
          },
    );
  }

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const next = { ...d, dx: e.clientX - d.startX };
      dragRef.current = next;
      setDrag(next);
    };
    const up = (e: PointerEvent) => {
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d) return;
      const dx = e.clientX - d.startX;
      if (Math.abs(dx) < DRAG_THRESHOLD_PX) return;
      justDragged.current = true;
      const p = planRef.current;
      const u = p.units.find((x) => x.id === d.unitId);
      if (!u) return;
      const delta = pxToWeekDelta(dx, weekPx);
      if (d.kind === 'move') applyMove(u, u.start + delta, e.shiftKey);
      else {
        const end = unitEnd(p.weeks, u.start, u.length) + delta;
        applyResize(u, end < u.start ? 1 : teachingLength(p, u.start, end), e.shiftKey);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag !== null, weekPx]);

  function startDrag(e: RPointerEvent, u: Unit, kind: Drag['kind']) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const d = { unitId: u.id, kind, startX: e.clientX, dx: 0 };
    dragRef.current = d;
    setDrag(d);
  }

  function onBarKey(e: KeyboardEvent, u: Unit) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const step = e.key === 'ArrowRight' ? 1 : -1;
    if (e.shiftKey) {
      const length = Math.max(1, u.length + step);
      if (length !== u.length) dispatch({ type: 'unit/resize', id: u.id, length, mode: step > 0 ? 'only' : 'leave' });
    } else {
      const start = Math.max(0, u.start + step);
      if (start !== u.start) dispatch({ type: 'unit/move', id: u.id, start, mode: 'only' });
    }
  }

  function createUnit(e: MouseEvent<HTMLElement>, s: Subject) {
    if (e.target !== e.currentTarget) return;
    const u = newUnit({ subjectIds: [s.id], start: cellIndex(e, weekPx, n), name: 'Untitled unit' });
    dispatch({ type: 'unit/add', unit: u });
    onOpen({ kind: 'unit', id: u.id, isNew: true });
  }

  function createEvent(e: MouseEvent<HTMLElement>) {
    if (e.target !== e.currentTarget) return;
    const ev = newEvent({ start: cellIndex(e, weekPx, n) });
    dispatch({ type: 'event/add', event: ev });
    onOpen({ kind: 'event', id: ev.id, isNew: true });
  }

  function createTheme(e: MouseEvent<HTMLElement>) {
    if (e.target !== e.currentTarget) return;
    const start = cellIndex(e, weekPx, n);
    const t = newTheme({ start, end: Math.min(start + 4, n - 1) });
    dispatch({ type: 'theme/add', theme: t });
    onOpen({ kind: 'theme', id: t.id, isNew: true });
  }

  const bar = (u: Unit, s: Subject) => {
    const { from, to } = barColumns(plan.weeks, u);
    const d = drag?.unitId === u.id ? drag : null;
    const style: CSSProperties = { gridColumn: `${from} / ${to + 1}`, background: s.fill, color: s.text, borderLeftColor: s.accent };
    if (d?.kind === 'move') style.transform = `translateX(${d.dx}px)`;
    if (d?.kind === 'resize') style.marginRight = -d.dx;
    return (
      <div key={`${u.id}-${s.id}`} className={`bar${u.pinned ? ' pinned' : ''}${d ? ' dragging' : ''}`} style={style}>
        <button
          type="button"
          className="bar-main"
          onPointerDown={(e) => startDrag(e, u, 'move')}
          onKeyDown={(e) => onBarKey(e, u)}
          onClick={() => {
            if (justDragged.current) {
              justDragged.current = false;
              return;
            }
            onOpen({ kind: 'unit', id: u.id });
          }}
          title={u.name}
        >
          {u.pinned && <span aria-hidden="true">📌 </span>}
          {u.name}
          {u.subjectIds.length > 1 && <span className="integrated"> ⇄ integrated</span>}
        </button>
        <span
          role="button"
          tabIndex={-1}
          aria-label={`Resize ${u.name}`}
          className="resize-handle"
          onPointerDown={(e) => startDrag(e, u, 'resize')}
        />
      </div>
    );
  };

  return (
    <section className="year-view">
      <div className="toolbar">
        <fieldset className="subject-toggles">
          <legend>Show</legend>
          {plan.subjects.map((s) => (
            <label key={s.id} className="chip" style={{ borderColor: s.accent }}>
              <input type="checkbox" checked={!hidden.has(s.id)} onChange={() => toggleSubject(s.id)} />
              {s.name}
            </label>
          ))}
          <label className="chip">
            <input type="checkbox" checked={showThemes} onChange={() => setShowThemes(!showThemes)} />
            Themes
          </label>
        </fieldset>
        {fixedPx === undefined && (
          <label className="zoom">
            Zoom
            <input type="range" min={WEEK_PX_MIN} max={WEEK_PX_MAX} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
          </label>
        )}
        <p className="hint">Drag a unit to move it, drag its right edge to resize. Hold Shift to move only that unit. Click an empty space to add.</p>
      </div>

      <div className="timeline-scroll">
        <div className="timeline" role="grid" aria-label="Year timeline" style={{ width: LABEL_PX + n * weekPx }}>
          <div className="trow header" role="row">
            <div className="lane-label" />
            <div className="cells" style={cols}>
              {plan.weeks.map((w, i) => (
                <div
                  key={w.mondayISO}
                  role="columnheader"
                  tabIndex={0}
                  aria-label={`Week ${i + 1} · ${w.label}${w.isBreak ? ' · Break' : ''}${w.note ? ` · ${w.note}` : ''}`}
                  className={`week-head${w.isBreak ? ' break' : ''}${i === current ? ' current' : ''}`}
                  title={w.note || w.label}
                  onClick={() => {
                    setMenuWeek(menuWeek === i ? null : i);
                    setNoteDraft(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setMenuWeek(i);
                    }
                  }}
                >
                  <span className="wk">{i + 1}</span>
                  <span className="wl">{w.label}</span>
                  {w.isBreak && <span className="wb">Break</span>}
                  {w.note && <span className="note-dot" aria-hidden="true">•</span>}
                </div>
              ))}
            </div>
          </div>

          {menuWeek !== null && plan.weeks[menuWeek] && (
            <div className="week-menu" style={{ left: LABEL_PX + menuWeek * weekPx }}>
              <p className="popover-title">
                Week {menuWeek + 1} · {plan.weeks[menuWeek].label}
              </p>
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: 'week/update', index: menuWeek, patch: { isBreak: !plan.weeks[menuWeek].isBreak } });
                  setMenuWeek(null);
                }}
              >
                {plan.weeks[menuWeek].isBreak ? 'Unmark break' : 'Mark as break'}
              </button>
              {noteDraft === null ? (
                <button type="button" onClick={() => setNoteDraft(plan.weeks[menuWeek].note)}>
                  Edit note
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    dispatch({ type: 'week/update', index: menuWeek, patch: { note: noteDraft } });
                    setMenuWeek(null);
                    setNoteDraft(null);
                  }}
                >
                  <input aria-label="Week note" value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} autoFocus />
                  <button type="submit">Save note</button>
                </form>
              )}
              <button type="button" onClick={() => setMenuWeek(null)}>
                Close
              </button>
            </div>
          )}

          <div className="lanes">
            {showThemes &&
              plan.themes.map((t, i) => (
                <div
                  key={t.id}
                  className="theme-overlay"
                  aria-hidden="true"
                  style={{
                    left: LABEL_PX + t.start * weekPx,
                    width: Math.max(0, Math.min(t.end, n - 1) - t.start + 1) * weekPx,
                    backgroundImage: `repeating-linear-gradient(135deg, ${THEME_SHADES[i % 2]} 0 6px, transparent 6px 12px)`,
                  }}
                />
              ))}
            <div className="break-columns" aria-hidden="true" style={{ ...cols, left: LABEL_PX }}>
              {plan.weeks.map((w, i) => (
                <div key={w.mondayISO} className={`${w.isBreak ? 'break' : ''}${i === current ? ' current' : ''}`} />
              ))}
            </div>

            {visible.map((s) => (
              <div key={s.id} className="trow lane" role="row" aria-label={s.name}>
                <div className="lane-label" style={{ color: s.text, borderLeftColor: s.accent }}>
                  {s.name}
                </div>
                <div className="cells" style={cols} onClick={(e) => createUnit(e, s)}>
                  {laneUnits(plan, s.id)
                    .filter((u) => !beyondYear(plan.weeks, u))
                    .map((u) => bar(u, s))}
                </div>
              </div>
            ))}

            <div className="trow lane events" role="row" aria-label="Events">
              <div className="lane-label">Events</div>
              <div className="cells" style={cols} onClick={createEvent}>
                {plan.events
                  .filter((e) => e.start < n)
                  .map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      className={`event-chip type-${e.type}`}
                      style={{ gridColumn: `${e.start + 1} / ${Math.min(e.end, n - 1) + 2}` }}
                      onClick={() => onOpen({ kind: 'event', id: e.id })}
                      title={e.datesText || e.name}
                    >
                      <span aria-hidden="true">▲ </span>
                      {e.name}
                    </button>
                  ))}
              </div>
            </div>

            <div className="trow lane themes" role="row" aria-label="Themes">
              <div className="lane-label">Themes</div>
              <div className="cells" style={cols} onClick={createTheme}>
                {plan.themes
                  .filter((t) => t.start < n)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="theme-chip"
                      style={{ gridColumn: `${t.start + 1} / ${Math.min(t.end, n - 1) + 2}` }}
                      onClick={() => onOpen({ kind: 'theme', id: t.id })}
                    >
                      {t.name}
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {beyond.length > 0 && (
        <section className="beyond" role="region" aria-label="Beyond June">
          <h3>Beyond June</h3>
          <p>Units pushed past the last week. Open one to move it back into the year.</p>
          {beyond.map((u) => {
            const s = plan.subjects.find((x) => u.subjectIds.includes(x.id)) ?? plan.subjects[0];
            return (
              <button
                key={u.id}
                type="button"
                className="bar beyond-bar"
                style={{ background: s?.fill, color: s?.text, borderLeftColor: s?.accent }}
                onClick={() => onOpen({ kind: 'unit', id: u.id })}
              >
                {u.name}
              </button>
            );
          })}
        </section>
      )}

      {choice && (
        <ChoicePopover
          title={choice.title}
          options={choice.options}
          onCancel={() => setChoice(null)}
          onChoose={(v) => {
            choice.onChoose(v);
            setChoice(null);
          }}
        />
      )}
    </section>
  );
}
