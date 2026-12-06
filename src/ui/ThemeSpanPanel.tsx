import { useState } from 'react';
import type { Theme } from '../model/types';
import ChoicePopover from './ChoicePopover';
import { TextArea, TextField, WeekSelect } from './fields';
import { usePlan } from './PlanContext';

export default function ThemeSpanPanel({ themeId, isNew, onClose }: { themeId: string; isNew?: boolean; onClose: () => void }) {
  const { plan, dispatch } = usePlan();
  const [confirm, setConfirm] = useState(false);
  const t = plan.themes.find((x) => x.id === themeId);
  if (!t) return null;
  const update = (patch: Partial<Omit<Theme, 'id'>>) => dispatch({ type: 'theme/update', id: t.id, patch });

  return (
    <aside className="side-panel" role="complementary" aria-label="Theme details">
      <div className="panel-head">
        <h2>Theme</h2>
        <button type="button" aria-label="Close panel" onClick={onClose}>✕</button>
      </div>
      <TextField label="Name" value={t.name} onCommit={(name) => update({ name })} autoFocus={isNew} />
      <div className="field-row">
        <WeekSelect label="Starts" weeks={plan.weeks} value={t.start} onChange={(start) => update({ start, end: Math.max(start, t.end) })} />
        <WeekSelect label="Ends" weeks={plan.weeks} value={t.end} onChange={(end) => update({ end })} />
      </div>
      <TextArea label="Description" value={t.description} onCommit={(description) => update({ description })} />
      <TextArea label="Notes" value={t.notes} onCommit={(notes) => update({ notes })} />
      <p className="hint">Journal prompts, reflection tools and the capstone link are coming in the next update.</p>
      <button type="button" className="danger" onClick={() => setConfirm(true)}>Delete theme</button>
      {confirm && (
        <ChoicePopover
          title="Delete this theme?"
          options={[{ label: 'Delete', value: 'delete' }]}
          onCancel={() => setConfirm(false)}
          onChoose={() => {
            dispatch({ type: 'theme/remove', id: t.id });
            onClose();
          }}
        />
      )}
    </aside>
  );
}
