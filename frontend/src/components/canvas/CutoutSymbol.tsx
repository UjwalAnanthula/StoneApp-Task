import type { PointerEvent as ReactPointerEvent } from 'react';
import type { CutoutGeom } from '../../model/geometry';

interface Props {
  g: CutoutGeom;
  k: number;
  selected?: boolean;
  onPointerDown?: (e: ReactPointerEvent) => void;
  onFocus?: () => void;
}

/** Plan symbol for a sink or cooktop, drawn in the cutout's own frame (x along the counter, y toward the front). */
export function CutoutSymbol({ g, k, selected, onPointerDown, onFocus }: Props) {
  const { type, center } = g;
  const w = type.width / 2;
  const d = type.depth / 2;
  const interactive = !!onPointerDown;
  const cls = `cutout-group${selected ? ' selected' : ''}${g.warning ? ' warning' : ''}`;

  let body;
  if (type.id === 'cooktop') {
    body = (
      <>
        <rect x={-w} y={-d} width={type.width} height={type.depth} rx={0.75} className="co-glass" vectorEffect="non-scaling-stroke" />
        {[
          [-7, -5, 4],
          [7, -5, 3],
          [-7, 5, 3],
          [7, 5, 4],
        ].map(([x, y, r]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r={r} className="co-burner" vectorEffect="non-scaling-stroke" />
        ))}
      </>
    );
  } else if (type.shape === 'oval') {
    body = (
      <>
        <ellipse rx={w} ry={d} className="co-outline" vectorEffect="non-scaling-stroke" />
        <ellipse rx={w - 1.5} ry={d - 1.5} className="co-inner" vectorEffect="non-scaling-stroke" />
        <circle r={1} className="co-drain" vectorEffect="non-scaling-stroke" />
      </>
    );
  } else if (type.id === 'dropin') {
    // A drop-in sink's rim sits on the stone, past the cutout
    body = (
      <>
        <rect x={-w - 1} y={-d - 1} width={type.width + 2} height={type.depth + 2} rx={2.5} className="co-rim" vectorEffect="non-scaling-stroke" />
        <rect x={-w + 1} y={-d + 1} width={type.width - 2} height={type.depth - 2} rx={2.5} className="co-inner" vectorEffect="non-scaling-stroke" />
        <circle r={1.6} className="co-drain" vectorEffect="non-scaling-stroke" />
      </>
    );
  } else {
    body = (
      <>
        <rect x={-w} y={-d} width={type.width} height={type.depth} rx={type.id === 'prep' ? 1.5 : 2} className="co-outline" vectorEffect="non-scaling-stroke" />
        <rect x={-w + 1.25} y={-d + 1.25} width={type.width - 2.5} height={type.depth - 2.5} rx={2.5} className="co-inner" vectorEffect="non-scaling-stroke" />
        <circle r={1.6} className="co-drain" vectorEffect="non-scaling-stroke" />
        {type.frontOpen && <line x1={-w} y1={d} x2={w} y2={d} className="co-apron" vectorEffect="non-scaling-stroke" />}
      </>
    );
  }

  return (
    <g
      className={cls}
      onPointerDown={onPointerDown}
      onFocus={onFocus}
      tabIndex={interactive ? 0 : undefined}
      role={interactive ? 'button' : undefined}
      aria-label={interactive ? `${type.name}${g.warning ? `: ${g.warning}` : ''}` : undefined}
    >
      {interactive && <title>{`${type.name}${g.warning ? ` (${g.warning})` : ''}. Drag to move, onto another leg too.`}</title>}
      <g transform={`translate(${center.x} ${center.y}) rotate(${g.angle})`}>{body}</g>
      {g.holes.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={Math.max(0.7, 2.2 * k)} className="co-hole" vectorEffect="non-scaling-stroke" />
      ))}
    </g>
  );
}
