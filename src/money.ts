/**
 * Money in whole cents (or the currency's smallest unit, taken as 1/100),
 * shown in the phone's currency and style. Pure, checked by `npm test`.
 */

/** A typed price ("4.50", "4,50", "$4.50", "1,299.00") to cents; null when empty or not money. */
export function parseMoney(text: string): number | null {
  let s = String(text ?? '').replace(/[^\d.,-]/g, '');
  if (!s || s === '-' || s.startsWith('-')) return null;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  const dec = Math.max(lastDot, lastComma);
  // A separator with 1 or 2 digits after it is the decimal one; with 3, a thousands one.
  if (dec >= 0 && s.length - dec - 1 <= 2) {
    s = s.slice(0, dec).replace(/[.,]/g, '') + '.' + s.slice(dec + 1);
  } else {
    s = s.replace(/[.,]/g, '');
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

/** "$4.50", "4,50 €" for the phone's locale and currency. */
export function formatMoney(cents: number, currency = 'USD', locale = 'en-US'): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100);
  } catch {
    return (cents / 100).toFixed(2);
  }
}

/** The plain number for a field or a CSV cell: "4.50". */
export function moneyPlain(cents: number | null): string {
  return cents == null ? '' : (cents / 100).toFixed(2);
}
