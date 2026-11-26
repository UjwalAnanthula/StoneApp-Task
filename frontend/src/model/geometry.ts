import { type CutoutType, findCutoutType, type Slab } from './priceList';
import type { CornerKind, Cutout, EdgeKind, Piece } from './types';

// ---------------------------------------------------------------------------
// Vectors. Screen coordinates: x to the right, y down, units are inches.

export interface Vec {
  x: number;
  y: number;
}

export const vec = (x: number, y: number): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => vec(a.x + b.x, a.y + b.y);
export const sub = (a: Vec, b: Vec): Vec => vec(a.x - b.x, a.y - b.y);
export const mul = (a: Vec, k: number): Vec => vec(a.x * k, a.y * k);
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y;
export const cross = (a: Vec, b: Vec) => a.x * b.y - a.y * b.x;
export const len = (a: Vec) => Math.hypot(a.x, a.y);
export const dist = (a: Vec, b: Vec) => len(sub(a, b));
export const unit = (a: Vec): Vec => {
  const l = len(a);
  return l === 0 ? vec(0, 0) : mul(a, 1 / l);
};
const toRad = (deg: number) => (deg * Math.PI) / 180;
export const direction = (deg: number): Vec => vec(Math.cos(toRad(deg)), Math.sin(toRad(deg)));
/** Points from the wall toward the front of the counter: to the right of the direction of travel. */
const frontNormal = (u: Vec): Vec => vec(-u.y, u.x);

function intersectLines(p: Vec, d: Vec, q: Vec, e: Vec): Vec | null {
  const den = cross(d, e);
  if (Math.abs(den) < 1e-9) return null;
  return add(p, mul(d, cross(sub(q, p), e) / den));
}

function segmentsCross(a: Vec, b: Vec, c: Vec, d: Vec): boolean {
  const d1 = cross(sub(b, a), sub(c, a));
  const d2 = cross(sub(b, a), sub(d, a));
  const d3 = cross(sub(d, c), sub(a, c));
  const d4 = cross(sub(d, c), sub(b, c));
  return d1 * d2 < -1e-9 && d3 * d4 < -1e-9;
}

// ---------------------------------------------------------------------------
// Pieces

/** Size of a radius or clip on a corner, inches. */
export const CORNER_SIZE = 3;

export type EdgeRole = 'back' | 'front' | 'end';

export interface EdgeGeom {
  id: string;
  role: EdgeRole;
  leg: number;
  a: Vec;
  b: Vec;
  length: number;
  kind: EdgeKind;
  /** Unit vector pointing out of the piece. */
  outward: Vec;
  /** The corner at `a`. */
  startCorner: string;
}

export interface CornerGeom {
  id: string;
  at: Vec;
  convex: boolean;
  interiorDeg: number;
  /** Only exposed outside corners (both edges finished) can be rounded or clipped. */
  eligible: boolean;
  kind: CornerKind;
  /** How far the radius or clip cuts back along each edge. 0 when square. */
  trim: number;
  radius: number;
  /** Where the treated corner starts and ends, for drawing it. */
  from: Vec;
  to: Vec;
}

export interface LegFrame {
  origin: Vec;
  /** Along the wall. */
  u: Vec;
  /** Toward the front. */
  n: Vec;
  heading: number;
  length: number;
  depth: number;
  /** The stretch of this leg that's full depth and not shared with a corner, measured from origin along u. */
  usableStart: number;
  usableEnd: number;
}

export interface PieceGeometry {
  error: string | null;
  polygon: Vec[];
  edges: EdgeGeom[];
  corners: CornerGeom[];
  legs: LegFrame[];
  back: Vec[];
  front: Vec[];
  /** Square inches. Corner radii and cutouts are not deducted: that stone is still used up. */
  area: number;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  /** SVG path of the outline including radius and clipped corners. */
  outline: string;
  labelAt: Vec;
}

export function defaultEdgeKind(edgeId: string): EdgeKind {
  return edgeId.startsWith('back-') ? 'wall' : 'finished';
}

