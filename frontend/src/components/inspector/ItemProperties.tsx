import { formatInches, formatMoney } from '../../model/format';
import { cornerName, edgeName } from '../../model/geometry';
import { CUTOUT_TYPES, findEdgeProfile, PRICES } from '../../model/priceList';
import type { PieceTakeoff } from '../../model/quote';
import type { CornerKind, Cutout, EdgeKind } from '../../model/types';
import { useEditor } from '../../pages/editorContext';
import { LengthInput } from '../LengthInput';
import { Icon } from '../ui/Icon';
import { ChoiceList, IssueCallout, PropsHead } from './shared';

/** One edge: what's against it. Previous/next step through every edge of the counter. */
export function EdgeProperties({ placed, edgeId }: { placed: PieceTakeoff; edgeId: string }) {
  const { drawing, changePiece, select } = useEditor();
  const { piece, geometry } = placed;
  const index = geometry.edges.findIndex((e) => e.id === edgeId);
  const edge = geometry.edges[index];
  if (!edge) return null;
  const profile = findEdgeProfile(drawing.edgeProfile);
  const go = (step: number) => {
    const next = geometry.edges[(index + step + geometry.edges.length) % geometry.edges.length];
    select({ type: 'edge', pieceId: piece.id, id: next.id });
  };

  return (
    <>
      <PropsHead
        title={<h2>{edgeName(edge, piece.legs.length)}</h2>}
        subtitle={`${formatInches(edge.length)} · ${piece.name}`}
        actions={
          <>
            <button className="icon-btn" aria-label="Previous edge" title="Previous edge" onClick={() => go(-1)}>
              <Icon name="back" />
            </button>
            <button className="icon-btn" aria-label="Next edge" title="Next edge" onClick={() => go(1)}>
              <Icon name="back" style={{ transform: 'scaleX(-1)' }} />
            </button>
          </>
        }
      />
      <div className="props-body">
        <p className="section-desc">What does this edge sit against?</p>
        <ChoiceList<EdgeKind>
          label="Edge type"
          value={edge.kind}
          onChange={(kind) => changePiece(piece.id, (p) => ({ ...p, edges: { ...p.edges, [edge.id]: kind } }))}
          options={[
            {
              value: 'finished',
              key: 'F',
              mark: 'mark-finished',
              label: 'Nothing: finished edge',
              hint: `Polished with the ${profile.name.toLowerCase()} profile${profile.pricePerLf ? `, ${formatMoney(profile.pricePerLf)}/lin ft` : ', included in the price'}.`,
            },
            { value: 'wall', key: 'W', mark: 'mark-wall', label: 'A wall or appliance', hint: 'Left sawn and hidden. No charge.' },
            { value: 'splash', key: 'B', mark: 'mark-splash', label: 'A wall, with backsplash', hint: `Adds a ${drawing.splashHeight}″ backsplash along it, priced as stone.` },
          ]}
        />
        <p className="field-hint">
          The edge profile and backsplash height apply to the whole job.{' '}
          <button className="link-btn" onClick={() => select(null)}>
            Change them
          </button>
        </p>
      </div>
    </>
  );
}

export function CornerProperties({ placed, cornerId }: { placed: PieceTakeoff; cornerId: string }) {
  const { changePiece } = useEditor();
  const { piece, geometry } = placed;
  const corner = geometry.corners.find((c) => c.id === cornerId);
  if (!corner) return null;

  return (
    <>
      <PropsHead title={<h2>{cornerName(corner)}</h2>} subtitle={piece.name} />
      <div className="props-body">
        {corner.eligible ? (
          <ChoiceList<CornerKind>
            label="Corner shape"
            value={corner.kind}
            onChange={(kind) => changePiece(piece.id, (p) => ({ ...p, corners: { ...p.corners, [corner.id]: kind } }))}
            options={[
              { value: 'square', key: 'S', mark: 'mark-square', label: 'Square', hint: 'Included.' },
              { value: 'radius', key: 'R', mark: 'mark-radius', label: 'Rounded, 3″ radius', hint: `Kinder to hips in walkways. ${formatMoney(PRICES.radiusCorner)}.` },
              { value: 'clip', key: 'C', mark: 'mark-clip', label: 'Clipped, 3″', hint: `Cut off at 45°. ${formatMoney(PRICES.clipCorner)}.` },
            ]}
          />
        ) : (
          <p className="section-desc">Only outside corners with a finished edge on both sides can be rounded or clipped. Mark both edges as finished first.</p>
        )}
      </div>
    </>
  );
}

