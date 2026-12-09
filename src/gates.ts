/**
 * What is free and what is Pro, as pure functions checked by `npm test`.
 *
 * Free forever: up to 25 items, stock in and out with history, the low
 * stock list, scanning (find, add, move), search and sort, the first
 * count, and the first PDF export.
 *
 * Pro: unlimited items, every count after the first, every PDF after the
 * first, all CSV export, the value totals, and the Face ID lock.
 *
 * Nobody loses anything: items past 25 made with Pro stay, open, editable
 * and movable when Pro ends; only adding a new one asks. Counts already
 * kept stay readable. An open count can always be finished.
 */

/** Why the in-app paywall opened. */
export type PaywallReason = 'items' | 'count' | 'pdf' | 'csv' | 'value' | 'lock' | 'pro';

export const FREE_ITEMS = 25;
/** Applied counts on the free plan (the next one asks). */
export const FREE_COUNTS = 1;
/** PDF exports on the free plan. */
export const FREE_PDFS = 1;

/** Adding item number itemCount + 1. */
export function canAddItem(isPro: boolean, itemCount: number): boolean {
  return isPro || itemCount < FREE_ITEMS;
}

/** Starting a new count. An open (unfinished) count is resumed, never asked about. */
export function canStartCount(isPro: boolean, appliedCounts: number): boolean {
  return isPro || appliedCounts < FREE_COUNTS;
}

export function canExportPdf(isPro: boolean, pdfsMade: number): boolean {
  return isPro || pdfsMade < FREE_PDFS;
}

export function canExportCsv(isPro: boolean): boolean {
  return isPro;
}

/** The value at cost, on the list and on the sheets. */
export function canSeeValue(isPro: boolean): boolean {
  return isPro;
}

export function canLock(isPro: boolean): boolean {
  return isPro;
}

/** Whether the lock actually runs: on, and Pro. Pro ending turns it off without losing the setting. */
export function lockActive(isPro: boolean, lockOn: boolean): boolean {
  return isPro && lockOn;
}

/** "18 of 25 free items" for the free plan's list footer; null with Pro. */
export function itemsLeftLine(isPro: boolean, itemCount: number): string | null {
  if (isPro) return null;
  if (itemCount >= FREE_ITEMS) return `${itemCount} items. The free plan holds ${FREE_ITEMS}; Pro adds as many as you need.`;
  return `${itemCount} of ${FREE_ITEMS} free items`;
}
