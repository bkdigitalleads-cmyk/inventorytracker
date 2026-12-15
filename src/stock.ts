/**
 * Stock: items, quantities, movements, the low stock rule and the totals.
 * Pure (no React, no native imports), checked by `npm test`.
 *
 * A quantity is a number with at most three decimals (12, 2.5 kg,
 * 0.125 l). Every movement is signed (+ in, - out), dated, and keeps the
 * quantity it left behind, so an item's history reads like a ledger.
 * Money is kept in whole cents (src/money.ts).
 */

export interface Item {
  id: string;
  name: string;
  qty: number;
  /** "each", "box", "kg"... */
  unit: string;
  /** A photo file name in the app's own folder, or null. */
  photo: string | null;
  /** Barcode or SKU, as scanned or typed. */
  code: string | null;
  location: string;
  category: string;
  /** Per unit, in cents. */
  cost: number | null;
  price: number | null;
  /** At or under this the item is low. Null: never low. */
  reorderAt: number | null;
  notes: string;
  /** Added from the bundled sample list (so it can be taken out in one step). */
  sample: boolean;
  createdAt: number;
  updatedAt: number;
}

/**
 * Why a quantity changed:
 *  - in, out: stock in and stock out, typed by the person
 *  - count: a count applied the difference
 *  - start: the quantity the item was added with
 *  - fix: the quantity was corrected on the edit screen
 */
export type MoveKind = 'in' | 'out' | 'count' | 'start' | 'fix';

export interface Movement {
  id: string;
  itemId: string;
  /** When it happened (the date the person picked). */
  t: number;
  /** Signed: + came in, - went out. */
  delta: number;
  kind: MoveKind;
  reason: string;
  /** The quantity after this movement. */
  after: number;
  /** The count this came from, for kind "count". */
  countId: string | null;
  createdAt: number;
}

/** The largest quantity kept. Anything past it is a typo. */
export const MAX_QTY = 9_999_999;
export const UNITS = ['each', 'box', 'case', 'pack', 'pair', 'roll', 'bottle', 'bag', 'kg', 'g', 'lb', 'oz', 'l', 'ml', 'm', 'ft'];
export const IN_REASONS = ['Received', 'Returned', 'Made', 'Found'];
export const OUT_REASONS = ['Sold', 'Used', 'Damaged', 'Expired', 'Lost', 'Given away'];
export const MAX_NAME = 80;
export const MAX_TEXT = 60;
export const MAX_NOTES = 1000;

/** Three decimals at most, and no -0. */
export function roundQty(n: number): number {
  const r = Math.round(n * 1000) / 1000;
  return Object.is(r, -0) ? 0 : r;
}

