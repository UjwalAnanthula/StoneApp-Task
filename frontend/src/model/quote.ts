import {
  add,
  buildPiece,
  type CutoutGeom,
  estimateSeams,
  type PieceGeometry,
  placeCutout,
  type SeamGeom,
  type Vec,
  vec,
} from './geometry';
import { CUTOUT_TYPES, findEdgeProfile, type Material, PRICES } from './priceList';
import type { Drawing, Piece } from './types';

/** Gap between pieces when laying them out side by side, inches. */
const PIECE_GAP = 36;

export interface PieceTakeoff {
  piece: Piece;
  geometry: PieceGeometry;
  cutouts: CutoutGeom[];
  seams: SeamGeom[];
  /** Where the piece is drawn: add this to its geometry. */
  offset: Vec;
  warnings: string[];
}

/** The measurements a shop takes off a drawing before pricing it. Lengths in inches, areas in sq in. */
export interface Takeoff {
  pieces: PieceTakeoff[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  area: number;
  finishedLength: number;
  splashLength: number;
  radiusCorners: number;
  clipCorners: number;
  cutouts: Record<string, number>;
  faucetHoles: number;
  seams: number;
  warnings: string[];
}

export function takeoff(drawing: Drawing, material: Material): Takeoff {
  const result: Takeoff = {
    pieces: [],
    bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    area: 0,
    finishedLength: 0,
    splashLength: 0,
    radiusCorners: 0,
    clipCorners: 0,
    cutouts: {},
    faucetHoles: 0,
    seams: 0,
    warnings: [],
  };

  // Pieces with a position sit where they were put in the room. Any without one (older drawings)
  // are laid out side by side, to the right of the placed ones.
  const geometries = drawing.pieces.map(buildPiece);
  let cursor = 0;
  drawing.pieces.forEach((p, i) => {
    if (isPlaced(p) && !geometries[i].error) cursor = Math.max(cursor, p.x + geometries[i].bounds.maxX + PIECE_GAP);
  });
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const grow = (minX: number, minY: number, maxX: number, maxY: number) => {
    box.minX = Math.min(box.minX, minX);
    box.minY = Math.min(box.minY, minY);
    box.maxX = Math.max(box.maxX, maxX);
    box.maxY = Math.max(box.maxY, maxY);
  };

  drawing.pieces.forEach((piece, i) => {
    const geometry = geometries[i];
    const b = geometry.bounds;
    let offset: Vec;
    if (isPlaced(piece)) offset = vec(piece.x, piece.y);
    else if (geometry.error) {
      offset = vec(cursor, 0);
      cursor += PIECE_GAP * 2;
    } else {
      offset = vec(cursor - b.minX, -b.minY);
      cursor += b.maxX - b.minX + PIECE_GAP;
    }
    const warnings: string[] = [];
    const placed: PieceTakeoff = { piece, geometry, cutouts: [], seams: [], offset, warnings };
    result.pieces.push(placed);

    if (geometry.error) {
      grow(offset.x, offset.y, offset.x + PIECE_GAP * 2, offset.y + 24);
      warnings.push(`${piece.name}: ${geometry.error}`);
      result.warnings.push(...warnings);
      return;
    }
    grow(b.minX + offset.x, b.minY + offset.y, b.maxX + offset.x, b.maxY + offset.y);

    result.area += geometry.area;
    for (const edge of geometry.edges) {
      if (edge.kind === 'finished') result.finishedLength += edge.length;
      if (edge.kind === 'splash') result.splashLength += edge.length;
    }
    for (const corner of geometry.corners) {
      if (corner.kind === 'radius') result.radiusCorners++;
      if (corner.kind === 'clip') result.clipCorners++;
    }

    for (const cutout of piece.cutouts) {
      const g = placeCutout(cutout, geometry);
      if (!g) continue;
      placed.cutouts.push(g);
      result.cutouts[g.type.id] = (result.cutouts[g.type.id] ?? 0) + 1;
      if (g.type.sink) result.faucetHoles += cutout.faucetHoles;
      if (g.warning) warnings.push(`${piece.name}: ${g.warning}`);

      // An apron-front sink replaces the stone at the front, so that stretch of edge isn't polished.
      const front = geometry.edges.find((e) => e.id === `front-${cutout.leg}`);
      if (g.type.frontOpen && front?.kind === 'finished') result.finishedLength -= Math.min(g.type.width, front.length);
    }

    const seams = estimateSeams(piece, geometry, material.slab);
    placed.seams = seams.seams;
    result.seams += seams.seams.length;
    warnings.push(...seams.warnings);
    result.warnings.push(...warnings);
  });

  result.bounds = box.minX === Infinity ? { minX: 0, minY: 0, maxX: 0, maxY: 0 } : box;
  return result;
}

/** A piece that has been given a place in the room. */
export const isPlaced = (p: Piece): p is Piece & { x: number; y: number } => typeof p.x === 'number' && typeof p.y === 'number';

/** A piece's outline where it sits in the room. */
export const roomOutline = (placed: PieceTakeoff): Vec[] => placed.geometry.polygon.map((p) => add(p, placed.offset));

export interface QuoteLine {
  key: string;
  label: string;
  detail: string;
  amount: number;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  minimumAdjustment: number;
  total: number;
  /** Countertop sq ft charged, after rounding up. */
  sqft: number;
}

const money = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

/** Shops quote whole units and round up, never down. */
const roundUp = (n: number) => Math.ceil(n - 1e-6);

export function priceQuote(t: Takeoff, drawing: Drawing, material: Material): Quote {
  const lines: QuoteLine[] = [];
  const rate = material.pricePerSqft;
  const sqft = roundUp(t.area / 144);

  if (sqft > 0)
    lines.push({
      key: 'material',
      label: `${material.name} countertops`,
      detail: `${sqft} sq ft × ${money(rate)} installed`,
      amount: sqft * rate,
    });

  if (t.splashLength > 0) {
    const lf = t.splashLength / 12;
    const splashSqft = roundUp((t.splashLength * drawing.splashHeight) / 144);
    lines.push({
      key: 'splash',
      label: `Backsplash, ${drawing.splashHeight}″ high`,
      detail: `${lf.toFixed(1)} lin ft = ${splashSqft} sq ft × ${money(rate)}`,
      amount: splashSqft * rate,
    });
  }

  if (t.finishedLength > 0) {
    const profile = findEdgeProfile(drawing.edgeProfile);
    const lf = roundUp(t.finishedLength / 12);
    lines.push({
      key: 'edge',
      label: `${profile.name} edge`,
      detail: profile.pricePerLf > 0 ? `${lf} lin ft × ${money(profile.pricePerLf)}` : `${lf} lin ft, included`,
      amount: lf * profile.pricePerLf,
    });
  }

  for (const type of CUTOUT_TYPES) {
    const count = t.cutouts[type.id] ?? 0;
    if (count > 0)
      lines.push({ key: `cutout-${type.id}`, label: `${type.name} cutout`, detail: `${count} × ${money(type.price)}`, amount: count * type.price });
  }

  if (t.faucetHoles > 0)
    lines.push({ key: 'holes', label: 'Faucet holes', detail: `${t.faucetHoles} × ${money(PRICES.faucetHole)}`, amount: t.faucetHoles * PRICES.faucetHole });

  if (t.radiusCorners > 0)
    lines.push({ key: 'radius', label: 'Radius corners', detail: `${t.radiusCorners} × ${money(PRICES.radiusCorner)}`, amount: t.radiusCorners * PRICES.radiusCorner });

  if (t.clipCorners > 0)
    lines.push({ key: 'clip', label: 'Clipped corners', detail: `${t.clipCorners} × ${money(PRICES.clipCorner)}`, amount: t.clipCorners * PRICES.clipCorner });

  if (t.seams > 0)
    lines.push({ key: 'seams', label: 'Seams (estimated)', detail: `${t.seams} × ${money(PRICES.seam)}`, amount: t.seams * PRICES.seam });

  if (drawing.tearOut && sqft > 0)
    lines.push({ key: 'tearout', label: 'Tear-out and disposal', detail: `${sqft} sq ft × ${money(PRICES.tearOutPerSqft)}`, amount: sqft * PRICES.tearOutPerSqft });

  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);
  const minimumAdjustment = subtotal > 0 && subtotal < PRICES.minimumJob ? PRICES.minimumJob - subtotal : 0;
  return { lines, subtotal, minimumAdjustment, total: subtotal + minimumAdjustment, sqft };
}