export const edgeKindOf = (piece: Piece, edgeId: string): EdgeKind => piece.edges[edgeId] ?? defaultEdgeKind(edgeId);

export function edgeName(edge: Pick<EdgeGeom, 'id' | 'role' | 'leg'>, legCount: number): string {
  const leg = legCount > 1 ? ` of leg ${edge.leg + 1}` : '';
  if (edge.role === 'back') return `Back edge${leg}`;
  if (edge.role === 'front') return `Front edge${leg}`;
  return edge.id === 'end-start' ? 'Start end' : 'Finish end';
}

/** "Front corner, finish end", "Inside corner, legs 1–2"… */
export function cornerName(corner: Pick<CornerGeom, 'id' | 'convex'>): string {
  const side = corner.id.endsWith('-front') ? 'Front' : 'Back';
  if (corner.id.startsWith('start-')) return `${side} corner, start end`;
  if (corner.id.startsWith('end-')) return `${side} corner, finish end`;
  const leg = Number(corner.id.split('-')[1]);
  return `${corner.convex ? 'Outside' : 'Inside'} corner, legs ${leg + 1}–${leg + 2}`;
}

export function buildPiece(piece: Piece): PieceGeometry {
  const legs = piece.legs;
  const n = legs.length;
  let error: string | null = null;

  if (n === 0) error = 'This piece has no legs.';
  legs.forEach((leg, i) => {
    if (!(leg.length > 0) || !(leg.depth > 0)) error ??= `Leg ${i + 1} needs a length and depth above zero.`;
    if (i < n - 1 && !(Math.abs(leg.turn) >= 1 && Math.abs(leg.turn) <= 179))
      error ??= `The corner after leg ${i + 1} must turn between 1° and 179°.`;
  });
  if (error || n === 0) return emptyGeometry(error);

  // Walk the wall line.
  const headings: number[] = [];
  let heading = piece.rotation;
  for (const leg of legs) {
    headings.push(heading);
    heading += leg.turn;
  }
  const us = headings.map(direction);
  const ns = us.map(frontNormal);
  const back: Vec[] = [vec(0, 0)];
  legs.forEach((leg, i) => back.push(add(back[i], mul(us[i], leg.length))));

  // Offset it by each leg's depth; where neighbouring front lines meet is the front corner.
  const front: Vec[] = [add(back[0], mul(ns[0], legs[0].depth))];
  for (let i = 0; i < n - 1; i++) {
    const p = add(back[i], mul(ns[i], legs[i].depth));
    const q = add(back[i + 1], mul(ns[i + 1], legs[i + 1].depth));
    front.push(intersectLines(p, us[i], q, us[i + 1]) ?? q);
  }
  front.push(add(back[n], mul(ns[n - 1], legs[n - 1].depth)));

  for (let i = 0; i < n; i++) {
    if (dot(sub(front[i + 1], front[i]), us[i]) < 0.5)
      error ??= `Leg ${i + 1} is too short for the depth of the counter it meets.`;
  }

  // Outline, clockwise on screen: along the wall, down the finish end, back along the front, up the start end.
  type RawEdge = Omit<EdgeGeom, 'length' | 'kind' | 'outward'>;
  const raw: RawEdge[] = [];
  for (let i = 0; i < n; i++)
    raw.push({ id: `back-${i}`, role: 'back', leg: i, a: back[i], b: back[i + 1], startCorner: i === 0 ? 'start-back' : `joint-${i - 1}-back` });
  raw.push({ id: 'end-end', role: 'end', leg: n - 1, a: back[n], b: front[n], startCorner: 'end-back' });
  for (let i = n - 1; i >= 0; i--)
    raw.push({ id: `front-${i}`, role: 'front', leg: i, a: front[i + 1], b: front[i], startCorner: i === n - 1 ? 'end-front' : `joint-${i}-front` });
  raw.push({ id: 'end-start', role: 'end', leg: 0, a: front[0], b: back[0], startCorner: 'start-front' });

  const polygon = raw.map((e) => e.a);
  const signedArea = polygon.reduce((sum, p, k) => sum + cross(p, polygon[(k + 1) % polygon.length]), 0) / 2;
  const orientation = signedArea >= 0 ? 1 : -1;

  const edges: EdgeGeom[] = raw.map((e) => {
    const d = unit(sub(e.b, e.a));
    return { ...e, length: dist(e.a, e.b), kind: edgeKindOf(piece, e.id), outward: mul(vec(d.y, -d.x), orientation) };
  });

  for (let i = 0; i < edges.length && !error; i++)
    for (let j = i + 2; j < edges.length; j++) {
      if (i === 0 && j === edges.length - 1) continue;
      if (segmentsCross(edges[i].a, edges[i].b, edges[j].a, edges[j].b)) {
        error = 'The shape overlaps itself. Check the leg lengths and corner angles.';
        break;
      }
    }

  const m = edges.length;
  const corners: CornerGeom[] = edges.map((edge, k) => {
    const prevEdge = edges[(k - 1 + m) % m];
    const at = edge.a;
    const toPrev = unit(sub(prevEdge.a, at));
    const toNext = unit(sub(edge.b, at));
    const convex = cross(sub(at, prevEdge.a), sub(edge.b, at)) * orientation > 0;
    const between = (Math.acos(Math.max(-1, Math.min(1, dot(toPrev, toNext)))) * 180) / Math.PI;
    const interiorDeg = convex ? between : 360 - between;
    const eligible = convex && prevEdge.kind === 'finished' && edge.kind === 'finished';
    const kind: CornerKind = eligible ? (piece.corners[edge.startCorner] ?? 'square') : 'square';

    let trim = 0;
    let radius = 0;
    if (kind !== 'square') {
      const half = toRad(interiorDeg) / 2;
      const wanted = kind === 'radius' ? CORNER_SIZE / Math.tan(half) : CORNER_SIZE;
      trim = Math.min(wanted, 0.45 * Math.min(prevEdge.length, edge.length));
      radius = trim * Math.tan(half);
    }
    return {
      id: edge.startCorner,
      at,
      convex,
      interiorDeg,
      eligible,
      kind,
      trim,
      radius,
      from: add(at, mul(toPrev, trim)),
      to: add(at, mul(toNext, trim)),
    };
  });

  const sweep = orientation > 0 ? 1 : 0;
  const outline =
    corners
      .map((c, k) => {
        const move = k === 0 ? 'M' : 'L';
        if (c.kind === 'square') return `${move}${pt(c.at)}`;
        const arc = c.kind === 'radius' ? `A${num(c.radius)} ${num(c.radius)} 0 0 ${sweep} ${pt(c.to)}` : `L${pt(c.to)}`;
        return `${move}${pt(c.from)} ${arc}`;
      })
      .join(' ') + ' Z';

  const legFrames: LegFrame[] = legs.map((leg, i) => ({
    origin: back[i],
    u: us[i],
    n: ns[i],
    heading: headings[i],
    length: leg.length,
    depth: leg.depth,
    usableStart: Math.max(0, dot(sub(front[i], back[i]), us[i])),
    usableEnd: Math.min(leg.length, dot(sub(front[i + 1], back[i]), us[i])),
  }));

  // Label in the middle of the longest leg, which is always inside the shape.
  const longest = legFrames.reduce((best, f) => (f.usableEnd - f.usableStart > best.usableEnd - best.usableStart ? f : best));
  const labelAt = add(longest.origin, add(mul(longest.u, (longest.usableStart + longest.usableEnd) / 2), mul(longest.n, longest.depth / 2)));

  return {
    error,
    polygon,
    edges,
    corners,
    legs: legFrames,
    back,
    front,
    area: Math.abs(signedArea),
    bounds: boundsOf(polygon),
    outline,
    labelAt,
  };
}

