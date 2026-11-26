import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Vec } from '../../model/geometry';

interface Props {
  at: Vec;
  /** Direction the arrow points, degrees. */
  angle: number;
  /** Inches per screen pixel. */
  k: number;
  active: boolean;
  label: string;
  /** Shown beside the handle while dragging. */
  value: string | null;
  onPointerDown: (e: ReactPointerEvent) => void;
  onNudge: (delta: number) => void;
}

/** A double-arrow handle for stretching a leg's length or depth. Arrow keys nudge ½″ (Shift: 6″). */
export function ResizeHandle({ at, angle, k, active, label, value, onPointerDown, onNudge }: Props) {
  const a = 5 * k;
  const head = 2.5 * k;
  return (
    <g
      transform={`translate(${at.x} ${at.y})`}
      className={`resize-handle${active ? ' active' : ''}`}
      tabIndex={0}
      role="button"
      aria-label={label}
      onPointerDown={onPointerDown}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 6 : 0.5;
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') onNudge(step);
        else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') onNudge(-step);
        else return;
        e.preventDefault();
      }}
    >
      <title>{label}</title>
      <circle r={8 * k} vectorEffect="non-scaling-stroke" />
      <path
        transform={`rotate(${angle})`}
        d={`M${-a} 0 L${a} 0 M${-a + head} ${-head} L${-a} 0 L${-a + head} ${head} M${a - head} ${-head} L${a} 0 L${a - head} ${head}`}
        vectorEffect="non-scaling-stroke"
      />
      {value && (
        <text x={12 * k} y={-12 * k} className="handle-value" style={{ fontSize: 12 * k }}>
          {value}
        </text>
      )}
    </g>
  );
}
