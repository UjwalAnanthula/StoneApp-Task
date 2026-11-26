import type { Material } from '../model/priceList';
import type { Quote } from '../model/quote';
import { BillContent } from './Bill';
import { receiptClipPath } from './ui/ReceiptPrinter';

/** The bill as a slip on the page, for presentation mode. Same content as the printed bill. */
export function QuoteReceipt(props: { quote: Quote; jobId: number; customer: string; material: Material; date: string }) {
  return (
    <section className="receipt-slot" aria-label="Bill">
      <article className="receipt rp-paper" style={{ clipPath: receiptClipPath }}>
        <BillContent {...props} />
      </article>
    </section>
  );
}