/** A sink or cooktop: what it is, where it sits, faucet holes, and anything wrong with its placement. */
export function CutoutProperties({ placed, cutoutId }: { placed: PieceTakeoff; cutoutId: string }) {
  const { changePiece, removeCutout, issues } = useEditor();
  const { piece, geometry } = placed;
  const cutout = piece.cutouts.find((c) => c.id === cutoutId);
  const g = placed.cutouts.find((c) => c.cutout.id === cutoutId);
  if (!cutout || !g) return null;
  const frame = geometry.legs[cutout.leg];
  const mine = issues.filter((i) => i.target.type === 'cutout' && i.target.id === cutoutId);
  const set = (patch: Partial<Cutout>, key?: string) =>
    changePiece(piece.id, (p) => ({ ...p, cutouts: p.cutouts.map((c) => (c.id === cutout.id ? { ...c, ...patch } : c)) }), key);

  return (
    <>
      <PropsHead
        title={<h2>{g.type.name}</h2>}
        subtitle={`${formatInches(g.type.width)} × ${formatInches(g.type.depth)} · ${piece.legs.length > 1 ? `leg ${cutout.leg + 1} of ` : ''}${piece.name}`}
        actions={
          <button className="icon-btn danger" aria-label={`Remove ${g.type.name}`} title="Remove (you can undo)" onClick={() => removeCutout(piece.id, cutout.id)}>
            <Icon name="trash" />
          </button>
        }
      />
      <div className="props-body">
        {mine.map((issue) => (
          <IssueCallout key={issue.id} issue={issue} />
        ))}

        <label className="field">
          <span className="field-label">Type</span>
          <select
            className="select"
            value={cutout.type}
            onChange={(e) => {
              const type = CUTOUT_TYPES.find((t) => t.id === e.target.value)!;
              set({ type: type.id, faucetHoles: type.sink ? Math.max(cutout.faucetHoles, 1) : 0 });
            }}
          >
            {CUTOUT_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}: {formatMoney(t.price)}
              </option>
            ))}
          </select>
        </label>

        <div className="field">
          <span className="field-label">Along the counter</span>
          <div className="row position-row">
            {piece.legs.length > 1 && (
              <select
                className="select"
                aria-label="Leg"
                value={cutout.leg}
                onChange={(e) => {
                  const leg = Number(e.target.value);
                  const f = geometry.legs[leg];
                  set({ leg, offset: f ? (f.usableStart + f.usableEnd) / 2 : cutout.offset });
                }}
              >
                {piece.legs.map((_, i) => (
                  <option key={i} value={i}>
                    Leg {i + 1}
                  </option>
                ))}
              </select>
            )}
            <button className="icon-btn" aria-label="Move 1 inch back along the leg" title="−1″" onClick={() => set({ offset: cutout.offset - 1 }, `move-${cutout.id}`)}>
              <Icon name="minus" />
            </button>
            <LengthInput label="Centre, from the start of the leg" value={cutout.offset} min={0} max={frame?.length ?? 600} onChange={(offset) => set({ offset })} />
            <button className="icon-btn" aria-label="Move 1 inch along the leg" title="+1″" onClick={() => set({ offset: cutout.offset + 1 }, `move-${cutout.id}`)}>
              <Icon name="plus" />
            </button>
          </div>
          <span className="field-hint">Centre, measured from the start of the leg.</span>
        </div>

        <div className="field">
          <span className="field-label">From the front edge</span>
          {g.type.frontOpen ? (
            <span className="field-hint">An apron-front sink sits flush with the front edge.</span>
          ) : (
            <>
              <div className="row position-row">
                <button
                  className="icon-btn"
                  aria-label="Move 1 inch toward the front edge"
                  title="1″ toward the front"
                  disabled={g.setback <= g.minSetback}
                  onClick={() => set({ setback: Math.max(g.minSetback, g.setback - 1) }, `setback-${cutout.id}`)}
                >
                  <Icon name="minus" />
                </button>
                <LengthInput label="Distance from the front edge" value={g.setback} min={0} max={frame?.depth ?? 120} onChange={(setback) => set({ setback })} />
                <button
                  className="icon-btn"
                  aria-label="Move 1 inch toward the wall"
                  title="1″ toward the wall"
                  disabled={g.setback >= g.maxSetback}
                  onClick={() => set({ setback: Math.min(g.maxSetback, g.setback + 1) }, `setback-${cutout.id}`)}
                >
                  <Icon name="plus" />
                </button>
              </div>
              <span className="field-hint">
                From the front edge to the near side of the {g.type.sink ? 'sink' : 'cutout'}
                {g.maxSetback >= g.minSetback ? `; ${formatInches(g.minSetback)} to ${formatInches(g.maxSetback)} keeps 2″ of stone around it` : ''}. Or
                drag it on the drawing.
              </span>
            </>
          )}
        </div>

        {g.type.sink && (
          <div className="field">
            <span className="field-label">Faucet holes · {formatMoney(PRICES.faucetHole)} each</span>
            <div className="stepper">
              <button className="icon-btn" aria-label="One fewer hole" disabled={cutout.faucetHoles <= 0} onClick={() => set({ faucetHoles: cutout.faucetHoles - 1 })}>
                <Icon name="minus" />
              </button>
              <span className="num" aria-live="polite">
                {cutout.faucetHoles}
              </span>
              <button className="icon-btn" aria-label="One more hole" disabled={cutout.faucetHoles >= 5} onClick={() => set({ faucetHoles: cutout.faucetHoles + 1 })}>
                <Icon name="plus" />
              </button>
              <span className="field-hint">{cutout.faucetHoles === 0 ? 'Wall or deck-mounted faucet' : 'Faucet, soap, sprayer…'}</span>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
