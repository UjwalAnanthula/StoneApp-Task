import { useEffect, useRef, useState } from 'react';

const SHORTCUTS: [string, string][] = [
  ['Ctrl + Z / Ctrl + Shift + Z', 'Undo / redo'],
  ['Esc', 'Deselect, back to the job'],
  ['F · W · B', 'Selected edge: finished, wall, wall + backsplash'],
  ['S · R · C', 'Selected corner: square, radius, clip'],
  ['Delete', 'Remove the selected sink or cooktop'],
  ['Tab', 'Move between edges, corners, sinks and handles'],
  ['Arrow keys', 'Selected counter: move 1″ (Shift: 1 ft). On a handle: ½″'],
  ['Drag a counter', 'Move it around the room; the gap to the nearest counter shows'],
  ['Ctrl + scroll', 'Zoom the plan; drag empty space to pan'],
  ['?', 'Show this list'],
];

/** A short list of keyboard shortcuts, from the canvas footer or the ? key. */
export function Shortcuts() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof Element && e.target.closest('input, select, textarea');
      if (e.key === '?' && !typing) setOpen((o) => !o);
      if (e.key === 'Escape') setOpen(false);
    };
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, []);

  return (
    <div className="menu-wrap" ref={ref}>
      <button type="button" className="link-btn small" aria-expanded={open} onClick={() => setOpen(!open)}>
        Keyboard shortcuts <kbd>?</kbd>
      </button>
      {open && (
        <div className="menu menu-right menu-up shortcuts" role="dialog" aria-label="Keyboard shortcuts">
          <dl>
            {SHORTCUTS.map(([keys, what]) => (
              <div key={keys}>
                <dt>{keys}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
