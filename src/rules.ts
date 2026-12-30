/**
 * Small behavior rules as pure functions checked by `npm test`: when a
 * rating prompt may ask, and what follows the onboarding paywall.
 */

/**
 * When the app asks for an App Store rating (SKStoreReviewController,
 * through expo-store-review), at a moment the person just got something:
 *  - firstCount: right after the first count is applied
 *  - firstExport: right after the first PDF or CSV goes out
 *  - tenItems: a launch on a later day than install, once ten items exist
 * At most one prompt per launch, each trigger once ever, never while a
 * count is on screen, and StoreKit still decides whether the prompt is
 * shown (it caps it at 3 a year).
 */
export type ReviewTrigger = 'firstCount' | 'firstExport' | 'tenItems';

export const RATING_ITEMS = 10;

/** The guard for one ask: at most one per launch, each trigger once ever, never mid-count. */
export function reviewAllowed(opts: { askedThisLaunch: boolean; triggerUsed: boolean; counting: boolean }): boolean {
  return !opts.askedThisLaunch && !opts.triggerUsed && !opts.counting;
}

/** The whole decision for one ask: the guard above, and StoreKit able to show one at all. */
export function shouldAsk(opts: { askedThisLaunch: boolean; triggerUsed: boolean; counting: boolean; storeCanAsk: boolean }): boolean {
  return reviewAllowed(opts) && opts.storeCanAsk;
}

/** A launch that earns the tenItems ask: a later calendar day than install, with ten items or more. Days are "YYYY-MM-DD". */
export function tenItemsLaunch(installDay: string | null, today: string, itemCount: number): boolean {
  if (installDay == null || !/^\d{4}-\d{2}-\d{2}$/.test(installDay)) return false;
  return today > installDay && itemCount >= RATING_ITEMS;
}

/**
 * When the onboarding paywall closes: with Pro, straight into the app;
 * with the close button, the small "The stock list is free" sheet first.
 */
export function afterOnboardingPaywall(isPro: boolean): 'app' | 'claim' {
  return isPro ? 'app' : 'claim';
}

/**
 * After an item is deleted: every screen in the stack that shows or edits
 * that item goes, so the person lands back on the list they came from, not
 * on a page that only says the item is gone.
 */
export function withoutItem<T extends { name: string; id?: string | null }>(stack: readonly T[], id: string): T[] {
  return stack.filter((o) => !((o.name === 'item' || o.name === 'edit') && o.id === id));
}

/** The local calendar day, "2026-12-09". */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
