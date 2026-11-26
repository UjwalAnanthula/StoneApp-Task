import { formatInches, formatSqft } from '../../model/format';
import type { CornerKind, EdgeKind } from '../../model/types';
import { useEditor } from '../../pages/editorContext';
import { Icon } from '../ui/Icon';

const EDGE_OPTIONS: { kind: EdgeKind; label: string }[] = [
  { kind: 'finished', label: 'Finished' },
  { kind: 'wall', label: 'Wall' },
  { kind: 'splash', label: 'Wall + splash' },
];

const CORNER_OPTIONS: { kind: CornerKind; label: string }[] = [
  { kind: 'square', label: 'Square' },
  { kind: 'radius', label: 'Radius' },
  { kind: 'clip', label: 'Clip' },
];

/** The most common change for whatever is selected, right next to it on the drawing. */
export function ContextBar() {
  const { selection, takeoff, changePiece, removePiece, rotatePiece, removeCutout, issues, applyFix } = useEditor();
  const placed = selection && takeoff.pieces.find((p) => p.piece.id === selection.pieceId);
  if (!selection || !placed) return null;
  const { piece, geometry } = placed;

  if (selection.type === 'edge') {
    const edge = geometry.edges.find((e) => e.id === selection.id);
    if (!edge) return null;
    return (
      <div className="context-bar" role="toolbar" aria-label="Edge">
        <span className="cb-label num">{formatInches(edge.length)}</span>
        <div className="segmented" role="radiogroup" aria-label="What's against this edge">
          {EDGE_OPTIONS.map((o) => (
            <button
              key={o.kind}
              type="button"
              role="radio"
              aria-checked={edge.kind === o.kind}
              className={edge.kind === o.kind ? 'active' : ''}
              onClick={() => changePiece(piece.id, (p) => ({ ...p, edges: { ...p.edges, [edge.id]: o.kind } }))}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (selection.type === 'corner') {
    const corner = geometry.corners.find((c) => c.id === selection.id);
    if (!corner?.eligible) return null;
    return (
      <div className="context-bar" role="toolbar" aria-label="Corner">
        <div className="segmented" role="radiogroup" aria-label="Corner shape">
          {CORNER_OPTIONS.map((o) => (
            <button
              key={o.kind}
              type="button"
              role="radio"
              aria-checked={corner.kind === o.kind}
              className={corner.kind === o.kind ? 'active' : ''}
              onClick={() => changePiece(piece.id, (p) => ({ ...p, corners: { ...p.corners, [corner.id]: o.kind } }))}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (selection.type === 'cutout') {
    const c = placed.cutouts.find((x) => x.cutout.id === selection.id);
    if (!c) return null;
    const issue = issues.find((i) => i.target.type === 'cutout' && i.target.id === selection.id);
    return (
      <div className="context-bar" role="toolbar" aria-label={c.type.name}>
        <span className="cb-label">{c.type.name}</span>
        {issue?.fix && (
          <button type="button" className="btn btn-sm cb-fix" onClick={() => applyFix(issue)} title={issue.message}>
            <span className="warn-dot" />
            {issue.fix.label}
          </button>
        )}
        <button type="button" className="icon-btn danger" aria-label={`Remove ${c.type.name}`} title="Remove (you can undo)" onClick={() => removeCutout(piece.id, c.cutout.id)}>
          <Icon name="trash" />
        </button>
      </div>
    );
  }

  return (
    <div className="context-bar" role="toolbar" aria-label={piece.name}>
      <span className="cb-label">
        {piece.name} <span className="muted num">{geometry.error ? '' : formatSqft(geometry.area)}</span>
      </span>
      <button type="button" className="icon-btn" aria-label="Rotate 90°" title="Rotate 90°" onClick={() => rotatePiece(piece.id)}>
        <Icon name="rotate" />
      </button>
      <button type="button" className="icon-btn danger" aria-label="Delete counter" title="Delete counter (you can undo)" onClick={() => removePiece(piece.id)}>
        <Icon name="trash" />
      </button>
    </div>
  );
}
