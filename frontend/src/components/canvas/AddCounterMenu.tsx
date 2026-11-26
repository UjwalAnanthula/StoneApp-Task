import { useEffect, useRef, useState } from 'react';
import { SHAPE_PRESETS, type ShapePreset } from '../../model/presets';
import { ShapeThumb } from '../ShapeThumb';
import { Icon } from '../ui/Icon';

/** "Add counter" on the drawing itself, so the first action is where the user is looking. */
export function AddCounterMenu({ onAdd }: { onAdd: (preset: ShapePreset) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div className="add-menu no-print" ref={ref} onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" className="btn btn-sm" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="plus" />
        Add counter
      </button>
      {open && (
        <div className="menu" role="menu">
          {SHAPE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                onAdd(preset);
                setOpen(false);
              }}
            >
              <ShapeThumb piece={preset.make()} size={26} />
              <span>
                <strong>{preset.name}</strong>
                <small>{preset.description}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
