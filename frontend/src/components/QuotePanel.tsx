import { formatInches, formatMoney } from '../model/format';
import type { Issue } from '../model/issues';
import type { Material } from '../model/priceList';
import type { Quote } from '../model/quote';
import { groupQuote } from '../model/quoteGroups';
import { IssueCallout } from './inspector/shared';

/** The itemized quote. Amounts are exactly priceQuote's; this only arranges them. */
export function QuotePanel({ quote, issues, material, anchorId = 'quote' }: { quote: Quote; issues: Issue[]; material: Material; anchorId?: string }) {
  return (
    <section className="panel quote" id={anchorId || undefined} aria-label="Quotation" tabIndex={-1}>
      <div className="quote-head">
        <h2>Quotation</h2>
        <p>Installed prices, before sales tax</p>
      </div>

      {issues.length > 0 && (
        <div className="quote-issues">
          <h3>
            Needs attention <span className="muted">· {issues.length}</span>
          </h3>
          {issues.map((issue) => (
            <IssueCallout key={issue.id} issue={issue} showTarget />
          ))}
        </div>
      )}

      {quote.lines.length === 0 ? (
        <p className="muted" style={{ padding: '16px 0' }}>
          Draw a counter to see its price.
        </p>
      ) : (
        <>
          <div className="quote-cols" aria-hidden="true">
            <span>Item</span>
            <span>Amount</span>
          </div>
          {groupQuote(quote).map((group) => (
            <div className="quote-group" key={group.title}>
              <h3>
                {group.title}
                <span>{formatMoney(group.lines.reduce((s, l) => s + l.amount, 0))}</span>
              </h3>
              {group.lines.map((line) => (
                <div className="quote-line" key={line.key}>
                  <span className="ql-label">{line.label}</span>
                  <span className="ql-detail">{line.detail}</span>
                  <span className={`ql-amount${line.amount ? '' : ' included'}`}>{line.amount ? formatMoney(line.amount) : 'Included'}</span>
                </div>
              ))}
            </div>
          ))}
          <div className="quote-total">
            <span>Total</span>
            <strong>{formatMoney(quote.total)}</strong>
          </div>
          <p className="quote-fine">
            {quote.sqft} sq ft · {formatMoney(quote.total / quote.sqft)} per sq ft all-in. Areas round up to the next sq ft; sink and cooktop openings aren't
            deducted. Seams are estimated for {formatInches(material.slab.length)} × {formatInches(material.slab.width)} slabs and confirmed at templating.
          </p>
        </>
      )}
    </section>
  );
}
