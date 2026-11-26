import { formatInches } from '../../model/format';
import { add, type EdgeGeom, mul, unit, sub } from '../../model/geometry';

/**
 * An architectural dimension for one edge: extension lines, a dimension line with slash ticks
 * and the length on it. `gap` is how far outside the edge the line sits, `k` is inches per pixel.
 */
export function Dimension({ edge, gap, k }: { edge: EdgeGeom; gap: number; k: number }) {
  const out = edge.outward;
  const dir = unit(sub(edge.b, edge.a));
  const a = add(edge.a, mul(out, gap));
  const b = add(edge.b, mul(out, gap));
  const extFrom = 3 * k;
  const extTo = gap + 4 * k;
  const tick = mul(unit(add(dir, out)), 3.5 * k);
  const mid = mul(add(a, b), 0.5);
  let angle = (Math.atan2(dir.y, dir.x) * 180) / Math.PI;
  if (angle > 90.5 || angle < -89.5) angle += 180;

  return (
    <g aria-hidden="true">
      <line x1={edge.a.x + out.x * extFrom} y1={edge.a.y + out.y * extFrom} x2={edge.a.x + out.x * extTo} y2={edge.a.y + out.y * extTo} className="dim-line" vectorEffect="non-scaling-stroke" />
      <line x1={edge.b.x + out.x * extFrom} y1={edge.b.y + out.y * extFrom} x2={edge.b.x + out.x * extTo} y2={edge.b.y + out.y * extTo} className="dim-line" vectorEffect="non-scaling-stroke" />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="dim-line" vectorEffect="non-scaling-stroke" />
      <line x1={a.x - tick.x} y1={a.y - tick.y} x2={a.x + tick.x} y2={a.y + tick.y} className="dim-tick" vectorEffect="non-scaling-stroke" />
      <line x1={b.x - tick.x} y1={b.y - tick.y} x2={b.x + tick.x} y2={b.y + tick.y} className="dim-tick" vectorEffect="non-scaling-stroke" />
      <text x={mid.x} y={mid.y} transform={`rotate(${angle} ${mid.x} ${mid.y})`} className="dim-text" style={{ fontSize: 11 * k }}>
        {formatInches(edge.length)}
      </text>
    </g>
  );
}