/** A typed quantity in either decimal style ("2.5", "2,5", "1,200"); null when it is not one. */
export function parseQty(text: string): number | null {
  let s = String(text ?? '').trim().replace(/\s/g, '');
  if (!s) return null;
  // "1,200" or "1.200,5": the last separator followed by 1 to 3 digits is the decimal one,
  // unless it is a comma followed by exactly three digits with no other separator (a thousands comma).
  if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
  else if (s.includes(',') && s.includes('.')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else s = s.replace(',', '.');
  if (!/^-?\d*\.?\d+$/.test(s) && !/^-?\d+\.$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return roundQty(n);
}

/** "12", "2.5", "1,200" in the phone's style. */
export function formatQty(n: number, locale = 'en-US'): string {
  try {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(roundQty(n));
  } catch {
    return String(roundQty(n));
  }
}

/** The built-in units that read as a plural after any count but 1. each, kg, g, lb, oz, l, ml, m and ft stay as they are. */
export const UNIT_PLURALS: Readonly<Record<string, string>> = { bag: 'bags', box: 'boxes', case: 'cases', pack: 'packs', pair: 'pairs', roll: 'rolls', bottle: 'bottles' };

/**
 * The unit as shown after a count: "1 bag", "6 bags", "0 bags", "1.5 bags".
 * Only the built-in units change; a unit the person typed is shown as typed.
 * The PDF and CSV Unit columns keep the stored, singular unit.
 */
export function unitFor(n: number, unit: string): string {
  const u = unit.trim();
  const plural = Object.prototype.hasOwnProperty.call(UNIT_PLURALS, u) ? UNIT_PLURALS[u] : null;
  return plural && roundQty(n) !== 1 ? plural : u;
}

/** After a cost or price: "each" for each (or no unit), otherwise "per bag", "per kg", a typed unit as typed. */
export function perUnit(unit: string): string {
  const u = unit.trim();
  return !u || u === 'each' ? 'each' : `per ${u}`;
}

/** "12" for each (as "12 each" reads oddly), "6 bags", "1 bag", "2 kg", a typed unit as typed. */
export function qtyWithUnit(n: number, unit: string, locale = 'en-US'): string {
  const u = unit.trim();
  return !u || u === 'each' ? formatQty(n, locale) : `${formatQty(n, locale)} ${unitFor(n, u)}`;
}

export type MoveResult = { ok: true; after: number; delta: number } | { ok: false; why: string };

/**
 * Stock in or out by an amount. The amount is always positive; out can
 * not take more than is on hand (that would be a mistake in what was
 * typed, and a count is the way to fix a wrong quantity).
 */
export function planMove(onHand: number, dir: 'in' | 'out', amount: number | null, unit = '', locale = 'en-US'): MoveResult {
  if (amount == null || !Number.isFinite(amount)) return { ok: false, why: 'Type how many.' };
  const a = roundQty(amount);
  if (a <= 0) return { ok: false, why: 'Type an amount above 0.' };
  if (dir === 'out' && a > roundQty(onHand)) {
    return { ok: false, why: onHand > 0 ? `Only ${qtyWithUnit(onHand, unit, locale)} on hand.` : 'None on hand to take out.' };
  }
  const after = roundQty(dir === 'in' ? onHand + a : onHand - a);
  if (after > MAX_QTY) return { ok: false, why: 'That is more than the app can hold for one item.' };
  return { ok: true, after, delta: dir === 'in' ? a : -a };
}

// ---------- dates of a move (build 2) ----------

/**
 * The earliest time a stock in or out may be dated: not before the item
 * was added, and not before its last count or correction, which set the
 * number outright (a move dated before one would change what was counted).
 */
export function earliestMoveTime(createdAt: number, moves: Pick<Movement, 'kind' | 't'>[]): number {
  let t = createdAt;
  for (const m of moves) if ((m.kind === 'count' || m.kind === 'fix' || m.kind === 'start') && m.t > t) t = m.t;
  return t;
}

/** Midnight at the start of t's day, on the phone's clock. */
function dayStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * The days a stock in or out can be dated: today and up to six days back,
 * none before the day of `earliest`. Each is the same time of day as now,
 * i days back, and never before `earliest` (so on the day the item was
 * added, a move sits after "Started with").
 */
export function moveDays(now: number, earliest: number, max = 7): { back: number; t: number }[] {
  const out: { back: number; t: number }[] = [];
  const first = dayStart(Math.min(earliest, now));
  for (let i = 0; i < max; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    if (dayStart(d.getTime()) < first) break;
    out.push({ back: i, t: Math.min(now, Math.max(d.getTime(), earliest + 1)) });
  }
  return out;
}

/**
 * Build 3: the line under the day choices when the rule above holds them
 * back, so a short row never looks broken. Null when all `max` days are
 * offered. It names what sets the first day: the day the item was added,
 * its last count, or the last time its quantity was corrected.
 */
export function moveDaysNote(now: number, createdAt: number, moves: Pick<Movement, 'kind' | 't'>[], max = 7): string | null {
  const earliest = earliestMoveTime(createdAt, moves);
  const days = moveDays(now, earliest, max);
  if (days.length >= max) return null;
  const last = moves.find((m) => (m.kind === 'count' || m.kind === 'fix') && m.t === earliest && m.t > createdAt);
  const what = !last ? 'this item was added' : last.kind === 'count' ? 'this item was counted' : 'its quantity was corrected';
  if (days.length <= 1) return `Today only, as ${what} today.`;
  return `No days before ${what}.`;
}

/**
 * An item's history in the order things happened: newest first by the day
 * and time of each move, then by when it was entered. Each line's "after"
 * is worked out in that order, ending at the quantity on hand, so the
 * balances read correctly when a move is entered for an earlier day.
 * `moves` may come in any order.
 */
export function historyByTime(moves: Movement[], onHand: number): Movement[] {
  const sorted = moves
    .map((m, i) => ({ m, i }))
    .sort((a, b) => b.m.t - a.m.t || b.m.createdAt - a.m.createdAt || a.i - b.i)
    .map(({ m }) => m);
  let after = roundQty(onHand);
  return sorted.map((m) => {
    const line = { ...m, after };
    after = roundQty(after - m.delta);
    return line;
  });
}

/**
 * Taking out `amount` dated `t`: there must have been that many on hand
 * then, and every balance after it must stay at 0 or above. Null when it
 * is fine, else the reason.
 */
export function backdatedOutWhy(moves: Movement[], onHand: number, t: number, amount: number, unit = '', locale = 'en-US'): string | null {
  const lines = historyByTime(moves, onHand);
  // The new move sorts after every move up to and including t (it is entered last).
  let least = Infinity;
  let atT: number | null = null;
  for (const l of lines) {
    if (l.t > t) least = Math.min(least, l.after);
    else {
      atT = l.after;
      break;
    }
  }
  const then = atT ?? 0;
  const a = roundQty(amount);
  if (a > roundQty(then)) return then > 0 ? `Only ${qtyWithUnit(then, unit, locale)} on hand that day.` : 'None on hand that day.';
  if (least !== Infinity && a > roundQty(least)) return `Later moves leave only ${qtyWithUnit(least, unit, locale)}. Pick a later day.`;
  return null;
}

/** Low when a reorder level is set and the quantity is at or under it. */
export function isLow(item: Pick<Item, 'qty' | 'reorderAt'>): boolean {
  return item.reorderAt != null && roundQty(item.qty) <= roundQty(item.reorderAt);
}

/** Every low item, the emptiest first (how far under its level), then by name. */
export function lowItems<T extends Pick<Item, 'qty' | 'reorderAt' | 'name'>>(items: T[]): T[] {
  return items
    .filter(isLow)
    .sort((a, b) => a.qty - (a.reorderAt ?? 0) - (b.qty - (b.reorderAt ?? 0)) || a.name.localeCompare(b.name));
}

/** "3 items are at or under their reorder level." */
export function lowLine(n: number): string {
  if (n === 0) return 'Nothing is at or under its reorder level.';
  return n === 1 ? '1 item is at or under its reorder level.' : `${n} items are at or under their reorder level.`;
}

/** How many to order to get back above the reorder level: up to the level plus one unit, at least 1. Null when not low. */
export function shortBy(item: Pick<Item, 'qty' | 'reorderAt'>): number | null {
  if (!isLow(item) || item.reorderAt == null) return null;
  return roundQty(Math.max(1, item.reorderAt - item.qty + 1));
}

export interface Totals {
  items: number;
  units: number;
  /** Sum of quantity x cost, in cents, over items with a cost. */
  valueCents: number;
  /** Items with no cost set (left out of the value). */
  noCost: number;
  low: number;
}

/** The numbers at the top of the list. Negative quantities never happen (planMove), but count as 0 here. */
export function totals(items: Pick<Item, 'qty' | 'cost' | 'reorderAt'>[]): Totals {
  let units = 0;
  let value = 0;
  let noCost = 0;
  let low = 0;
  for (const i of items) {
    const q = Math.max(0, i.qty);
    units += q;
    if (i.cost == null) noCost++;
    else value += q * i.cost;
    if (isLow(i)) low++;
  }
  return { items: items.length, units: roundQty(units), valueCents: Math.round(value), noCost, low };
}

/** A name, unit, location or category: one line, trimmed, capped. */
export function cleanText(s: string | null | undefined, max = MAX_TEXT): string {
  return String(s ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Notes keep their line breaks. */
export function cleanNotes(s: string | null | undefined): string {
  return String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, MAX_NOTES);
}

export type ItemCheck = { ok: true } | { ok: false; why: string };

/** What the edit screen checks before saving. */
export function checkItem(i: Pick<Item, 'name' | 'qty' | 'reorderAt' | 'cost' | 'price'>): ItemCheck {
  if (!cleanText(i.name, MAX_NAME)) return { ok: false, why: 'Give the item a name.' };
  if (!Number.isFinite(i.qty) || i.qty < 0) return { ok: false, why: 'The quantity can not be below 0.' };
  if (i.qty > MAX_QTY) return { ok: false, why: 'That quantity is too large.' };
  if (i.reorderAt != null && (!Number.isFinite(i.reorderAt) || i.reorderAt < 0)) return { ok: false, why: 'The reorder level can not be below 0.' };
  if (i.cost != null && i.cost < 0) return { ok: false, why: 'The cost can not be below 0.' };
  if (i.price != null && i.price < 0) return { ok: false, why: 'The price can not be below 0.' };
  return { ok: true };
}

/** The history line for one movement: "+12 Received", "-3 Sold", "Count: -2", "Started with 10". */
export function moveTitle(m: Pick<Movement, 'delta' | 'kind' | 'reason' | 'after'>, unit = '', locale = 'en-US'): string {
  const signed = `${m.delta > 0 ? '+' : m.delta < 0 ? '−' : ''}${formatQty(Math.abs(m.delta), locale)}`;
  if (m.kind === 'start') return `Started with ${qtyWithUnit(m.after, unit, locale)}`;
  if (m.kind === 'count') return `Count ${signed}`;
  if (m.kind === 'fix') return `Corrected ${signed}`;
  return m.reason ? `${signed} ${m.reason}` : `${signed} ${m.kind === 'in' ? 'In' : 'Out'}`;
}

/** Distinct non-empty values (locations, categories) in A to Z order, case kept from the first seen. */
export function distinct(values: string[]): string[] {
  const seen = new Map<string, string>();
  for (const v of values) {
    const t = cleanText(v);
    if (t && !seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** A short random id (no crypto module in Hermes needed). */
export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}
