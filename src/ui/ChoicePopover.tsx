import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export default function ChoicePopover({
  title,
  options,
  onChoose,
  onCancel,
}: {
  title: string;
  options: { label: string; value: string }[];
  onChoose: (v: string) => void;
  onCancel: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus(); // focus the box, not a button, so the key that opened it can't also choose
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return createPortal(
    <div className="popover-backdrop" onClick={onCancel}>
      <div ref={box} tabIndex={-1} className="popover" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <p className="popover-title">{title}</p>
        <div className="actions">
          {options.map((o, i) => (
            <button key={o.value} type="button" className={i === 0 ? 'primary' : ''} onClick={() => onChoose(o.value)}>
              {o.label}
            </button>
          ))}
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
