const FRACTION_CHARS: Record<number, string> = { 1: '⅛', 2: '¼', 3: '⅜', 4: '½', 5: '⅝', 6: '¾', 7: '⅞' };
const CHAR_VALUES: Record<string, string> = { '⅛': '1/8', '¼': '1/4', '⅜': '3/8', '½': '1/2', '⅝': '5/8', '¾': '3/4', '⅞': '7/8' };

/** 120.5 → "120½″". Rounded to the nearest ⅛″, which is as fine as shops measure. */
export function formatInches(inches: number, mark = true): string {
  const eighths = Math.round(inches * 8);
  const whole = Math.floor(eighths / 8);
  const rest = eighths % 8;
  const text = `${whole > 0 || rest === 0 ? whole : ''}${rest ? FRACTION_CHARS[rest] : ''}`;
  return mark ? `${text}″` : text;
}

/**
 * Reads lengths the way people type them: 120, 120.5, 120 1/2, 120-1/2, 120½, 10', 10' 6", 10'6.
 * Returns inches, or null if it can't make sense of it.
 */
export function parseInches(input: string): number | null {
  let s = input.trim().toLowerCase();
  for (const [char, value] of Object.entries(CHAR_VALUES)) s = s.replaceAll(char, ` ${value}`);
  s = s.replace(/[’′]/g, "'").replace(/(″|"|inches|inch|in)\s*$/, '');

  let feet = 0;
  const ft = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft)\s*(.*)$/);
  if (ft) {
    feet = Number(ft[1]);
    s = ft[2];
  }

  let inches = 0;
  const tokens = s.split(/[\s-]+/).filter(Boolean);
  for (const token of tokens) {
    const fraction = token.match(/^(\d+)\/(\d+)$/);
    if (fraction) {
      if (Number(fraction[2]) === 0) return null;
      inches += Number(fraction[1]) / Number(fraction[2]);
    } else if (/^\d+(\.\d+)?$|^\.\d+$/.test(token)) inches += Number(token);
    else return null;
  }
  if (!ft && tokens.length === 0) return null;
  return feet * 12 + inches;
}

export const formatMoney = (amount: number) =>
  amount.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export const formatSqft = (squareInches: number) => `${(squareInches / 144).toFixed(1)} sq ft`;

const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** "Nov 26, 2026" */
export const formatDate = (iso: string) => dateFormat.format(new Date(iso));