function emptyGeometry(error: string | null): PieceGeometry {
  return {
    error,
    polygon: [],
    edges: [],
    corners: [],
    legs: [],
    back: [],
    front: [],
    area: 0,
    bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    outline: '',
    labelAt: vec(0, 0),
  };
}

export function boundsOf(points: Vec[]) {
  if (points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return {
    minX: Math.min(...points.map((p) => p.x)),
    minY: Math.min(...points.map((p) => p.y)),
    maxX: Math.max(...points.map((p) => p.x)),
    maxY: Math.max(...points.map((p) => p.y)),
  };
}

const num = (x: number) => (Math.round(x * 100) / 100).toString();
const pt = (p: Vec) => `${num(p.x)} ${num(p.y)}`;

/** The leg a point is over (or nearest to), and how far along that leg's wall it is. For dragging sinks between legs. */
export function nearestLeg(geometry: PieceGeometry, p: Vec): { leg: number; along: number } | null {
  let best: { leg: number; along: number; distance: number } | null = null;
  for (let i = 0; i < geometry.legs.length; i++) {
    const f = geometry.legs[i];
    const local = sub(p, f.origin);
    const along = dot(local, f.u);
    const across = dot(local, f.n);
    const outAlong = along < f.usableStart ? f.usableStart - along : along > f.usableEnd ? along - f.usableEnd : 0;
    const outAcross = across < 0 ? -across : across > f.depth ? across - f.depth : 0;
    const distance = Math.hypot(outAlong, outAcross);
    if (!best || distance < best.distance) best = { leg: i, along, distance };
  }
  return best && { leg: best.leg, along: best.along };
}

// ---------------------------------------------------------------------------
// Pieces in the room

function pointInPolygon(p: Vec, poly: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function pointSegmentDistance(p: Vec, a: Vec, b: Vec): number {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / Math.max(dot(ab, ab), 1e-9)));
  return dist(p, add(a, mul(ab, t)));
}

