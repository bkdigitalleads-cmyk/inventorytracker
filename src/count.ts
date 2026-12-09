/**
 * Count mode, as pure functions checked by `npm test`.
 *
 * A count covers one location, or everything. Its lines start empty
 * (nothing counted yet); the person walks the shelves and enters what is
 * there. A difference is the counted number minus what the app says is on
 * hand now, so stock that moved during the count is not counted twice.
 * Apply sets every counted item to its counted number in one step, as
 * "count" movements, and keeps the count as a dated record. Lines left
 * empty are not touched.
 */
import { roundQty, type Item } from './stock.ts';

export interface CountLine {
  itemId: string;
  /** Kept on the line so a record still reads after the item is renamed or deleted. */
  name: string;
  unit: string;
  code: string | null;
  location: string;
  /** Per unit, in cents, when the count was applied. */
  cost: number | null;
  /** What the app said was on hand when applied (for an open count, filled on apply). */
  expected: number | null;
  /** What was counted; null until entered. */
  counted: number | null;
}

export interface Count {
  id: string;
  /** '' for everything. */
  location: string;
  startedAt: number;
  appliedAt: number | null;
  lines: CountLine[];
}

/** Everything, or one location (matched without regard to case). */
export function itemsForCount<T extends Pick<Item, 'location' | 'name'>>(items: T[], location: string): T[] {
  const loc = location.trim().toLowerCase();
  return items.filter((i) => !loc || i.location.trim().toLowerCase() === loc).sort((a, b) => a.name.localeCompare(b.name));
}

/** The lines of a new count, nothing counted yet. */
export function startLines(items: Item[], location: string): CountLine[] {
  return itemsForCount(items, location).map((i) => ({
    itemId: i.id,
    name: i.name,
    unit: i.unit,
    code: i.code,
    location: i.location,
    cost: i.cost,
    expected: null,
    counted: null,
  }));
}

export interface LineDiff {
  line: CountLine;
  /** On hand now (or as applied, for a record). Null when the item was deleted. */
  onHand: number | null;
  /** counted - onHand; null while not counted or the item is gone. */
  diff: number | null;
}

/** Each line with its difference against what is on hand now. */
export function diffs(lines: CountLine[], onHandById: Map<string, number>, applied = false): LineDiff[] {
  return lines.map((line) => {
    const onHand = applied ? line.expected : onHandById.get(line.itemId) ?? null;
    const diff = line.counted == null || onHand == null ? null : roundQty(line.counted - onHand);
    return { line, onHand, diff };
  });
}

export interface CountSummary {
  lines: number;
  counted: number;
  /** Counted lines whose number differs from on hand. */
  differences: number;
  /** Units over (+) and short (-), summed. */
  over: number;
  short: number;
  /** Difference x cost, in cents, over counted lines with a cost. */
  valueCents: number;
}

export function summarize(d: LineDiff[]): CountSummary {
  let counted = 0;
  let differences = 0;
  let over = 0;
  let short = 0;
  let value = 0;
  for (const x of d) {
    if (x.line.counted == null) continue;
    counted++;
    if (x.diff == null || x.diff === 0) continue;
    differences++;
    if (x.diff > 0) over += x.diff;
    else short += x.diff;
    if (x.line.cost != null) value += x.diff * x.line.cost;
  }
  return { lines: d.length, counted, differences, over: roundQty(over), short: roundQty(short), valueCents: Math.round(value) };
}

/** "12 of 30 counted, 2 differences." */
export function progressLine(s: CountSummary): string {
  const diffs = s.differences === 1 ? '1 difference' : `${s.differences} differences`;
  return `${s.counted} of ${s.lines} counted, ${diffs}.`;
}

export interface ApplyStep {
  itemId: string;
  /** What was on hand at apply. */
  expected: number;
  /** The new quantity. */
  after: number;
  delta: number;
}

/**
 * What Apply does: one step per counted line whose item still exists,
 * with the quantity on hand at that moment. Steps with no difference are
 * kept (they are recorded on the count as checked) but move nothing.
 */
export function applyPlan(lines: CountLine[], onHandById: Map<string, number>): ApplyStep[] {
  const out: ApplyStep[] = [];
  for (const l of lines) {
    if (l.counted == null) continue;
    const onHand = onHandById.get(l.itemId);
    if (onHand == null) continue;
    const after = roundQty(Math.max(0, l.counted));
    out.push({ itemId: l.itemId, expected: roundQty(onHand), after, delta: roundQty(after - onHand) });
  }
  return out;
}

/** The lines as they are kept on the applied record: expected filled in, uncounted lines dropped. */
export function recordLines(lines: CountLine[], plan: ApplyStep[]): CountLine[] {
  const byId = new Map(plan.map((p) => [p.itemId, p]));
  return lines.filter((l) => byId.has(l.itemId)).map((l) => ({ ...l, expected: byId.get(l.itemId)!.expected }));
}

/** "Count, all locations" or "Count, Back room". */
export function countTitle(location: string): string {
  return location.trim() ? `Count, ${location.trim()}` : 'Count, all locations';
}

/** A line's counted number nudged by + or - (never under 0). An empty line starts from 0. */
export function nudge(counted: number | null, by: number): number {
  return roundQty(Math.max(0, (counted ?? 0) + by));
}
