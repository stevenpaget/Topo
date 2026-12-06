import { useState } from 'react';
import type { EventType, TopoEvent } from '../model/types';
import { unitEnd } from '../model/weeks';
import ChoicePopover from './ChoicePopover';
import { LinksEditor, TextArea, TextField, WeekSelect } from './fields';
import { usePlan } from './PlanContext';

const TYPES: { value: EventType; label: string }[] = [
  { value: 'capstone', label: 'Capstone' },
  { value: 'trip', label: 'Field trip' },
  { value: 'non-instructional', label: 'Non-instructional' },
  { value: 'school', label: 'School event' },
];

export default function EventPanel({ eventId, isNew, onClose }: { eventId: string; isNew?: boolean; onClose: () => void }) {
  const { plan, dispatch } = usePlan();
  const [confirm, setConfirm] = useState(false);
  const e = plan.events.find((x) => x.id === eventId);
  if (!e) return null;
  const update = (patch: Partial<Omit<TopoEvent, 'id'>>) => dispatch({ type: 'event/update', id: e.id, patch });
  const nearby = plan.units.filter((u) => u.start <= e.end + 2 && unitEnd(plan.weeks, u.start, u.length) >= e.start - 2);

  return (
    <aside className="side-panel" role="complementary" aria-label="Event details">
      <div className="panel-head">
        <h2>Event</h2>
        <button type="button" aria-label="Close panel" onClick={onClose}>✕</button>
      </div>
      <TextField label="Name" value={e.name} onCommit={(name) => update({ name })} autoFocus={isNew} />
      <label>
        Type
        <select value={e.type} onChange={(ev) => update({ type: ev.target.value as EventType })}>
          {TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
      </label>
      <div className="field-row">
        <WeekSelect label="Starts" weeks={plan.weeks} value={e.start} onChange={(start) => update({ start, end: Math.max(start, e.end) })} />
        <WeekSelect label="Ends" weeks={plan.weeks} value={e.end} onChange={(end) => update({ end })} />
      </div>
      <TextField label="Dates (as you'd write them)" value={e.datesText} onCommit={(datesText) => update({ datesText })} />
      <TextArea label="Notes" value={e.notes} onCommit={(notes) => update({ notes })} />
      <LinksEditor links={e.links} onChange={(links) => update({ links })} />
      {nearby.length > 0 && (
        <fieldset>
          <legend>Linked units</legend>
          {nearby.map((u) => (
            <label key={u.id} className="inline">
              <input
                type="checkbox"
                checked={e.unitIds.includes(u.id)}
                onChange={(ev) => update({ unitIds: ev.target.checked ? [...e.unitIds, u.id] : e.unitIds.filter((x) => x !== u.id) })}
              />
              {u.name}
            </label>
          ))}
        </fieldset>
      )}
      <button type="button" className="danger" onClick={() => setConfirm(true)}>Delete event</button>
      {confirm && (
        <ChoicePopover
          title="Delete this event?"
          options={[{ label: 'Delete', value: 'delete' }]}
          onCancel={() => setConfirm(false)}
          onChoose={() => {
            dispatch({ type: 'event/remove', id: e.id });
            onClose();
          }}
        />
      )}
    </aside>
  );
}
