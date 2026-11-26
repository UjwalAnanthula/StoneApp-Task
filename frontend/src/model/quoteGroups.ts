import type { Quote, QuoteLine } from './quote';

/**
 * Groups a quote's lines for display. Presentation only: the lines and amounts are exactly
 * what priceQuote produced, in the same order within each group.
 */

export interface QuoteGroup {
  title: string;
  lines: QuoteLine[];
}

const GROUPS: { title: string; keys: (key: string) => boolean }[] = [
  { title: 'Stone', keys: (k) => k === 'material' || k === 'splash' },
  { title: 'Fabrication', keys: (k) => k === 'edge' || k === 'radius' || k === 'clip' || k === 'seams' },
  { title: 'Sinks and cutouts', keys: (k) => k.startsWith('cutout-') || k === 'holes' },
  { title: 'Services', keys: (k) => k === 'tearout' },
];

export function groupQuote(quote: Quote): QuoteGroup[] {
  const used = new Set<string>();
  const groups = GROUPS.map(({ title, keys }) => {
    const lines = quote.lines.filter((l) => keys(l.key));
    lines.forEach((l) => used.add(l.key));
    return { title, lines };
  });

  // Anything not listed above still shows, so a new price line can never go missing.
  const other = quote.lines.filter((l) => !used.has(l.key));
  if (other.length) groups.push({ title: 'Other', lines: other });

  if (quote.minimumAdjustment > 0) {
    const services = groups.find((g) => g.title === 'Services')!;
    services.lines = [...services.lines, { key: 'minimum', label: 'Minimum job charge', detail: 'Small jobs are billed at the shop minimum', amount: quote.minimumAdjustment }];
  }
  return groups.filter((g) => g.lines.length > 0);
}
