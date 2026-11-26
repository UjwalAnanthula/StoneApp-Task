import { type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { nearestCounter } from '../model/placement';
import { SHAPE_PRESETS, type ShapePreset } from '../model/presets';
import { AddCounterMenu } from './canvas/AddCounterMenu';
import { ShapeThumb } from './ShapeThumb';
import { formatInches, formatSqft } from '../model/format';
import {
  add,
  type CutoutGeom,
  CUTOUT_CLEARANCE,
  dot,
  edgeName,
  type LegFrame,
  mul,
  nearestLeg,
  sub,
  unit,
  type Vec,
  vec,
} from '../model/geometry';
import type { Material } from '../model/priceList';
import type { PieceTakeoff, Takeoff } from '../model/quote';
import { stoneSwatch, tileInches } from '../visual/stone';
import { CutoutSymbol } from './canvas/CutoutSymbol';
import { Dimension } from './canvas/Dimension';
import { ResizeHandle } from './canvas/ResizeHandle';
import { type Box, scaleBarLength, ZOOM_RANGE, zoomBox } from './canvas/viewport';
import { Icon } from './ui/Icon';

export type Selection =
  | { type: 'edge'; pieceId: string; id: string }
  | { type: 'corner'; pieceId: string; id: string }
  | { type: 'cutout'; pieceId: string; id: string }
  | { type: 'piece'; pieceId: string };

export type LegChange = { length?: number; depth?: number };

interface Props {
  takeoff: Takeoff;
  material: Material;
  selection?: Selection | null;
  onSelect?: (selection: Selection | null) => void;
  /** Moves a cutout along its counter (leg, offset) and across it (setback from the front edge). */
  onMoveCutout?: (pieceId: string, cutoutId: string, leg: number, offset: number, setback?: number) => void;
  onResizeLeg?: (pieceId: string, leg: number, change: LegChange) => void;
  /**
   * Moves a counter in the room. `pin` is where every counter is drawn right now, so pieces
   * that haven't been placed yet can be fixed there and don't shift.
   */
  onMovePiece?: (pieceId: string, at: Vec, pin: Record<string, Vec>) => void;
  /** A picture of the drawing only: no selecting, dragging or handles. */
  readOnly?: boolean;
  maxHeight?: number;
  /** A leg or edge to show highlighted, such as the row being hovered in the inspector. */
  highlight?: { pieceId: string; leg?: number; edgeId?: string } | null;
  /** Quick actions shown floating next to the selection. */
  contextBar?: ReactNode;
  onAddPiece?: (preset: ShapePreset) => void;
}

type Drag =
  | {
      kind: 'cutout';
      pieceId: string;
      cutoutId: string;
      startLeg: number;
      grab: number;
      grabAcross: number;
      halfWidth: number;
      depth: number;
      fixedFront: boolean;
      startX: number;
      startY: number;
      moved: boolean;
    }
  | { kind: 'length' | 'depth'; pieceId: string; leg: number; frame: LegFrame; grab: number; startX: number; startY: number; moved: boolean }
  | { kind: 'pan'; startX: number; startY: number; center: Vec; moved: boolean }
  | { kind: 'piece'; pieceId: string; startX: number; startY: number; start: Vec; origin: Vec; pin: Record<string, Vec>; moved: boolean };

/**
 * While a leg is resized or a counter moved, the view stays put so the drawing doesn't move under
 * the pointer. When resizing, the other pieces' positions are held too.
 */
interface Frozen {
  box: Box;
  scale: number;
  offsets: Record<string, Vec>;
}

const KIND_LABEL = { finished: 'finished', wall: 'against wall', splash: 'wall with backsplash' } as const;
const MARGIN_PX = 56;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const LENGTH_RANGE = [6, 600] as const;
const DEPTH_RANGE = [6, 120] as const;

/** Shortest a leg can get before the corners at its ends meet: keeps at least 1″ of front edge. */
const shortestLength = (f: LegFrame) => Math.max(LENGTH_RANGE[0], f.length - (f.usableEnd - f.usableStart) + 1);

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const pts = (points: Vec[]) => points.map((p) => `${p.x},${p.y}`).join(' ');

/** The middle of the longest stretch of counter not covered by a sink or cooktop, for the piece's name. */
function labelPoint(placed: PieceTakeoff): Vec {
  let best = { length: -1, at: placed.geometry.labelAt };
  placed.geometry.legs.forEach((frame, i) => {
    const blocked = placed.cutouts
      .filter((c) => c.cutout.leg === i)
      .map((c) => [c.cutout.offset - c.type.width / 2 - 1, c.cutout.offset + c.type.width / 2 + 1])
      .sort((a, b) => a[0] - b[0]);
    let start = frame.usableStart;
    for (const [lo, hi] of [...blocked, [frame.usableEnd, Infinity]]) {
      const end = Math.min(lo, frame.usableEnd);
      if (end - start > best.length)
        best = { length: end - start, at: add(frame.origin, add(mul(frame.u, (start + end) / 2), mul(frame.n, frame.depth / 2))) };
      start = Math.max(start, hi);
    }
  });
  return best.at;
}

export function DrawingCanvas({
  takeoff,
  material,
  selection = null,
  onSelect,
  onMoveCutout,
  onResizeLeg,
  onMovePiece,
  readOnly = false,
  maxHeight = 560,
  highlight = null,
  contextBar,
  onAddPiece,
}: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [frozen, setFrozen] = useState<Frozen | null>(null);
  const [resizing, setResizing] = useState<{ pieceId: string; leg: number; kind: 'length' | 'depth' } | null>(null);
  const [panning, setPanning] = useState(false);
  const [moving, setMoving] = useState<string | null>(null);
  const [zoomView, setZoomView] = useState<{ zoom: number; center: Vec } | null>(null);
  const select = (s: Selection | null) => onSelect?.(s);

  // Fit the whole drawing; zooming and panning are relative to that.
  const b = takeoff.bounds;
  const w = Math.max(b.maxX - b.minX, 24);
  const h = Math.max(b.maxY - b.minY, 24);
  const fitScale = Math.max(0.5, Math.min((width - 2 * MARGIN_PX) / w, (maxHeight - 2 * MARGIN_PX) / h));
  const fitMargin = MARGIN_PX / fitScale;
  const fit: Box = { x: b.minX - fitMargin, y: b.minY - fitMargin, w: w + 2 * fitMargin, h: h + 2 * fitMargin };
  const svgHeight = fit.h * fitScale;

  const zoom = zoomView?.zoom ?? 1;
  const liveBox: Box = zoomView ? { w: fit.w / zoom, h: fit.h / zoom, x: zoomView.center.x - fit.w / zoom / 2, y: zoomView.center.y - fit.h / zoom / 2 } : fit;
  const box = frozen?.box ?? liveBox;
  const scale = frozen?.scale ?? fitScale * zoom;
  const k = 1 / scale; // inches per screen pixel
  const band = 6 * k;
  const offsetOf = (placed: PieceTakeoff) => frozen?.offsets[placed.piece.id] ?? placed.offset;
  const tile = tileInches(material);

  const setZoom = (next: number, about?: Vec) => {
    const z = clamp(next, ...ZOOM_RANGE);
    const target = zoomBox(liveBox, z / zoom, about ?? { x: liveBox.x + liveBox.w / 2, y: liveBox.y + liveBox.h / 2 });
    setZoomView(Math.abs(z - 1) < 0.01 && !about ? null : { zoom: z, center: { x: target.x + target.w / 2, y: target.y + target.h / 2 } });
  };

  const toDrawing = (clientX: number, clientY: number): Vec => {
    const ctm = svgRef.current!.getScreenCTM()!;
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return vec(p.x, p.y);
  };
  const localPoint = (event: ReactPointerEvent, placed: PieceTakeoff) => sub(toDrawing(event.clientX, event.clientY), offsetOf(placed));

  // Ctrl/⌘ + wheel (and trackpad pinch) zooms about the pointer; a plain wheel still scrolls the page.
  const wheelRef = useRef<(e: WheelEvent) => void>(() => {});
  wheelRef.current = (e: WheelEvent) => {
    if (!(e.ctrlKey || e.metaKey) || frozen) return;
    e.preventDefault();
    setZoom(zoom * Math.exp(-e.deltaY * 0.0025), toDrawing(e.clientX, e.clientY));
  };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const handler = (e: WheelEvent) => wheelRef.current(e);
    svg.addEventListener('wheel', handler, { passive: false });
    return () => svg.removeEventListener('wheel', handler);
  }, [takeoff.pieces.length === 0]);

  const capture = (event: ReactPointerEvent) => {
    try {
      (event.currentTarget as Element).setPointerCapture(event.pointerId);
    } catch {
      // Not a live pointer (synthetic event); dragging still works while the pointer stays over the drawing.
    }
  };

  const startCutoutDrag = (event: ReactPointerEvent, placed: PieceTakeoff, g: CutoutGeom) => {
    event.stopPropagation();
    select({ type: 'cutout', pieceId: placed.piece.id, id: g.cutout.id });
    const frame = placed.geometry.legs[g.cutout.leg];
    const rel = sub(localPoint(event, placed), frame.origin);
    const grab = dot(rel, frame.u) - g.cutout.offset;
    const grabAcross = dot(rel, frame.n) - (frame.depth - g.setback - g.type.depth / 2);
    drag.current = {
      kind: 'cutout',
      pieceId: placed.piece.id,
      cutoutId: g.cutout.id,
      startLeg: g.cutout.leg,
      grab,
      grabAcross,
      halfWidth: g.type.width / 2,
      depth: g.type.depth,
      fixedFront: !!g.type.frontOpen,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    capture(event);
  };

  const startResize = (event: ReactPointerEvent, placed: PieceTakeoff, leg: number, kind: 'length' | 'depth') => {
    event.stopPropagation();
    select({ type: 'piece', pieceId: placed.piece.id });
    const frame = placed.geometry.legs[leg];
    const rel = sub(localPoint(event, placed), frame.origin);
    const grab = kind === 'length' ? dot(rel, frame.u) - frame.length : dot(rel, frame.n) - frame.depth;
    drag.current = { kind, pieceId: placed.piece.id, leg, frame, grab, startX: event.clientX, startY: event.clientY, moved: false };
    setFrozen({ box, scale, offsets: Object.fromEntries(takeoff.pieces.map((p) => [p.piece.id, offsetOf(p)])) });
    setResizing({ pieceId: placed.piece.id, leg, kind });
    capture(event);
  };

  const startPan = (event: ReactPointerEvent) => {
    drag.current = { kind: 'pan', startX: event.clientX, startY: event.clientY, center: { x: liveBox.x + liveBox.w / 2, y: liveBox.y + liveBox.h / 2 }, moved: false };
    capture(event);
  };

  /** Press on a counter: selects it, and dragging moves it around the room. */
  const startPieceDrag = (event: ReactPointerEvent, placed: PieceTakeoff) => {
    event.stopPropagation();
    select({ type: 'piece', pieceId: placed.piece.id });
    if (!onMovePiece) return;
    drag.current = {
      kind: 'piece',
      pieceId: placed.piece.id,
      startX: event.clientX,
      startY: event.clientY,
      start: toDrawing(event.clientX, event.clientY),
      origin: placed.offset,
      pin: Object.fromEntries(takeoff.pieces.map((p) => [p.piece.id, p.offset])),
      moved: false,
    };
    capture(event);
  };

  const moveDrag = (event: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;

    if (d.kind === 'piece') {
      if (!d.moved && Math.hypot(event.clientX - d.startX, event.clientY - d.startY) < 4) return;
      if (!d.moved) {
        d.moved = true;
        setFrozen({ box, scale, offsets: {} });
        setMoving(d.pieceId);
      }
      const p = toDrawing(event.clientX, event.clientY);
      const at = { x: Math.round((d.origin.x + p.x - d.start.x) * 2) / 2, y: Math.round((d.origin.y + p.y - d.start.y) * 2) / 2 };
      const current = takeoff.pieces.find((x) => x.piece.id === d.pieceId)?.offset;
      if (!current || current.x !== at.x || current.y !== at.y) onMovePiece?.(d.pieceId, at, d.pin);
      return;
    }

    if (d.kind === 'pan') {
      const dx = event.clientX - d.startX;
      const dy = event.clientY - d.startY;
      if (!d.moved && Math.hypot(dx, dy) < 4) return;
      if (!d.moved) setPanning(true);
      d.moved = true;
      setZoomView({ zoom, center: { x: d.center.x - dx * k, y: d.center.y - dy * k } });
      return;
    }

    // A click isn't a drag: nothing changes until the pointer has really moved.
    if (!d.moved && Math.hypot(event.clientX - d.startX, event.clientY - d.startY) < 4) return;
    d.moved = true;

    const placed = takeoff.pieces.find((p) => p.piece.id === d.pieceId);
    if (!placed) return;
    const p = localPoint(event, placed);

    if (d.kind === 'cutout') {
      // Follow the pointer anywhere on the counter: along whichever leg it's over, and toward or away from the wall.
      if (placed.geometry.error) return;
      const hit = nearestLeg(placed.geometry, p);
      if (!hit) return;
      const f = placed.geometry.legs[hit.leg];
      const sameLeg = hit.leg === d.startLeg;
      const min = f.usableStart + d.halfWidth + CUTOUT_CLEARANCE;
      const max = f.usableEnd - d.halfWidth - CUTOUT_CLEARANCE;
      let next = Math.round((hit.along - (sameLeg ? d.grab : 0)) * 4) / 4;
      if (min <= max) next = clamp(next, min, max);

      let setback: number | undefined;
      if (!d.fixedFront) {
        const across = dot(sub(p, f.origin), f.n) - (sameLeg ? d.grabAcross : 0);
        const minSetback = CUTOUT_CLEARANCE;
        const maxSetback = f.depth - d.depth - CUTOUT_CLEARANCE;
        setback = Math.round((f.depth - across - d.depth / 2) * 4) / 4;
        if (minSetback <= maxSetback) setback = clamp(setback, minSetback, maxSetback);
      }

      const current = placed.cutouts.find((c) => c.cutout.id === d.cutoutId);
      if (current && (current.cutout.leg !== hit.leg || current.cutout.offset !== next || (setback !== undefined && current.setback !== setback)))
        onMoveCutout?.(d.pieceId, d.cutoutId, hit.leg, next, setback);
      return;
    }

    // Resizing: measure from the leg's start, which doesn't move while its own length or depth changes. Snap to ½″.
    const rel = sub(p, d.frame.origin);
    const leg = placed.piece.legs[d.leg];
    if (d.kind === 'length') {
      const length = clamp(Math.round((dot(rel, d.frame.u) - d.grab) * 2) / 2, shortestLength(d.frame), LENGTH_RANGE[1]);
      if (length !== leg.length) onResizeLeg?.(d.pieceId, d.leg, { length });
    } else {
      const depth = clamp(Math.round((dot(rel, d.frame.n) - d.grab) * 2) / 2, ...DEPTH_RANGE);
      if (depth !== leg.depth) onResizeLeg?.(d.pieceId, d.leg, { depth });
    }
  };

  const endDrag = () => {
    const d = drag.current;
    if (d?.kind === 'pan' && !d.moved) select(null); // a click on empty space clears the selection
    drag.current = null;
    setFrozen(null);
    setResizing(null);
    setPanning(false);
    setMoving(null);
  };

  const isSelected = (type: Selection['type'], pieceId: string, id?: string) =>
    selection?.type === type && selection.pieceId === pieceId && (!id || ('id' in selection && selection.id === id));

  // Where the context bar goes: just outside the selection and its dimension line, on the side facing
  // away from the counter, so it never covers the measurements or the thing being edited.
  type Side = 'up' | 'down' | 'left' | 'right';
  const sideOf = (v: Vec): Side => (Math.abs(v.x) > Math.abs(v.y) ? (v.x > 0 ? 'right' : 'left') : v.y > 0 ? 'down' : 'up');
  const opposite: Record<Side, Side> = { up: 'down', down: 'up', left: 'right', right: 'left' };
  // A preferred spot, and a fallback on the far side for when the preferred one runs off the drawing.
  type Spot = { at: Vec; side: Side };
  const anchor = ((): { main: Spot; alt: Spot } | null => {
    if (!selection || readOnly) return null;
    const placed = takeoff.pieces.find((p) => p.piece.id === selection.pieceId);
    if (!placed || placed.geometry.error) return null;
    const o = offsetOf(placed);
    const g = placed.geometry;
    const clear = band + 34 * k; // past the dimension line and its text
    const spot = (at: Vec, side: Side): Spot => ({ at: add(at, o), side });
    if (selection.type === 'edge') {
      const e = g.edges.find((x) => x.id === selection.id);
      if (!e) return null;
      const mid = mul(add(e.a, e.b), 0.5);
      const side = sideOf(e.outward);
      return { main: spot(add(mid, mul(e.outward, clear)), side), alt: spot(add(mid, mul(e.outward, -10 * k)), opposite[side]) };
    }
    if (selection.type === 'corner') {
      const i = g.corners.findIndex((c) => c.id === selection.id);
      if (i < 0) return null;
      const out = unit(add(g.edges[(i - 1 + g.edges.length) % g.edges.length].outward, g.edges[i].outward));
      const side = sideOf(out);
      return { main: spot(add(g.corners[i].at, mul(out, clear)), side), alt: spot(add(g.corners[i].at, mul(out, -14 * k)), opposite[side]) };
    }
    if (selection.type === 'cutout') {
      const c = placed.cutouts.find((x) => x.cutout.id === selection.id);
      if (!c) return null;
      const reach = Math.max(c.type.width, c.type.depth) / 2 + 10 * k;
      return { main: spot(vec(c.center.x, c.center.y - reach), 'up'), alt: spot(vec(c.center.x, c.center.y + reach), 'down') };
    }
    // A counter: above its outline if there's room, otherwise just above its name label, inside the stone.
    const midX = (g.bounds.minX + g.bounds.maxX) / 2;
    const label = labelPoint(placed);
    return { main: spot(vec(midX, g.bounds.minY - clear), 'up'), alt: spot(vec(label.x, label.y - 16 * k), 'up') };
  })();
  const [barAt, setBarAt] = useState<{ x: number; y: number; side: Side } | null>(null);
  const anchorKey =
    anchor && !resizing && !panning && !moving
      ? `${anchor.main.at.x.toFixed(2)},${anchor.main.at.y.toFixed(2)},${anchor.main.side},${box.x.toFixed(2)},${box.y.toFixed(2)},${box.w.toFixed(2)},${width}`
      : '';
  useLayoutEffect(() => {
    const svg = svgRef.current;
    const stage = wrapRef.current;
    if (!anchorKey || !anchor || !svg || !stage) return setBarAt(null);
    const ctm = svg.getScreenCTM()!;
    const r = stage.getBoundingClientRect();
    const place = ({ at, side }: Spot) => {
      const p = new DOMPoint(at.x, at.y).matrixTransform(ctm);
      return { x: p.x - r.left, y: p.y - r.top, side };
    };
    // Room for the bar (about 36px tall, up to 300px wide) on its side?
    const fits = ({ x, y, side }: { x: number; y: number; side: Side }) =>
      side === 'up' ? y > 44 : side === 'down' ? y < r.height - 44 : side === 'left' ? x > 300 : x < r.width - 300;
    let chosen = place(anchor.main);
    if (!fits(chosen)) {
      const alt = place(anchor.alt);
      chosen = fits(alt) ? alt : { ...chosen, side: opposite[chosen.side] };
    }
    const vertical = chosen.side === 'up' || chosen.side === 'down';
    setBarAt({
      x: vertical ? Math.min(Math.max(chosen.x, 150), r.width - 150) : chosen.x,
      y: vertical ? Math.min(Math.max(chosen.y, 4), r.height - 4) : Math.min(Math.max(chosen.y, 24), r.height - 24),
      side: chosen.side,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorKey]);

  // Same wrapper element either way, so the size observer keeps working when the first counter is added.
  if (takeoff.pieces.length === 0)
    return (
      <div ref={wrapRef} className="canvas-stage">
        <div className="canvas-empty">
          <div>
            <strong>Start with a counter</strong>
            <p>Pick a shape. You can change every size, and add more counters, afterwards.</p>
          </div>
          {onAddPiece && (
            <div className="empty-presets">
              {SHAPE_PRESETS.map((preset) => (
                <button key={preset.id} type="button" className="preset-btn" title={preset.description} onClick={() => onAddPiece(preset)}>
                  <ShapeThumb piece={preset.make()} size={40} />
                  {preset.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );

  const bar = scaleBarLength(110 * k);
  const movingGap = moving ? nearestCounter(takeoff, moving) : null;

  return (
    <div ref={wrapRef} className="canvas-stage">
      <svg
        ref={svgRef}
        className={`canvas-svg${panning ? ' panning' : ''}${resizing ? ' resizing' : ''}`}
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        width="100%"
        height={svgHeight}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={readOnly ? undefined : startPan}
        onPointerMove={readOnly ? undefined : moveDrag}
        onPointerUp={(e) => {
          moveDrag(e); // the release point counts: the last move event can land short of it
          endDrag();
        }}
        onPointerCancel={endDrag}
        style={{ fontSize: 12 * k }}
        role="img"
        aria-label="Countertop drawing"
      >
        <defs>
          <pattern id="grid-minor" width={12} height={12} patternUnits="userSpaceOnUse">
            <path d="M 12 0 L 0 0 0 12" fill="none" stroke="#efece7" strokeWidth={k} />
          </pattern>
          <pattern id="grid-major" width={48} height={48} patternUnits="userSpaceOnUse">
            <rect width={48} height={48} fill="url(#grid-minor)" />
            <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#e3dfd8" strokeWidth={k} />
          </pattern>
          <pattern id="hatch" width={4 * k} height={4 * k} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={4 * k} stroke="#b8b3aa" strokeWidth={1.1 * k} />
          </pattern>
          <pattern id={`stone-${material.id}`} width={tile} height={tile} patternUnits="userSpaceOnUse">
            <image href={stoneSwatch(material)} width={tile} height={tile} preserveAspectRatio="none" />
          </pattern>
        </defs>
        <rect x={box.x - box.w} y={box.y - box.h} width={box.w * 3} height={box.h * 3} fill="url(#grid-major)" />

        {takeoff.pieces.map((placed) => {
          const { piece, geometry: g } = placed;
          const offset = offsetOf(placed);
          const active = !readOnly && (selection?.pieceId === piece.id || resizing?.pieceId === piece.id);
          const isResizing = (leg: number, kind: 'length' | 'depth') => resizing?.pieceId === piece.id && resizing.leg === leg && resizing.kind === kind;

          if (g.error)
            return (
              <g key={piece.id} transform={`translate(${offset.x} ${offset.y})`}>
                <text x={0} y={12} className="pc-error">
                  {piece.name}: {g.error}
                </text>
              </g>
            );
          const label = labelPoint(placed);

          return (
            <g key={piece.id} transform={`translate(${offset.x} ${offset.y})`}>
              {/* Walls and backsplash, drawn on the outside of the edge */}
              {g.edges
                .filter((e) => e.kind !== 'finished')
                .map((e) => (
                  <polygon
                    key={`band-${e.id}`}
                    points={pts([e.a, e.b, add(e.b, mul(e.outward, band)), add(e.a, mul(e.outward, band))])}
                    fill={e.kind === 'splash' ? 'var(--splash)' : 'url(#hatch)'}
                    stroke="none"
                  />
                ))}

              <path
                d={g.outline}
                fill={`url(#stone-${material.id})`}
                className="pc-fill"
                onPointerDown={readOnly ? undefined : (e) => startPieceDrag(e, placed)}
              />
              {/* Soften the texture so lines and labels stay crisp */}
              <path d={g.outline} fill={material.color} opacity={0.62} pointerEvents="none" />
              {isSelected('piece', piece.id) && <path d={g.outline} fill="var(--accent)" opacity={0.05} pointerEvents="none" />}
              {highlight?.pieceId === piece.id && highlight.leg !== undefined && g.legs[highlight.leg] && (
                <polygon
                  className="leg-highlight"
                  points={pts([g.back[highlight.leg], g.back[highlight.leg + 1], g.front[highlight.leg + 1], g.front[highlight.leg]])}
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
              )}

              {placed.seams.map((s, i) => (
                <line key={`seam-${i}`} x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y} className="seam" vectorEffect="non-scaling-stroke" />
              ))}

              {placed.cutouts.map((c) => (
                <CutoutSymbol
                  key={c.cutout.id}
                  g={c}
                  k={k}
                  selected={isSelected('cutout', piece.id, c.cutout.id)}
                  onPointerDown={readOnly ? undefined : (e) => startCutoutDrag(e, placed, c)}
                  onFocus={readOnly ? undefined : () => select({ type: 'cutout', pieceId: piece.id, id: c.cutout.id })}
                />
              ))}
              {!readOnly &&
                placed.cutouts
                  .filter((c) => c.warning)
                  .map((c) => (
                    <g key={`warn-${c.cutout.id}`} className="issue-badge" transform={`translate(${c.center.x} ${c.center.y - c.type.depth / 2 - 9 * k})`} pointerEvents="none">
                      <circle r={7 * k} />
                      <text y={0.5 * k} style={{ fontSize: 10 * k }}>
                        !
                      </text>
                    </g>
                  ))}

              {/* Edge outlines, trimmed where a corner is rounded or clipped */}
              {g.edges.map((e, i) => {
                const start = g.corners[i];
                const end = g.corners[(i + 1) % g.corners.length];
                return (
                  <line
                    key={`edge-${e.id}`}
                    x1={start.to.x}
                    y1={start.to.y}
                    x2={end.from.x}
                    y2={end.from.y}
                    className={`edge edge-${e.kind}`}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
              {g.corners
                .filter((c) => c.kind !== 'square')
                .map((c) => (
                  <path
                    key={`cornerline-${c.id}`}
                    d={c.kind === 'radius' ? `M${c.from.x} ${c.from.y} A${c.radius} ${c.radius} 0 0 1 ${c.to.x} ${c.to.y}` : `M${c.from.x} ${c.from.y} L${c.to.x} ${c.to.y}`}
                    className="edge edge-finished"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}

              {highlight?.pieceId === piece.id &&
                highlight.edgeId &&
                g.edges
                  .filter((e) => e.id === highlight.edgeId)
                  .map((e) => <line key="hl-edge" x1={e.a.x} y1={e.a.y} x2={e.b.x} y2={e.b.y} className="edge-highlight" vectorEffect="non-scaling-stroke" pointerEvents="none" />)}

              {g.edges.map((e) => (
                <Dimension key={`dim-${e.id}`} edge={e} gap={band + 18 * k} k={k} />
              ))}

              {!readOnly &&
                g.edges.map((e) => (
                  <line
                    key={`hit-${e.id}`}
                    x1={e.a.x}
                    y1={e.a.y}
                    x2={e.b.x}
                    y2={e.b.y}
                    className={`edge-hit${isSelected('edge', piece.id, e.id) ? ' selected' : ''}`}
                    vectorEffect="non-scaling-stroke"
                    tabIndex={0}
                    role="button"
                    aria-label={`${piece.name}: ${edgeName(e, piece.legs.length)}, ${formatInches(e.length)}, ${KIND_LABEL[e.kind]}`}
                    onFocus={() => select({ type: 'edge', pieceId: piece.id, id: e.id })}
                    onPointerDown={(ev) => {
                      ev.stopPropagation();
                      select({ type: 'edge', pieceId: piece.id, id: e.id });
                    }}
                  >
                    <title>
                      {edgeName(e, piece.legs.length)}, {formatInches(e.length)}: {KIND_LABEL[e.kind]}. Click to change.
                    </title>
                  </line>
                ))}

              {!readOnly &&
                g.corners
                  .filter((c) => c.eligible)
                  .map((c) => {
                    const selected = isSelected('corner', piece.id, c.id);
                    return (
                      <circle
                        key={`corner-${c.id}`}
                        cx={c.at.x}
                        cy={c.at.y}
                        r={(selected ? 6 : 4.5) * k}
                        className={`corner-dot${c.kind !== 'square' ? ' treated' : ''}${selected ? ' selected' : ''}`}
                        vectorEffect="non-scaling-stroke"
                        tabIndex={0}
                        role="button"
                        aria-label={`${piece.name}: corner, ${c.kind}`}
                        onFocus={() => select({ type: 'corner', pieceId: piece.id, id: c.id })}
                        onPointerDown={(ev) => {
                          ev.stopPropagation();
                          select({ type: 'corner', pieceId: piece.id, id: c.id });
                        }}
                      >
                        <title>Corner: {c.kind}. Click to round or clip.</title>
                      </circle>
                    );
                  })}

              <text x={label.x} y={label.y - 7 * k} className="pc-name" style={{ fontSize: 12.5 * k }}>
                {piece.name}
              </text>
              <text x={label.x} y={label.y + 9 * k} className="pc-area" style={{ fontSize: 11.5 * k }}>
                {formatSqft(g.area)}
              </text>

              {/* Arrow handles on the selected piece: a leg's length near its far end, its depth on its front edge */}
              {active &&
                g.legs.map((f, i) => {
                  const legName = piece.legs.length > 1 ? `leg ${i + 1}` : piece.name;
                  const lengthAt = add(f.origin, mul(f.u, f.length - Math.min(16 * k, f.length / 4)));
                  const depthAt = add(f.origin, add(mul(f.u, (f.usableStart + f.usableEnd) / 2), mul(f.n, f.depth)));
                  return (
                    <g key={`handles-${i}`}>
                      <ResizeHandle
                        at={lengthAt}
                        angle={f.heading}
                        k={k}
                        active={isResizing(i, 'length')}
                        label={`Length of ${legName}: ${formatInches(f.length)}. Drag, or use the arrow keys (Shift for 6″).`}
                        value={isResizing(i, 'length') ? formatInches(f.length) : null}
                        onPointerDown={(e) => startResize(e, placed, i, 'length')}
                        onNudge={(delta) => onResizeLeg?.(piece.id, i, { length: clamp(f.length + delta, shortestLength(f), LENGTH_RANGE[1]) })}
                      />
                      <ResizeHandle
                        at={depthAt}
                        angle={f.heading + 90}
                        k={k}
                        active={isResizing(i, 'depth')}
                        label={`Depth of ${legName}: ${formatInches(f.depth)}. Drag, or use the arrow keys (Shift for 6″).`}
                        value={isResizing(i, 'depth') ? formatInches(f.depth) : null}
                        onPointerDown={(e) => startResize(e, placed, i, 'depth')}
                        onNudge={(delta) => onResizeLeg?.(piece.id, i, { depth: clamp(f.depth + delta, ...DEPTH_RANGE) })}
                      />
                    </g>
                  );
                })}
            </g>
          );
        })}
      </svg>

      {movingGap && (
        <div className="move-readout no-print" role="status" aria-live="polite">
          {movingGap.gap <= 0 ? `Overlaps ${movingGap.name}` : `${formatInches(movingGap.gap)} to ${movingGap.name}`}
        </div>
      )}

      <div className="scale-bar" aria-hidden="true">
        <i style={{ width: bar.inches * scale }} />
        {bar.label}
      </div>

      {!readOnly && onAddPiece && <AddCounterMenu onAdd={onAddPiece} />}

      {contextBar && barAt && (
        <div
          className={`context-bar-anchor no-print ${barAt.side}`}
          style={{ left: barAt.x, top: barAt.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {contextBar}
        </div>
      )}

      {!readOnly && (
        <div className="zoom-controls no-print">
          <button className="icon-btn" onClick={() => setZoom(zoom / 1.25)} aria-label="Zoom out" title="Zoom out (Ctrl + scroll)">
            <Icon name="minus" />
          </button>
          <button className="zoom-level" onClick={() => setZoomView(null)} title="Fit the drawing" aria-label={`Zoom ${Math.round(zoom * 100)}%, fit to view`}>
            {zoomView ? `${Math.round(zoom * 100)}%` : 'Fit'}
          </button>
          <button className="icon-btn" onClick={() => setZoom(zoom * 1.25)} aria-label="Zoom in" title="Zoom in (Ctrl + scroll)">
            <Icon name="plus" />
          </button>
        </div>
      )}
    </div>
  );
}
