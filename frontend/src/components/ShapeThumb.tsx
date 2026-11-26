import { buildPiece } from '../model/geometry';
import type { Piece } from '../model/types';

/** A small outline of a piece, for picking a starting shape. */
export function ShapeThumb({ piece, size = 56 }: { piece: Piece; size?: number }) {
  const g = buildPiece(piece);
  const b = g.bounds;
  const pad = Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.08;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`${b.minX - pad} ${b.minY - pad} ${b.maxX - b.minX + 2 * pad} ${b.maxY - b.minY + 2 * pad}`}
      aria-hidden="true"
      className="thumb"
    >
      <path d={g.outline} fill="#ebe8e2" stroke="#2a2f35" strokeWidth={1.3} vectorEffect="non-scaling-stroke" />
      {g.edges
        .filter((e) => e.kind !== 'finished')
        .map((e) => (
          <line
            key={e.id}
            x1={e.a.x}
            y1={e.a.y}
            x2={e.b.x}
            y2={e.b.y}
            stroke={e.kind === 'splash' ? '#d8c39f' : '#b8b3aa'}
            strokeWidth={3}
            vectorEffect="non-scaling-stroke"
          />
        ))}
    </svg>
  );
}
