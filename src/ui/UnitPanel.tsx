import { useEffect, useState } from 'react';
import { newLesson } from '../model/defaults';
import { affectedByShift } from '../model/schedule';
import type { Lesson, Unit } from '../model/types';
import { isTeaching, teachingOffset, unitEnd, weekOfLesson } from '../model/weeks';
import ChoicePopover from './ChoicePopover';
import { ChipInput, LinksEditor, ListEditor, TextArea, TextField, WeekSelect, copyText, weekOptionLabel } from './fields';
import OutcomePicker from './OutcomePicker';
import { usePlan } from './PlanContext';

type Choice = { title: string; options: { label: string; value: string }[]; onChoose: (v: string) => void };

const UNSCHEDULED = 'unscheduled';

export default function UnitPanel({ unitId, isNew, onClose }: { unitId: string; isNew?: boolean; onClose: () => void }) {
  const { plan, dispatch } = usePlan();
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonWeek, setLessonWeek] = useState<string>(UNSCHEDULED);
  const [copied, setCopied] = useState('');
  const u = plan.units.find((x) => x.id === unitId);
  if (!u) return null;

  const update = (patch: Partial<Omit<Unit, 'id' | 'start' | 'length'>>) => dispatch({ type: 'unit/update', id: u.id, patch });
  const end = unitEnd(plan.weeks, u.start, u.length);
  const themes = plan.themes.filter((t) => t.start <= end && t.end >= u.start);

  const ask = (c: Choice) => setChoice(c);

  function changeStart(start: number) {
    if (start === u!.start) return;
    if (affectedByShift(plan, u!.id, start, u!.length).length === 0) {
      dispatch({ type: 'unit/move', id: u!.id, start, mode: 'only' });
      return;
    }
    ask({
      title: 'Move later units too?',
      options: [
        { label: 'Push later units', value: 'push' },
        { label: 'Move only this one', value: 'only' },
      ],
      onChoose: (v) => dispatch({ type: 'unit/move', id: u!.id, start, mode: v as 'push' | 'only' }),
    });
  }

  function changeLength(length: number) {
    if (!Number.isFinite(length) || length < 1 || length === u!.length) return;
    const longer = length > u!.length;
    if (affectedByShift(plan, u!.id, u!.start, length).length === 0) {
      dispatch({ type: 'unit/resize', id: u!.id, length, mode: longer ? 'only' : 'leave' });
      return;
    }
    ask(
      longer
        ? {
            title: 'Move later units too?',
            options: [
              { label: 'Push later units', value: 'push' },
              { label: 'Move only this one', value: 'only' },
            ],
            onChoose: (v) => dispatch({ type: 'unit/resize', id: u!.id, length, mode: v as 'push' | 'only' }),
          }
        : {
            title: 'Close the gap?',
            options: [
              { label: 'Close the gap', value: 'close' },
              { label: 'Leave the gap', value: 'leave' },
            ],
            onChoose: (v) => dispatch({ type: 'unit/resize', id: u!.id, length, mode: v as 'close' | 'leave' }),
          },
    );
  }

  function remove() {
    const after = () => onClose();
    const following = plan.units.some(
      (x) => x.id !== u!.id && !x.pinned && x.start > u!.start && x.subjectIds.some((s) => u!.subjectIds.includes(s)),
    );
    ask(
      following
        ? {
            title: 'Close the gap?',
            options: [
              { label: 'Close the gap', value: 'close' },
              { label: 'Leave the gap', value: 'leave' },
            ],
            onChoose: (v) => {
              dispatch({ type: 'unit/remove', id: u!.id, mode: v as 'close' | 'leave' });
              after();
            },
          }
        : {
            title: 'Delete this unit?',
            options: [{ label: 'Delete', value: 'leave' }],
            onChoose: () => {
              dispatch({ type: 'unit/remove', id: u!.id, mode: 'leave' });
              after();
            },
          },
    );
  }

  function addLesson() {
    if (!lessonTitle.trim()) return;
    const weekOffset = lessonWeek === UNSCHEDULED ? null : teachingOffset(plan.weeks, u!.start, Number(lessonWeek));
    dispatch({ type: 'lesson/add', unitId: u!.id, lesson: newLesson({ title: lessonTitle.trim(), weekOffset }) });
    setLessonTitle('');
  }

  const updateLesson = (l: Lesson, patch: Partial<Omit<Lesson, 'id'>>) => dispatch({ type: 'lesson/update', unitId: u.id, id: l.id, patch });

  async function copy(text: string, what: string) {
    setCopied((await copyText(text)) ? `${what} copied` : 'Could not copy — select the text and copy it instead');
  }

  // Group lessons by the week they fall in.
  const groups = new Map<string, { label: string; order: number; lessons: Lesson[] }>();
  for (const l of u.lessons) {
    const w = weekOfLesson(plan.weeks, u, l);
    const key = w === null ? UNSCHEDULED : String(w);
    const label = w === null ? 'Unscheduled' : weekOptionLabel(plan.weeks, w);
    const g = groups.get(key) ?? { label, order: w ?? Number.MAX_SAFE_INTEGER, lessons: [] };
    g.lessons.push(l);
    groups.set(key, g);
  }
  const orderedGroups = [...groups.values()].sort((a, b) => a.order - b.order);

  const unitWeeks: number[] = [];
  for (let i = u.start; i <= Math.min(end, plan.weeks.length - 1); i++) if (isTeaching(plan.weeks, i)) unitWeeks.push(i);
  const otherWeeks = plan.weeks.map((_, i) => i).filter((i) => isTeaching(plan.weeks, i) && !unitWeeks.includes(i));

  return (
    <aside className="side-panel" role="complementary" aria-label="Unit details">
      <div className="panel-head">
        <h2>Unit</h2>
        <button type="button" aria-label="Close panel" onClick={onClose}>✕</button>
      </div>

      <TextField label="Name" value={u.name} onCommit={(name) => update({ name })} autoFocus={isNew} />

      <fieldset className="subject-pick">
        <legend>Subjects</legend>
        {plan.subjects.map((s) => (
          <label key={s.id} className="chip" style={{ borderColor: s.accent }}>
            <input
              type="checkbox"
              checked={u.subjectIds.includes(s.id)}
              onChange={(e) => {
                const next = e.target.checked ? [...u.subjectIds, s.id] : u.subjectIds.filter((x) => x !== s.id);
                if (next.length) update({ subjectIds: plan.subjects.map((x) => x.id).filter((id) => next.includes(id)) });
              }}
            />
            {s.name}
          </label>
        ))}
      </fieldset>

      <div className="field-row">
        <WeekSelect label="Starts" weeks={plan.weeks} value={u.start} onChange={changeStart} includeBreaks={false} />
        <LengthField value={u.length} onCommit={changeLength} />
      </div>
      <label className="inline">
        <input type="checkbox" checked={u.pinned} onChange={(e) => update({ pinned: e.target.checked })} />
        Fixed dates — don't move automatically
      </label>

      <ListEditor label="Sub-headings" addLabel="New sub-heading" items={u.subheadings} onChange={(subheadings) => update({ subheadings })} />

      <section className="lessons">
        <h3>Lessons</h3>
        {orderedGroups.map((g) => (
          <section key={g.label} role="group" aria-label={g.label} className="lesson-group">
            <h4>{g.label}</h4>
            <ul>
              {g.lessons.map((l) => (
                <li key={l.id}>
                  <label className="inline">
                    <input type="checkbox" checked={l.done} onChange={(e) => updateLesson(l, { done: e.target.checked })} aria-label={`Done: ${l.title}`} />
                    {l.title}
                  </label>
                  <details>
                    <summary>Details</summary>
                    <TextArea label="Prompt" value={l.prompt} onCommit={(prompt) => updateLesson(l, { prompt })} />
                    {l.prompt && (
                      <button type="button" onClick={() => copy(l.prompt, 'Lesson prompt')}>Copy lesson prompt</button>
                    )}
                    <TextArea label="Notes" value={l.notes} onCommit={(notes) => updateLesson(l, { notes })} />
                    <button type="button" onClick={() => dispatch({ type: 'lesson/remove', unitId: u.id, id: l.id })}>Delete lesson</button>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <div className="add-row">
          <input
            aria-label="New lesson"
            placeholder="New lesson"
            value={lessonTitle}
            onChange={(e) => setLessonTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addLesson();
            }}
          />
          <select aria-label="Week for new lesson" value={lessonWeek} onChange={(e) => setLessonWeek(e.target.value)}>
            <option value={UNSCHEDULED}>Unscheduled</option>
            <optgroup label="This unit">
              {unitWeeks.map((i) => (
                <option key={i} value={i}>{weekOptionLabel(plan.weeks, i)}</option>
              ))}
            </optgroup>
            <optgroup label="Other weeks">
              {otherWeeks.map((i) => (
                <option key={i} value={i}>{weekOptionLabel(plan.weeks, i)}</option>
              ))}
            </optgroup>
          </select>
          <button type="button" onClick={addLesson}>Add lesson</button>
        </div>
      </section>

      <TextArea label="Notes" value={u.notes} onCommit={(notes) => update({ notes })} />
      <LinksEditor links={u.links} onChange={(links) => update({ links })} />
      <ChipInput
        label="Outcome codes"
        addLabel="Add outcome code"
        values={u.outcomeCodes}
        onChange={(outcomeCodes) => update({ outcomeCodes })}
        options={plan.outcomes.map((o) => ({ value: o.code, label: o.description }))}
      />
      <button type="button" className="choose-outcomes" onClick={() => setPicking(true)}>
        Choose outcomes
      </button>
      {picking && <OutcomePicker plan={plan} unit={u} onChange={(outcomeCodes) => update({ outcomeCodes })} onClose={() => setPicking(false)} />}

      <TextArea label="Prompt" value={u.prompt} onCommit={(prompt) => update({ prompt })} />
      <button type="button" onClick={() => copy(u.prompt, 'Prompt')} disabled={!u.prompt}>Copy prompt</button>

      {themes.length > 0 && (
        <fieldset className="theme-notes">
          <legend>How this unit carries the theme</legend>
          {themes.map((t) => (
            <TextArea key={t.id} label={t.name} value={u.themeNotes[t.id] ?? ''} onCommit={(v) => update({ themeNotes: { ...u.themeNotes, [t.id]: v } })} />
          ))}
        </fieldset>
      )}

      {copied && <p className="copied" role="status">{copied}</p>}

      <button type="button" className="danger" onClick={remove}>Delete unit</button>

      {choice && (
        <ChoicePopover
          title={choice.title}
          options={choice.options}
          onCancel={() => setChoice(null)}
          onChoose={(v) => {
            setChoice(null);
            choice.onChoose(v);
          }}
        />
      )}
    </aside>
  );
}

function LengthField({ value, onCommit }: { value: number; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const n = Math.round(Number(draft));
    if (Number.isFinite(n) && n >= 1 && n !== value) onCommit(n);
    else setDraft(String(value));
  };
  return (
    <label>
      Length (teaching weeks)
      <input
        type="number"
        min={1}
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