const edgesOf = (poly: Vec[]) => poly.map((p, i) => [p, poly[(i + 1) % poly.length]] as const);

/** Whether two outlines (in the same coordinates) overlap. Touching edges don't count. */
export function polygonsOverlap(a: Vec[], b: Vec[]): boolean {
  if (a.length < 3 || b.length < 3) return false;
  for (const [p, q] of edgesOf(a)) for (const [r, s] of edgesOf(b)) if (segmentsCross(p, q, r, s)) return true;
  const inset = (poly: Vec[]) => {
    const c = mul(poly.reduce((s, v) => add(s, v), vec(0, 0)), 1 / poly.length);
    return poly.map((v) => add(v, mul(sub(c, v), 0.001)));
  };
  return inset(a).some((p) => pointInPolygon(p, b)) || inset(b).some((p) => pointInPolygon(p, a));
}

/** The shortest gap between two outlines, edge to edge: the aisle between counters. 0 if they overlap. */
export function polygonGap(a: Vec[], b: Vec[]): number {
  if (polygonsOverlap(a, b)) return 0;
  let best = Infinity;
  for (const [p, q] of edgesOf(a))
    for (const [r, s] of edgesOf(b))
      best = Math.min(best, pointSegmentDistance(p, r, s), pointSegmentDistance(q, r, s), pointSegmentDistance(r, p, q), pointSegmentDistance(s, p, q));
  return best;
}

// ---------------------------------------------------------------------------
// Cutouts

export interface CutoutGeom {
  cutout: Cutout;
  type: CutoutType;
  center: Vec;
  /** Rotation in degrees, matching the leg. */
  angle: number;
  holes: Vec[];
  /** Range the centre can be dragged along its leg. */
  minOffset: number;
  maxOffset: number;
  /** From the front edge to the near side of the cutout, and the range it can be dragged across the counter. */
  setback: number;
  minSetback: number;
  maxSetback: number;
  warning: string | null;
}

/** Where a cutout sits across the counter by default: sinks 3″ from the front, cooktops centred. */
export function defaultSetback(type: CutoutType, depth: number): number {
  if (type.frontOpen) return 0;
  if (type.sink) return Math.max(0, Math.min(3, depth - type.depth));
  return Math.max(0, (depth - type.depth) / 2);
}

