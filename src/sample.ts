/**
 * The bundled sample items: a small shop's back room and counter, so the
 * app can be tried (and reviewed) without typing ten items first. Made-up
 * names and numbers, no brands. Four carry the codes on the scan test
 * sheet (store/scan-test), so scanning that sheet finds them. They are
 * marked as samples and leave in one step (Settings, Remove sample items).
 * Pure, checked by `npm test`.
 */
import type { Item, Movement } from './stock.ts';

const DAY = 86_400_000;

interface Seed {
  name: string;
  qty: number;
  unit: string;
  code?: string;
  location: string;
  category: string;
  cost?: number;
  price?: number;
  reorderAt?: number;
  notes?: string;
  /** Past movements, oldest first: [days ago, delta, reason]. The start is worked out from them. */
  moves?: [number, number, string][];
}

export const SAMPLE: Seed[] = [
  { name: 'Coffee beans, house blend', qty: 6, unit: 'bag', location: 'Back room', category: 'Coffee', cost: 1850, price: 2400, reorderAt: 4, notes: '1 kg bags. Order on Mondays.', moves: [[9, 10, 'Received'], [6, -2, 'Used'], [3, -1, 'Used'], [1, -1, 'Sold']] },
  { name: 'Paper cups 12 oz', qty: 340, unit: 'each', code: 'SKU-00417', location: 'Back room', category: 'Packaging', cost: 9, reorderAt: 200, moves: [[8, 500, 'Received'], [4, -160, 'Used']] },
  { name: 'Lids 12 oz', qty: 150, unit: 'each', location: 'Back room', category: 'Packaging', cost: 5, reorderAt: 200, moves: [[8, 400, 'Received'], [4, -250, 'Used']] },
  { name: 'Oat milk 1 l', qty: 8, unit: 'bottle', location: 'Fridge', category: 'Milk', cost: 210, reorderAt: 10, moves: [[5, 24, 'Received'], [2, -16, 'Used']] },
  { name: 'Gel pens, black', qty: 24, unit: 'each', code: '4006381333931', location: 'Front counter', category: 'Stationery', cost: 80, price: 150, reorderAt: 10 },
  { name: 'Spearmint gum', qty: 18, unit: 'pack', code: '036000291452', location: 'Front counter', category: 'Snacks', cost: 45, price: 125, reorderAt: 12, moves: [[7, 30, 'Received'], [3, -12, 'Sold']] },
  { name: 'Receipt rolls', qty: 3, unit: 'roll', code: 'BIN-A3-0042', location: 'Front counter', category: 'Supplies', cost: 120, reorderAt: 5 },
  { name: 'Hand soap refill', qty: 4, unit: 'bottle', location: 'Storeroom', category: 'Cleaning', cost: 350, reorderAt: 2 },
  { name: 'Shipping boxes, small', qty: 40, unit: 'box', location: 'Storeroom', category: 'Packaging', cost: 60, reorderAt: 25 },
  { name: 'Tote bags', qty: 12, unit: 'each', location: 'Front counter', category: 'Shop', cost: 300, price: 1200, reorderAt: 5 },
];

/** The sample items and their history, dated back from `now`, with ids from `id()`. */
export function sampleItems(now: number, id: () => string): { items: Item[]; moves: Movement[] } {
  const items: Item[] = [];
  const moves: Movement[] = [];
  SAMPLE.forEach((s, n) => {
    const itemId = id();
    const past = s.moves ?? [];
    const start = past.reduce((q, [, d]) => q - d, s.qty);
    const startT = now - (past.length ? past[0][0] + 1 : 10) * DAY - n * 60_000;
    let q = start;
    if (start > 0 || past.length === 0) moves.push({ id: id(), itemId, t: startT, delta: start, kind: 'start', reason: '', after: start, countId: null, createdAt: startT });
    for (const [ago, delta, reason] of past) {
      q += delta;
      const t = now - ago * DAY - n * 60_000;
      moves.push({ id: id(), itemId, t, delta, kind: delta > 0 ? 'in' : 'out', reason, after: q, countId: null, createdAt: t });
    }
    const last = past.length ? now - past[past.length - 1][0] * DAY : startT;
    items.push({
      id: itemId,
      name: s.name,
      qty: s.qty,
      unit: s.unit,
      photo: null,
      code: s.code ?? null,
      location: s.location,
      category: s.category,
      cost: s.cost ?? null,
      price: s.price ?? null,
      reorderAt: s.reorderAt ?? null,
      notes: s.notes ?? '',
      sample: true,
      createdAt: startT,
      updatedAt: last,
    });
  });
  return { items, moves };
}
