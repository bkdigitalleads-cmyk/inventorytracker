/**
 * Plan and trial rules as pure functions (no imports), checked by `npm test`.
 * The store objects come from RevenueCat; these only look at plain fields,
 * so prices and trial lengths always come from StoreKit.
 *
 * Engine copy (Barometer, from Cash Counter, Signature Maker 1.0.2,
 * Migraine Log, Image to Text, Pumping and Odo 1.0.6): three rows, yearly
 * ($rc_annual), weekly ($rc_weekly) and lifetime ($rc_lifetime, a one-time
 * non-consumable). One change from Barometer: the order is Attendance
 * Tracker's live one, Yearly first and preselected on both paywalls, then
 * Weekly, then Lifetime (the onboarding screen preselects the plan whose
 * trial the trial screen just offered). trialLength, trialLabelFrom, trialReminderAt and
 * yearlySavingPct are unchanged.
 */

export interface IntroLike {
  price: number;
  periodNumberOfUnits: number;
  /** 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' */
  periodUnit: string;
}

/**
 * "3 days" for a free trial, or null when the intro offer is not free.
 * Weeks read as days (build 2): a one week trial is "7 days", to sit
 * beside "3 days free" on Weekly. Months and years stay as they are.
 */
export function trialLength(intro: IntroLike | null | undefined): string | null {
  if (!intro || intro.price !== 0 || !(intro.periodNumberOfUnits > 0)) return null;
  let n = intro.periodNumberOfUnits;
  let unit = intro.periodUnit.toLowerCase();
  if (unit === 'week') {
    n *= 7;
    unit = 'day';
  }
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** "3 days free", only when the trial exists and this Apple ID can still get it. */
export function trialLabelFrom(intro: IntroLike | null | undefined, eligible: boolean): string | null {
  const len = eligible ? trialLength(intro) : null;
  return len ? `${len} free` : null;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/**
 * When the "trial ends tomorrow" reminder fires: a day before the trial
 * ends. Sandbox trials last minutes, so when that is under an hour away
 * (or the end is unknown), 2 days from now instead; the foreground check
 * cancels it once the trial is over.
 */
export function trialReminderAt(expiresMs: number | null, now: number): number {
  const at = expiresMs != null ? expiresMs - DAY : now + 2 * DAY;
  return at < now + HOUR ? now + 2 * DAY : at;
}

export type PlanType = 'WEEKLY' | 'ANNUAL' | 'LIFETIME';

/** RevenueCat's packageType for the three packages; anything else is not shown. */
export function planTypeOf(packageType: string): PlanType | null {
  return packageType === 'WEEKLY' || packageType === 'ANNUAL' || packageType === 'LIFETIME' ? packageType : null;
}

/**
 * The plans shown, in order: yearly first (the plan that converts in
 * Attendance Tracker), then weekly, then lifetime, on the onboarding
 * paywall and in the app alike.
 */
export function planOrder(_onboarding: boolean): PlanType[] {
  return ['ANNUAL', 'WEEKLY', 'LIFETIME'];
}

/**
 * The plan the onboarding trial screen offers: Yearly when this Apple ID
 * can try it, else Weekly when it can, else none (no trial screen).
 */
export function trialPlanOf(canTry: Partial<Record<PlanType, boolean>>): PlanType | null {
  if (canTry.ANNUAL) return 'ANNUAL';
  if (canTry.WEEKLY) return 'WEEKLY';
  return null;
}

/**
 * The preselected plan among those the store returned: Yearly, in the
 * plan order. On the onboarding upgrade screen right after a trial screen,
 * the plan whose trial was just offered, so Continue starts that trial
 * (with no trial on Yearly, that is Weekly). The order never changes.
 */
export function preselect(available: string[], onboarding: boolean, trialShown: PlanType | null = null): PlanType | null {
  if (onboarding && trialShown && available.includes(trialShown)) return trialShown;
  for (const t of planOrder(onboarding)) if (available.includes(t)) return t;
  return null;
}

/** The row title for a plan. */
export function planTitle(t: PlanType): string {
  return t === 'WEEKLY' ? 'Weekly' : t === 'ANNUAL' ? 'Yearly' : 'Lifetime, pay once';
}

/** Whole percent saved by paying yearly instead of 52 weeks, or null when it is not a saving. */
export function yearlySavingPct(weeklyPrice: number, yearlyPrice: number): number | null {
  if (!(weeklyPrice > 0) || !(yearlyPrice > 0)) return null;
  const pct = Math.floor((1 - yearlyPrice / (weeklyPrice * 52)) * 100);
  return pct > 0 ? pct : null;
}

/**
 * The always-visible 3.1.2(c) disclosure, from the prices StoreKit returned.
 * `trial` (weekly) and `yearlyTrial` are "3 days free" or null, from StoreKit.
 */
export function disclosureText(p: { weekly?: string | null; yearly?: string | null; lifetime?: string | null; trial?: string | null; yearlyTrial?: string | null }): string {
  const parts: string[] = [];
  const trial = (t?: string | null) => (t ? `; it starts with ${t} and you are not charged until the trial ends` : '');
  if (p.yearly) parts.push(`Yearly ${p.yearly}/year is an auto-renewing subscription billed once a year until cancelled${trial(p.yearlyTrial)}.`);
  if (p.weekly) parts.push(`Weekly ${p.weekly}/week is an auto-renewing subscription billed once a week until cancelled${trial(p.trial)}.`);
  if (p.lifetime) parts.push(`Lifetime ${p.lifetime} is a one-time purchase, not a subscription.`);
  const head = parts.length > 0 ? parts.join(' ') : 'Pro is offered as a weekly or yearly auto-renewing subscription, or a one-time lifetime purchase.';
  return `${head} Payment is charged to your Apple ID. Cancel a subscription anytime in your Apple ID settings at least 24 hours before the period ends.`;
}