/** Gap to keep between a cutout and an edge, corner or seam so the stone doesn't crack. */
export const CUTOUT_CLEARANCE = 2;

export function placeCutout(cutout: Cutout, geometry: PieceGeometry): CutoutGeom | null {
  const frame = geometry.legs[cutout.leg];
  if (!frame) return null;
  const type = findCutoutType(cutout.type);
  const half = type.width / 2;

  // How far back from the front edge it sits; an apron-front sink is always flush with the front.
  const setback = type.frontOpen ? 0 : (cutout.setback ?? defaultSetback(type, frame.depth));
  const minSetback = type.frontOpen ? 0 : CUTOUT_CLEARANCE;
  const maxSetback = type.frontOpen ? 0 : frame.depth - type.depth - CUTOUT_CLEARANCE;
  const across = frame.depth - setback - type.depth / 2;
  const center = add(frame.origin, add(mul(frame.u, cutout.offset), mul(frame.n, across)));

  const holes: Vec[] = [];
  if (type.sink) {
    const behind = (across - type.depth / 2) / 2;
    for (let j = 0; j < cutout.faucetHoles; j++) {
      const along = cutout.offset + (j - (cutout.faucetHoles - 1) / 2) * 4;
      holes.push(add(frame.origin, add(mul(frame.u, along), mul(frame.n, behind))));
    }
  }

  let warning: string | null = null;
  const minOffset = frame.usableStart + half + CUTOUT_CLEARANCE;
  const maxOffset = frame.usableEnd - half - CUTOUT_CLEARANCE;
  if (type.depth > frame.depth - (type.frontOpen ? 1 : 4)) warning = `${type.name} is too deep for a ${frame.depth}″ counter.`;
  else if (cutout.offset < minOffset - 0.01 || cutout.offset > maxOffset + 0.01)
    warning = `${type.name} is too close to a corner or end (keep ${CUTOUT_CLEARANCE}″ clear).`;
  else if (!type.frontOpen && cutout.setback !== undefined && (setback < minSetback - 0.01 || setback > maxSetback + 0.01))
    warning = `${type.name} is too close to the front or back edge (keep ${CUTOUT_CLEARANCE}″ clear).`;

  return { cutout, type, center, angle: frame.heading, holes, minOffset, maxOffset, setback, minSetback, maxSetback, warning };
}

/**
 * Apron-front (farmhouse) sinks replace the stone at the front edge, so the outline steps back
 * around them. Returns the points to insert along each front edge, in outline order.
 */
export function apronNotches(geometry: PieceGeometry, cutouts: CutoutGeom[]): Record<string, Vec[]> {
  const perEdge: Record<string, { offset: number; points: Vec[] }[]> = {};
  for (const c of cutouts) {
    const f = geometry.legs[c.cutout.leg];
    if (!c.type.frontOpen || !f) continue;
    const half = c.type.width / 2;
    const reach = Math.max(0, f.depth - c.type.depth);
    const at = (s: number, t: number) => add(f.origin, add(mul(f.u, s), mul(f.n, t)));
    // Front edges run from the leg's end back toward its start, so the far side of the sink comes first.
    const points = [at(c.cutout.offset + half, f.depth), at(c.cutout.offset + half, reach), at(c.cutout.offset - half, reach), at(c.cutout.offset - half, f.depth)];
    (perEdge[`front-${c.cutout.leg}`] ??= []).push({ offset: c.cutout.offset, points });
  }
  return Object.fromEntries(Object.entries(perEdge).map(([edge, list]) => [edge, list.sort((a, b) => b.offset - a.offset).flatMap((n) => n.points)]));
}

// ---------------------------------------------------------------------------
// Seams

export interface SeamGeom {
  a: Vec;
  b: Vec;
}

/**
 * Where the shop would most likely need seams, given the slab size.
 *
 * A piece that fits on one slab needs none. Otherwise an L or U is split at each corner,
 * giving the corner square to whichever leg still fits on a slab, and any leg still longer
 * than the slab is split evenly, nudging seams off sinks and cooktops. The real layout is
 * done on the slabs by the shop; this is an estimate for the quote.
 */
