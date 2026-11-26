import { add, buildPiece, polygonGap, polygonsOverlap, type Vec, vec } from './geometry';
import { isPlaced, roomOutline, type Takeoff } from './quote';
import type { Drawing, Piece } from './types';

/**
 * Where counters sit in the room. A piece's x and y place the start of its first leg; pieces
 * without them (older drawings) are laid out side by side until one is moved.
 */

/** A typical kitchen aisle, and the gap left between a new counter and the others. */
export const AISLE = 42;
const SIDE_GAP = 36;

/** Fixes every piece where it's drawn now, so moving or adding one doesn't shift the rest. */
export function pinAll(drawing: Drawing, t: Takeoff): Drawing {
  if (drawing.pieces.every(isPlaced)) return drawing;
  return {
    ...drawing,
    pieces: drawing.pieces.map((p) => {
      if (isPlaced(p)) return p;
      const placed = t.pieces.find((x) => x.piece.id === p.id);
      return placed ? { ...p, x: placed.offset.x, y: placed.offset.y } : p;
    }),
  };
}

const outlineAt = (piece: Piece, at: Vec) => buildPiece(piece).polygon.map((p) => add(p, at));

/** Where a new piece goes: an island 42″ in front of the longest front edge if it fits there, anything else to the right. */
export function placeNew(piece: Piece, t: Takeoff, kind: string): Piece {
  const g = buildPiece(piece);
  if (g.error || t.pieces.length === 0) return { ...piece, x: -g.bounds.minX, y: -g.bounds.minY };
  const width = g.bounds.maxX - g.bounds.minX;
  const others = t.pieces.filter((p) => !p.geometry.error).map(roomOutline);
  const fits = (at: Vec) => {
    const outline = outlineAt(piece, at);
    return others.every((o) => !polygonsOverlap(outline, o) && polygonGap(outline, o) >= 24);
  };

  if (kind === 'island') {
    // In front of the longest front edge that faces down the plan (toward the room).
    let best: { mid: Vec; y: number; length: number } | null = null;
    for (const placed of t.pieces) {
      for (const e of placed.geometry.edges) {
        if (e.role !== 'front' || e.outward.y < 0.99) continue;
        if (!best || e.length > best.length)
          best = { mid: add(vec((e.a.x + e.b.x) / 2, 0), placed.offset), y: e.a.y + placed.offset.y, length: e.length };
      }
    }
    if (best) {
      const at = vec(best.mid.x - width / 2 - g.bounds.minX, best.y + AISLE - g.bounds.minY);
      if (fits(at)) return { ...piece, ...at };
    }
    const b = t.bounds;
    return { ...piece, x: (b.minX + b.maxX) / 2 - width / 2 - g.bounds.minX, y: b.maxY + AISLE - g.bounds.minY };
  }

  return { ...piece, x: t.bounds.maxX + SIDE_GAP - g.bounds.minX, y: t.bounds.minY - g.bounds.minY };
}

/** Turns a piece 90° about its own centre, so it stays where it is in the room. */
export function rotateInPlace(piece: Piece & { x: number; y: number }): Piece {
  const next = { ...piece, rotation: (piece.rotation + 90) % 360 };
  const before = buildPiece(piece);
  const after = buildPiece(next);
  if (before.error || after.error) return next;
  const centre = (b: typeof before.bounds) => vec((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
  const c0 = centre(before.bounds);
  const c1 = centre(after.bounds);
  return { ...next, x: piece.x + c0.x - c1.x, y: piece.y + c0.y - c1.y };
}

/** The nearest other counter and the gap to it, edge to edge. */
export function nearestCounter(t: Takeoff, pieceId: string): { name: string; gap: number } | null {
  const me = t.pieces.find((p) => p.piece.id === pieceId);
  if (!me || me.geometry.error) return null;
  const mine = roomOutline(me);
  let best: { name: string; gap: number } | null = null;
  for (const other of t.pieces) {
    if (other === me || other.geometry.error) continue;
    const gap = polygonGap(mine, roomOutline(other));
    if (!best || gap < best.gap) best = { name: other.piece.name || 'Counter', gap };
  }
  return best;
}
