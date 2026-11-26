import { formatInches, formatMoney, formatSqft } from '../../model/format';
import { EDGE_PROFILES, PRICES, SPLASH_HEIGHTS } from '../../model/priceList';
import { SHAPE_PRESETS } from '../../model/presets';
import { useEditor } from '../../pages/editorContext';
import { MaterialPicker } from '../MaterialPicker';
import { ShapeThumb } from '../ShapeThumb';
import { Icon } from '../ui/Icon';
import { Section } from '../ui/Section';
import { PropsHead } from './shared';

/** Nothing selected: what to do next, the counters on the job, and the job-wide choices (stone, edge, backsplash, extras). */
export function JobProperties() {
  const { takeoff, drawing, material, issues, select, addPiece, changeDrawing, setMaterial, showIssue, printBill } = useEditor();
  const pieces = takeoff.pieces;
  const cutouts = pieces.reduce((n, p) => n + p.piece.cutouts.length, 0);
  const hasWall = pieces.some((p) => p.geometry.edges.some((e) => e.kind !== 'finished'));

  const steps = [
    { done: pieces.length > 0, label: 'Draw the counters', detail: 'Add a straight run, L, U, island or vanity below.' },
    { done: pieces.length > 0 && hasWall, label: 'Mark walls and backsplash', detail: 'Click each edge that touches a wall.' },
    { done: cutouts > 0, label: 'Add sinks and cooktops', detail: 'Select a counter, then use Sinks and cutouts.' },
    issues.length
      ? { done: false, label: `Fix ${issues.length} issue${issues.length > 1 ? 's' : ''}`, detail: issues[0].message, action: () => showIssue(issues[0]), actionLabel: 'Show' }
      : { done: pieces.length > 0, label: 'Check for issues', detail: pieces.length ? 'No problems found.' : 'Warnings show up here as you draw.' },
    { done: false, label: 'Present or print the bill', detail: 'Use Present above, or print the bill.', action: printBill, actionLabel: 'Print bill', optional: true },
  ];

  return (
    <>
      <PropsHead title={<h2>Job</h2>} subtitle="Nothing selected. Click an edge, corner, sink or counter on the drawing to edit it." />

      <Section title="Next steps" storageKey="steps">
        <ol className="steps">
          {steps.map((s, i) => (
            <li key={i} className={s.done ? 'done' : ''}>
              <span className="step-mark" aria-hidden="true">
                {s.done ? '✓' : i + 1}
              </span>
              <span>
                <strong>{s.label}</strong>
                <small>{s.detail}</small>
              </span>
              {'action' in s && s.action && (
                <button type="button" className="link-btn" onClick={s.action}>
                  {s.actionLabel}
                </button>
              )}
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Counters" aside={pieces.length || undefined} storageKey="counters">
        {pieces.length > 0 && (
          <div className="piece-list">
            {pieces.map(({ piece, geometry }) => (
              <button key={piece.id} type="button" className="piece-row" onClick={() => select({ type: 'piece', pieceId: piece.id })}>
                <ShapeThumb piece={piece} size={24} />
                <strong>{piece.name || 'Counter'}</strong>
                {geometry.error ? <span className="needs-fix">Needs fixing</span> : <span className="muted">{formatSqft(geometry.area)}</span>}
                <Icon name="chevron" className="row-chev" />
              </button>
            ))}
          </div>
        )}
        <div className="field">
          <span className="field-label">Add a counter</span>
          <div className="preset-grid">
            {SHAPE_PRESETS.map((preset) => (
              <button key={preset.id} type="button" className="preset-btn" title={preset.description} onClick={() => addPiece(preset)}>
                <ShapeThumb piece={preset.make()} size={30} />
                {preset.name}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <Section title="Stone" aside={material.name} storageKey="material" description="Installed price per sq ft, including fabrication and a standard edge.">
        <MaterialPicker value={material.id} onChange={setMaterial} />
        <p className="field-hint">
          Slabs are about {formatInches(material.slab.length)} × {formatInches(material.slab.width)}; longer pieces need a seam.
        </p>
      </Section>

      <Section title="Edges and backsplash" storageKey="finish" description="The profile applies to every finished edge. Backsplash goes on edges marked wall + backsplash.">
        <label className="field">
          <span className="field-label">Edge profile</span>
          <select className="select" value={drawing.edgeProfile} onChange={(e) => changeDrawing((d) => ({ ...d, edgeProfile: e.target.value }))}>
            {EDGE_PROFILES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}: {p.pricePerLf ? `+${formatMoney(p.pricePerLf)}/lin ft` : 'included'}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <span className="field-label">Backsplash height</span>
          <div className="segmented full" role="radiogroup" aria-label="Backsplash height">
            {SPLASH_HEIGHTS.map((s) => (
              <button
                key={s.height}
                type="button"
                role="radio"
                aria-checked={drawing.splashHeight === s.height}
                className={drawing.splashHeight === s.height ? 'active' : ''}
                onClick={() => changeDrawing((d) => ({ ...d, splashHeight: s.height }))}
              >
                {s.height === 18 ? 'Full, 18″' : `${s.height}″`}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <Section title="Extras" storageKey="extras">
        <label className="checkbox">
          <input type="checkbox" checked={drawing.tearOut} onChange={(e) => changeDrawing((d) => ({ ...d, tearOut: e.target.checked }))} />
          Tear out and haul away the old tops
          <span className="muted small" style={{ marginLeft: 'auto' }}>
            {formatMoney(PRICES.tearOutPerSqft)}/sq ft
          </span>
        </label>
        <p className="field-hint">Jobs under {formatMoney(PRICES.minimumJob)} are billed at the minimum automatically.</p>
      </Section>
    </>
  );
}
