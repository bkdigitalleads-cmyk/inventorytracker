import * as StoreReview from 'expo-store-review';
import { kvGet, kvSet } from './store';
import { ReviewTrigger, shouldAsk } from './rules';

export type { ReviewTrigger } from './rules';

/**
 * The App Store rating ask, at a moment the person just got something:
 * the first applied count, the first export, or a later-day launch once
 * ten items exist (rules.ts). At most one prompt per launch, each trigger
 * once ever, never while a count is on screen, and StoreKit still decides
 * whether the prompt is shown (it caps it at 3 a year). The decisions are
 * pure functions in rules.ts, checked by `npm test`. Same engine as
 * Barometer and Cash Counter.
 */
const triggerKey = (t: ReviewTrigger) => `review.${t}`;

let launchState: 'idle' | 'checking' | 'asked' = 'idle';
let counting: () => boolean = () => false;

/** App.tsx tells this module whether a count is on screen. */
export function setCountingGuard(fn: () => boolean): void {
  counting = fn;
}

export async function maybeRequestReview(trigger: ReviewTrigger): Promise<void> {
  if (launchState !== 'idle') return;
  launchState = 'checking';
  try {
    const used = (await kvGet(triggerKey(trigger))) != null;
    const storeCanAsk = await StoreReview.hasAction();
    if (!shouldAsk({ askedThisLaunch: false, triggerUsed: used, counting: counting(), storeCanAsk })) return;
    await kvSet(triggerKey(trigger), '1');
    launchState = 'asked';
    setTimeout(() => {
      if (!counting()) StoreReview.requestReview().catch(() => {});
    }, 1200);
  } catch {
    // never let review plumbing get in the way
  } finally {
    if (launchState === 'checking') launchState = 'idle';
  }
}
