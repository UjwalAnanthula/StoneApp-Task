import { lazy, Suspense, useEffect, useState } from 'react';
import { DrawingCanvas } from '../components/DrawingCanvas';
import { MaterialSwatch } from '../components/MaterialPicker';
import { QuoteReceipt } from '../components/QuoteReceipt';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { Icon } from '../components/ui/Icon';
import { formatDate, formatInches, formatSqft } from '../model/format';
import { CUTOUT_TYPES, findEdgeProfile, type Material } from '../model/priceList';
import type { Quote, Takeoff } from '../model/quote';
import type { Drawing } from '../model/types';

const Counter3D = lazy(() => import('../three/Counter3D'));

interface Props {
  jobId: number;
  customerName: string;
  drawing: Drawing;
  material: Material;
  takeoff: Takeoff;
  quote: Quote;
  onExit: () => void;
  onPrintBill: () => void;
}

/** A clean view of the design and price for the customer: no editing controls. */
export function Presentation({ jobId, customerName, drawing, material, takeoff, quote, onExit, onPrintBill }: Props) {
  const [view, setView] = useState<'3d' | 'plan'>('3d');
  const today = formatDate(new Date().toISOString());
  const profile = findEdgeProfile(drawing.edgeProfile);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.fullscreenElement && !document.querySelector('.bill-overlay') && onExit();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  const plan = (
    <div className="canvas-panel">
      <DrawingCanvas takeoff={takeoff} material={material} readOnly maxHeight={560} />
    </div>
  );

  const fixtures = CUTOUT_TYPES.map((t) => ({ type: t, count: takeoff.cutouts[t.id] ?? 0 })).filter((f) => f.count > 0);

  return (
    <div className="present">
      <header className="present-head">
        <div>
          <div className="eyebrow">Countertop proposal · Job {jobId}</div>
          <h1>{customerName || 'Customer'}</h1>
          <p>Prepared {today}</p>
        </div>
        <div className="present-actions no-print">
          <button className="btn" onClick={onPrintBill}>
            <Icon name="print" />
            Print bill
          </button>
          <button className="btn btn-primary" onClick={onExit}>
            Exit presentation
          </button>
        </div>
      </header>

      <div className="present-grid">
        <section className="panel present-view" aria-label="Design">
          <div className="present-view-head no-print">
            <div className="segmented" role="tablist" aria-label="View">
              <button role="tab" aria-selected={view === '3d'} className={view === '3d' ? 'active' : ''} onClick={() => setView('3d')}>
                3D
              </button>
              <button role="tab" aria-selected={view === 'plan'} className={view === 'plan' ? 'active' : ''} onClick={() => setView('plan')}>
                Plan with dimensions
              </button>
            </div>
            <span className="muted small">{takeoff.pieces.map((p) => p.piece.name).join(' · ')}</span>
          </div>
          {view === 'plan' ? (
            plan
          ) : (
            <ErrorBoundary fallback={plan}>
              <Suspense fallback={<div className="view-fallback">Loading 3D…</div>}>
                <Counter3D takeoff={takeoff} material={material} splashHeight={drawing.splashHeight} onUnavailable={() => setView('plan')} />
              </Suspense>
            </ErrorBoundary>
          )}
        </section>

        <aside className="present-side">
          <section className="panel present-card">
            <h2>Material and finish</h2>
            <div className="material-hero">
              <MaterialSwatch material={material} className="swatch-lg" />
              <div>
                <strong>{material.name}</strong>
                <span className="muted small">3 cm slab, polished</span>
              </div>
            </div>
            <dl className="spec">
              <dt>Edge profile</dt>
              <dd>{profile.name}</dd>
              <dt>Backsplash</dt>
              <dd>{takeoff.splashLength > 0 ? `${drawing.splashHeight}″ high, ${(takeoff.splashLength / 12).toFixed(1)} lin ft` : 'None'}</dd>
              <dt>Corners</dt>
              <dd>
                {takeoff.radiusCorners || takeoff.clipCorners
                  ? [takeoff.radiusCorners && `${takeoff.radiusCorners} rounded`, takeoff.clipCorners && `${takeoff.clipCorners} clipped`].filter(Boolean).join(', ')
                  : 'Square'}
              </dd>
            </dl>
          </section>

          <section className="panel present-card">
            <h2>Dimensions</h2>
            <ul className="present-list">
              {takeoff.pieces.map(({ piece, geometry }) => (
                <li key={piece.id}>
                  <span>{piece.name}</span>
                  <span>
                    {piece.legs.map((l) => `${formatInches(l.length)} × ${formatInches(l.depth)}`).join(', ')}
                    {geometry.error ? '' : ` · ${formatSqft(geometry.area)}`}
                  </span>
                </li>
              ))}
              <li>
                <strong>Total countertop</strong>
                <span>{quote.sqft} sq ft</span>
              </li>
            </ul>
          </section>

          {fixtures.length > 0 && (
            <section className="panel present-card">
              <h2>Sinks and fixtures</h2>
              <ul className="present-list">
                {fixtures.map(({ type, count }) => (
                  <li key={type.id}>
                    <span>{type.name}</span>
                    <span>
                      {count} × {formatInches(type.width)} × {formatInches(type.depth)}
                    </span>
                  </li>
                ))}
                {takeoff.faucetHoles > 0 && (
                  <li>
                    <span>Faucet holes</span>
                    <span>{takeoff.faucetHoles}</span>
                  </li>
                )}
              </ul>
            </section>
          )}

          <QuoteReceipt quote={quote} jobId={jobId} customer={customerName} material={material} date={today} />
        </aside>
      </div>
    </div>
  );
}