export function estimateSeams(piece: Piece, geometry: PieceGeometry, slab: Slab): { seams: SeamGeom[]; warnings: string[] } {
  const seams: SeamGeom[] = [];
  const warnings: string[] = [];
  if (geometry.error) return { seams, warnings };

  const first = geometry.legs[0];
  const along = geometry.polygon.map((p) => dot(p, first.u));
  const across = geometry.polygon.map((p) => dot(p, first.n));
  const w = Math.max(...along) - Math.min(...along);
  const h = Math.max(...across) - Math.min(...across);
  if ((w <= slab.length && h <= slab.width) || (w <= slab.width && h <= slab.length)) return { seams, warnings };

  const legs = geometry.legs;

  // Each piece of stone runs along its leg from `starts[i]` to `ends[i]` (measured along the wall).
  // At every corner, the shared square goes to the earlier leg if that still fits a slab, else the later one.
  const starts = legs.map((f, i) => (i === 0 ? 0 : f.usableStart));
  const ends = legs.map((f, i) => (i === legs.length - 1 ? f.length : f.usableEnd));
  const cornerToEarlier: boolean[] = [];
  for (let i = 0; i < legs.length - 1; i++) {
    const earlier = ends[i] !== legs[i].length && legs[i].length - starts[i] <= slab.length;
    cornerToEarlier.push(earlier);
    if (earlier) ends[i] = legs[i].length;
    else starts[i + 1] = 0;
  }

  for (let i = 0; i < legs.length; i++) {
    const frame = legs[i];

    if (i > 0) {
      // Corner seam: a square cut from the inside corner straight across whichever leg didn't get the corner.
      // Around an outside corner the inside corner is on the wall, so cut along the mitre instead.
      const inner = geometry.front[i];
      const prev = legs[i - 1];
      const turnsIn = piece.legs[i - 1].turn > 0;
      const across = !turnsIn
        ? geometry.back[i]
        : cornerToEarlier[i - 1]
          ? add(frame.origin, mul(frame.u, frame.usableStart))
          : add(prev.origin, mul(prev.u, prev.usableEnd));
      seams.push({ a: inner, b: across });
    }

    if (frame.depth > slab.width) {
      warnings.push(`${piece.name}: ${frame.depth}″ deep is more than the slab's ${slab.width}″, so it needs a seam along its length or a bigger slab.`);
      const mid = mul(frame.n, frame.depth / 2);
      seams.push({ a: add(frame.origin, mid), b: add(frame.origin, add(mul(frame.u, frame.length), mid)) });
    }

    const start = starts[i];
    const pieceLength = ends[i] - start;
    if (pieceLength <= slab.length) continue;

    const count = Math.ceil(pieceLength / slab.length);
    const spans = piece.cutouts
      .filter((c) => c.leg === i)
      .map((c) => {
        const half = findCutoutType(c.type).width / 2 + CUTOUT_CLEARANCE;
        return [c.offset - half, c.offset + half];
      });
    let last = start;
    for (let j = 1; j < count; j++) {
      let s = start + (pieceLength * j) / count;
      const blocked = spans.find(([lo, hi]) => s > lo && s < hi);
      if (blocked) {
        // Move the seam to whichever side of the cutout is closer, if both parts still fit a slab.
        const options = [blocked[0], blocked[1]]
          .filter((o) => o - last <= slab.length && start + pieceLength - o <= slab.length * (count - j))
          .sort((p, q) => Math.abs(p - s) - Math.abs(q - s));
        if (options.length) s = options[0];
        else warnings.push(`${piece.name}: a seam runs through a cutout on leg ${i + 1}.`);
      }
      last = s;
      const at = add(frame.origin, mul(frame.u, s));
      seams.push({ a: at, b: add(at, mul(frame.n, frame.depth)) });
    }
  }
  return { seams, warnings };
}
