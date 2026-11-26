import { formatInches, formatMoney, formatSqft } from '../../model/format';
import { cornerName, edgeName } from '../../model/geometry';
import { CUTOUT_TYPES, PRICES } from '../../model/priceList';
import { cutout } from '../../model/presets';
import type { PieceTakeoff } from '../../model/quote';
import type { CornerKind, EdgeKind, Leg, Piece } from '../../model/types';
import { AISLE, nearestCounter } from '../../model/placement';
import { useEditor } from '../../pages/editorContext';
import { LengthInput } from '../LengthInput';
import { Icon } from '../ui/Icon';
import { Section } from '../ui/Section';
import { CornerInput, IssueCallout, PropsHead } from './shared';

const EDGE_SHORT: Record<EdgeKind, string> = { finished: 'Finished', wall: 'Wall', splash: 'Splash' };

/** A counter: its size, what's against each edge, its corners and its sinks, all in one place. */
export function CounterProperties({ placed }: { placed: PieceTakeoff }) {
  const { changePiece, removePiece, rotatePiece, select, setHighlight, issues, takeoff } = useEditor();
  const { piece, geometry } = placed;
  const change = (fn: (p: Piece) => Piece, key?: string) => changePiece(piece.id, fn, key);
  const mine = issues.filter((i) => i.pieceId === piece.id && i.target.type === 'piece');
  const exposed = geometry.corners.filter((c) => c.eligible);
  const finishedCount = geometry.edges.filter((e) => e.kind === 'finished').length;
  const neighbour = nearestCounter(takeoff, piece.id);

  const setLeg = (i: number, patch: Partial<Leg>) => change((p) => ({ ...p, legs: p.legs.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));

  const addLeg = () =>
    change((p) => {
      const n = p.legs.length;
      const last = p.legs[n - 1];
      return {
        ...p,
        legs: [...p.legs.slice(0, -1), { ...last, turn: 90 }, { length: 60, depth: last.depth, turn: 0 }],
        edges: { ...p.edges, [`back-${n}`]: p.edges[`back-${n - 1}`] ?? 'wall', [`front-${n}`]: 'finished' },
      };
    });

  const removeLeg = () =>
    change((p) => {
      const n = p.legs.length - 1;
      return { ...p, legs: p.legs.slice(0, n).map((l, i) => (i === n - 1 ? { ...l, turn: 0 } : l)), cutouts: p.cutouts.filter((c) => c.leg < n) };
    });

  const addCutout = (typeId: string) => {
    const type = CUTOUT_TYPES.find((t) => t.id === typeId)!;
    // In the middle of the leg with the most free room.
    const frames = geometry.legs;
    let best = 0;
    frames.forEach((f, i) => {
      if (f.usableEnd - f.usableStart > frames[best].usableEnd - frames[best].usableStart) best = i;
    });
    const f = frames[best];
    const c = cutout(type.id, best, f ? Math.round((f.usableStart + f.usableEnd) / 2) : 30, type.sink ? 1 : 0);
    change((p) => ({ ...p, cutouts: [...p.cutouts, c] }));
    select({ type: 'cutout', pieceId: piece.id, id: c.id });
  };

  return (
    <>
      <PropsHead
        title={
          <input
            className="props-name"
            aria-label="Counter name"
            value={piece.name}
            placeholder="Counter name"
            onChange={(e) => change((p) => ({ ...p, name: e.target.value }), `name-${piece.id}`)}
          />
        }
        subtitle={geometry.error ? 'This shape needs fixing' : `${formatSqft(geometry.area)} · ${piece.legs.length} leg${piece.legs.length > 1 ? 's' : ''}`}
        actions={
          <>
            <button className="icon-btn" title="Rotate 90° in place" aria-label="Rotate 90°" onClick={() => rotatePiece(piece.id)}>
              <Icon name="rotate" />
            </button>
            <button className="icon-btn danger" title="Delete counter (you can undo)" aria-label="Delete counter" onClick={() => removePiece(piece.id)}>
              <Icon name="trash" />
            </button>
          </>
        }
      />

      {mine.map((issue) => (
        <div className="props-issues" key={issue.id}>
          <IssueCallout issue={issue} />
        </div>
      ))}

      <Section title="Size" storageKey="size" description="Each leg is measured along the wall, corner included. Depth runs from the wall to the front edge. Inches; 25 1/2 or 10' 6&quot; work too.">
        <div className="leg-list" onMouseLeave={() => setHighlight(null)}>
          {piece.legs.map((leg, i) => (
            <div key={i}>
              <div className="leg-row" onMouseEnter={() => setHighlight({ pieceId: piece.id, leg: i })} onFocus={() => setHighlight({ pieceId: piece.id, leg: i })}>
                <span className="leg-name">{piece.legs.length > 1 ? `Leg ${i + 1}` : 'Size'}</span>
                <LengthInput label={`Leg ${i + 1} length`} value={leg.length} min={1} onChange={(length) => setLeg(i, { length })} />
                <span className="times">×</span>
                <LengthInput label={`Leg ${i + 1} depth`} value={leg.depth} min={1} max={120} onChange={(depth) => setLeg(i, { depth })} />
              </div>
              {i < piece.legs.length - 1 && (
                <div className="joint-row">
                  <span className="leg-name muted">Corner</span>
                  <CornerInput turn={leg.turn} onChange={(turn) => setLeg(i, { turn })} />
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="row">
          <button className="btn btn-sm" onClick={addLeg} title="Add a leg at the end, turning 90° into the room">
            <Icon name="plus" />
            Add leg
          </button>
          {piece.legs.length > 1 && (
            <button className="btn btn-sm btn-ghost" onClick={removeLeg}>
              <Icon name="minus" />
              Remove last leg
            </button>
          )}
        </div>
      </Section>

      {takeoff.pieces.length > 1 && !geometry.error && (
        <Section
          title="Placement"
          aside={neighbour ? (neighbour.gap > 0 ? `${formatInches(neighbour.gap)} clear` : 'Overlapping') : undefined}
          storageKey="placement"
          description="Drag the counter on the drawing to move it. Arrow keys nudge it 1″ (Shift: 1 ft)."
        >
          {neighbour && (
            <p className="placement-gap">
              {neighbour.gap > 0 ? (
                <>
                  <strong className="num">{formatInches(neighbour.gap)}</strong> to {neighbour.name}, the nearest counter.
                  {neighbour.gap < AISLE && <span className="muted"> Walkways are usually {AISLE}″ or more.</span>}
                </>
              ) : (
                <>Overlaps {neighbour.name}. Drag it clear.</>
              )}
            </p>
          )}
        </Section>
      )}

      {!geometry.error && (
        <Section
          title="Edges"
          aside={`${finishedCount} finished`}
          storageKey="edges"
          defaultOpen={false}
          description="What each edge sits against. Finished edges get the edge profile; backsplash is priced as stone."
        >
          <div className="edge-list" onMouseLeave={() => setHighlight(null)}>
            {geometry.edges.map((e) => (
              <div key={e.id} className="edge-row" onMouseEnter={() => setHighlight({ pieceId: piece.id, edgeId: e.id })}>
                <button type="button" className="link-btn edge-name" onClick={() => select({ type: 'edge', pieceId: piece.id, id: e.id })}>
                  {edgeName(e, piece.legs.length)}
                  <span className="muted num"> {formatInches(e.length)}</span>
                </button>
                <div className="segmented" role="radiogroup" aria-label={edgeName(e, piece.legs.length)}>
                  {(['finished', 'wall', 'splash'] as EdgeKind[]).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      role="radio"
                      aria-checked={e.kind === kind}
                      className={e.kind === kind ? 'active' : ''}
                      onClick={() => change((p) => ({ ...p, edges: { ...p.edges, [e.id]: kind } }))}
                    >
                      {EDGE_SHORT[kind]}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {exposed.length > 0 && (
        <Section
          title="Corners"
          aside={`${exposed.filter((c) => c.kind !== 'square').length || 'none'} shaped`}
          storageKey="corners"
          defaultOpen={false}
          description={`Exposed corners can be rounded (${formatMoney(PRICES.radiusCorner)}) or clipped (${formatMoney(PRICES.clipCorner)}).`}
        >
          <div className="corner-rows">
            {exposed.map((c) => (
              <div key={c.id} className="corner-row">
                <button type="button" className="link-btn" onClick={() => select({ type: 'corner', pieceId: piece.id, id: c.id })}>
                  {cornerName(c)}
                </button>
                <div className="segmented" role="radiogroup" aria-label={cornerName(c)}>
                  {(['square', 'radius', 'clip'] as CornerKind[]).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      role="radio"
                      aria-checked={c.kind === kind}
                      className={c.kind === kind ? 'active' : ''}
                      onClick={() => change((p) => ({ ...p, corners: { ...p.corners, [c.id]: kind } }))}
                    >
                      {kind === 'square' ? 'Square' : kind === 'radius' ? 'Radius' : 'Clip'}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Sinks and cutouts" aside={piece.cutouts.length || undefined} storageKey="cutouts" description="Added in the middle of the longest leg. Drag them on the drawing, even onto another leg.">
        {placed.cutouts.length > 0 && (
          <div className="item-list">
            {placed.cutouts.map((c) => (
              <button key={c.cutout.id} type="button" className="item-row" onClick={() => select({ type: 'cutout', pieceId: piece.id, id: c.cutout.id })}>
                {c.warning && <span className="warn-dot" title={c.warning} />}
                <span>{c.type.name}</span>
                <span className="muted">
                  {piece.legs.length > 1 ? `leg ${c.cutout.leg + 1}` : ''}
                  {c.type.sink && c.cutout.faucetHoles ? ` · ${c.cutout.faucetHoles} hole${c.cutout.faucetHoles > 1 ? 's' : ''}` : ''}
                </span>
                <Icon name="chevron" className="row-chev" />
              </button>
            ))}
          </div>
        )}
        <select
          className="select"
          value=""
          aria-label="Add a sink or cutout"
          disabled={!!geometry.error}
          onChange={(e) => {
            if (e.target.value) addCutout(e.target.value);
          }}
        >
          <option value="">Add a sink or cutout…</option>
          {CUTOUT_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}: {formatMoney(t.price)}
            </option>
          ))}
        </select>
      </Section>
    </>
  );
}
