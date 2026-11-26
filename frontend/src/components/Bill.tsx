import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatMoney } from '../model/format';
import type { Material } from '../model/priceList';
import type { Quote } from '../model/quote';
import { groupQuote } from '../model/quoteGroups';
import { Icon } from './ui/Icon';
import { ReceiptPrinter, type ReceiptPrinterStage, usePrefersReducedMotion } from './ui/ReceiptPrinter';

interface BillProps {
  quote: Quote;
  jobId: number;
  customer: string;
  material: Material;
  date: string;
}

/** The bill's lines: the same groups and amounts as the quote, laid out like a till receipt. */
export function BillContent({ quote, jobId, customer, material, date }: BillProps) {
  return (
    <>
      <header className="bill-head">
        <strong>Counter Quote</strong>
        <span>
          Bill No. {jobId} · {date}
        </span>
        <span>{customer || 'Customer'}</span>
        <span>{material.name}</span>
      </header>
      {quote.lines.length === 0 ? (
        <p className="bill-empty">No counters drawn yet.</p>
      ) : (
        groupQuote(quote).map((group) => (
          <div className="bill-group" key={group.title}>
            <div className="bill-group-title">{group.title}</div>
            {group.lines.map((line) => (
              <div className="bill-line" key={line.key}>
                <span>{line.label}</span>
                <span>{line.amount ? formatMoney(line.amount) : 'incl.'}</span>
                <small>{line.detail}</small>
              </div>
            ))}
          </div>
        ))
      )}
      <div className="bill-total">
        <span>Total</span>
        <strong>{formatMoney(quote.total)}</strong>
      </div>
      <p className="bill-foot">Installed price, before sales tax. Measurements and seams are confirmed at templating. Thank you.</p>
    </>
  );
}

const PROCESSING_MS = 900;
const FEED_MS = 1750;

/** "Print bill": the receipt printer runs, then the bill can be printed on its own. */
export function PrintBillDialog({ open, onClose, onPrintSheet, ...bill }: BillProps & { open: boolean; onClose: () => void; onPrintSheet: () => void }) {
  const reduced = usePrefersReducedMotion();
  const [stage, setStage] = useState<ReceiptPrinterStage>('processing');
  const closeRef = useRef<HTMLButtonElement>(null);
  const printRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const returnFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    if (reduced) {
      setStage('complete');
      return () => returnFocus?.focus();
    }
    setStage('processing');
    const toPrinting = window.setTimeout(() => setStage('printing'), PROCESSING_MS);
    const toComplete = window.setTimeout(() => setStage('complete'), PROCESSING_MS + FEED_MS + 60);
    return () => {
      window.clearTimeout(toPrinting);
      window.clearTimeout(toComplete);
      returnFocus?.focus();
    };
  }, [open, reduced]);

  useEffect(() => {
    if (stage === 'complete') printRef.current?.focus();
  }, [stage]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  const print = () => {
    document.body.classList.add('printing-bill');
    const done = () => {
      document.body.classList.remove('printing-bill');
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    window.print();
  };

  return createPortal(
    <div className="bill-overlay" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bill-dialog" role="dialog" aria-modal="true" aria-labelledby="bill-title">
        <div className="bill-dialog-head">
          <h2 id="bill-title">Print</h2>
          <button ref={closeRef} className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>

        <ReceiptPrinter.Root stage={stage} aria-label="Bill printer">
          <ReceiptPrinter.Machine>
            <ReceiptPrinter.Header>
              <span className="rp-brand">Counter Quote</span>
              <span className="rp-led" aria-hidden="true" />
            </ReceiptPrinter.Header>
            <ReceiptPrinter.Screen>
              <ReceiptPrinter.Status />
            </ReceiptPrinter.Screen>
          </ReceiptPrinter.Machine>
          <ReceiptPrinter.Output>
            <ReceiptPrinter.Paper>
              <BillContent {...bill} />
            </ReceiptPrinter.Paper>
          </ReceiptPrinter.Output>
        </ReceiptPrinter.Root>

        <div className="bill-actions">
          <button className="btn" onClick={onClose}>
            Close
          </button>
          <button className="btn" onClick={onPrintSheet} title="The 2D plan with every dimension, and the itemized quotation, on a full page">
            <Icon name="print" />
            Print drawing and quote
          </button>
          <button ref={printRef} className="btn btn-primary" onClick={print} disabled={stage !== 'complete'} title="Just this receipt-style bill">
            <Icon name="print" />
            Print bill
          </button>
        </div>
        <p className="bill-hint">Print bill gives this receipt. Print drawing and quote gives a full page: the plan with its dimensions and the itemized quotation.</p>
      </div>
    </div>,
    document.body,
  );
}
