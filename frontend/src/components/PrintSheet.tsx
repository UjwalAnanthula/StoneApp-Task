import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { formatDate, formatInches } from '../model/format';
import { findEdgeProfile, type Material } from '../model/priceList';
import type { Quote, Takeoff } from '../model/quote';
import type { Drawing } from '../model/types';
import { DrawingCanvas } from './DrawingCanvas';
import { QuotePanel } from './QuotePanel';

interface Props {
  jobId: number;
  customer: string;
  drawing: Drawing;
  material: Material;
  takeoff: Takeoff;
  quote: Quote;
  /** Called once printing is finished or cancelled. */
  onDone: () => void;
}

/**
 * The full printout: the 2D plan with its dimensions and the itemized quotation, on one sheet.
 * It's laid out off-screen (so the drawing can measure itself), printed, then removed. It prints the
 * same thing from the editor (2D or 3D) and from presentation mode.
 */
export function PrintSheet({ jobId, customer, drawing, material, takeoff, quote, onDone }: Props) {
  useEffect(() => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      document.body.classList.remove('printing-sheet');
      window.removeEventListener('afterprint', finish);
      onDone();
    };
    // Give the drawing a frame or two to measure and lay out before the print dialog opens.
    const timer = window.setTimeout(() => {
      document.body.classList.add('printing-sheet');
      window.addEventListener('afterprint', finish);
      window.print();
      finish(); // print() blocks in Chrome; afterprint covers browsers where it doesn't
    }, 250);
    return () => {
      window.clearTimeout(timer);
      document.body.classList.remove('printing-sheet');
      window.removeEventListener('afterprint', finish);
    };
    // Runs once per print.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const profile = findEdgeProfile(drawing.edgeProfile);
  return createPortal(
    <div className="print-sheet" aria-hidden="true">
      <header className="sheet-head">
        <div>
          <div className="sheet-brand">Counter Quote</div>
          <h1>Quotation for {customer || 'Customer'}</h1>
          <p>
            Job {jobId} · {formatDate(new Date().toISOString())}
          </p>
        </div>
        <dl className="spec">
          <dt>Stone</dt>
          <dd>{material.name}</dd>
          <dt>Edge profile</dt>
          <dd>{profile.name}</dd>
          <dt>Backsplash</dt>
          <dd>{takeoff.splashLength > 0 ? `${formatInches(drawing.splashHeight)} high` : 'None'}</dd>
          <dt>Countertop</dt>
          <dd>{quote.sqft} sq ft</dd>
        </dl>
      </header>
      <section className="sheet-drawing">
        <DrawingCanvas takeoff={takeoff} material={material} readOnly maxHeight={520} />
      </section>
      <QuotePanel quote={quote} issues={[]} material={material} anchorId="" />
    </div>,
    document.body,
  );
}
