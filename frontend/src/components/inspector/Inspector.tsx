import { cornerName, edgeName } from '../../model/geometry';
import { formatMoney } from '../../model/format';
import { groupQuote } from '../../model/quoteGroups';
import { useEditor } from '../../pages/editorContext';
import { Icon } from '../ui/Icon';
import { CounterProperties } from './CounterProperties';
import { CornerProperties, CutoutProperties, EdgeProperties } from './ItemProperties';
import { JobProperties } from './JobProperties';

/**
 * The properties inspector. It always shows the selected thing: the job when nothing is selected,
 * or a counter, edge, corner or sink. The trail at the top shows where you are and steps back out.
 * The quote summary stays pinned at the bottom.
 */
export function Inspector() {
  const { selection, select, takeoff } = useEditor();
  const placed = selection ? takeoff.pieces.find((p) => p.piece.id === selection.pieceId) : undefined;

  const trail: { label: string; onClick?: () => void }[] = [{ label: 'Job', onClick: selection ? () => select(null) : undefined }];
  let body = <JobProperties />;

  if (selection && placed) {
    const pieceId = placed.piece.id;
    trail.push({ label: placed.piece.name || 'Counter', onClick: selection.type === 'piece' ? undefined : () => select({ type: 'piece', pieceId }) });
    if (selection.type === 'piece') body = <CounterProperties placed={placed} />;
    if (selection.type === 'edge') {
      const edge = placed.geometry.edges.find((e) => e.id === selection.id);
      trail.push({ label: edge ? edgeName(edge, placed.piece.legs.length) : 'Edge' });
      body = <EdgeProperties placed={placed} edgeId={selection.id} />;
    }
    if (selection.type === 'corner') {
      const corner = placed.geometry.corners.find((c) => c.id === selection.id);
      trail.push({ label: corner ? cornerName(corner) : 'Corner' });
      body = <CornerProperties placed={placed} cornerId={selection.id} />;
    }
    if (selection.type === 'cutout') {
      const c = placed.cutouts.find((x) => x.cutout.id === selection.id);
      trail.push({ label: c?.type.name ?? 'Cutout' });
      body = <CutoutProperties placed={placed} cutoutId={selection.id} />;
    }
  }

  return (
    <div className="inspector">
      {selection && (
      <nav className="trail" aria-label="Selected item">
        {trail.map((t, i) => (
          <span key={i} className="trail-item">
            {i > 0 && <Icon name="chevron" className="trail-sep" />}
            {t.onClick ? (
              <button type="button" className="trail-link" onClick={t.onClick}>
                {t.label}
              </button>
            ) : (
              <span aria-current="true">{t.label}</span>
            )}
          </span>
        ))}
      </nav>
      )}
      <div className="inspector-body" key={selection ? `${selection.type}:${'id' in selection ? selection.id : selection.pieceId}` : 'job'}>
        {body}
      </div>
      <QuoteSummary />
    </div>
  );
}

/** Pinned at the bottom of the inspector: the total, where it comes from, and anything to fix. */
function QuoteSummary() {
  const { quote, issues, showIssue, showQuote, printBill } = useEditor();
  const groups = groupQuote(quote);
  return (
    <div className="quote-summary" aria-label="Quote summary">
      {issues.length > 0 && (
        <button type="button" className="qs-issues" onClick={() => showIssue(issues[0])}>
          <span className="warn-dot" />
          {issues.length} issue{issues.length > 1 ? 's' : ''} to check
          <span className="qs-issues-go">Show</span>
        </button>
      )}
      <div className="qs-total">
        <span>Quote total</span>
        <strong>{formatMoney(quote.total)}</strong>
      </div>
      {groups.length > 0 && (
        <div className="qs-groups">
          {groups.map((g) => (
            <span key={g.title}>
              {g.title} <b>{formatMoney(g.lines.reduce((s, l) => s + l.amount, 0))}</b>
            </span>
          ))}
        </div>
      )}
      <div className="qs-actions">
        <button type="button" className="btn btn-sm btn-ghost" onClick={showQuote}>
          Full breakdown
        </button>
        <button type="button" className="btn btn-sm" onClick={printBill}>
          <Icon name="print" />
          Print bill
        </button>
      </div>
    </div>
  );
}
