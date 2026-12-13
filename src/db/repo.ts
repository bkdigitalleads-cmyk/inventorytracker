/**
 * Reading and writing the database through the Db interface. No native
 * imports: the app passes expo-sqlite, the tests pass node:sqlite, and the
 * same SQL runs on both.
 *
 * Every change to a quantity goes through here with its movement in the
 * same transaction, so an item's quantity is always the last movement's
 * "after".
 */
import type { Db } from './schema.ts';
import { codeKey, cleanCode } from '../barcode.ts';
import { backdatedOutWhy, cleanNotes, cleanText, earliestMoveTime, historyByTime, MAX_NAME, newId, planMove, roundQty, type Item, type MoveKind, type Movement } from '../stock.ts';
import { applyPlan, recordLines, type Count, type CountLine } from '../count.ts';

// ---------- key/value ----------

export async function kvGet(db: Db, key: string): Promise<string | null> {
  const r = await db.get<{ value: string }>('SELECT value FROM kv WHERE key = ?', [key]);
  return r ? r.value : null;
}

export async function kvSet(db: Db, key: string, value: string): Promise<void> {
  await db.run('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
}

export async function kvDelete(db: Db, key: string): Promise<void> {
  await db.run('DELETE FROM kv WHERE key = ?', [key]);
}

/** A counter in kv (PDFs made, for the free plan's first one). */
export async function kvBump(db: Db, key: string): Promise<number> {
  const n = Number((await kvGet(db, key)) ?? '0');
  const next = (Number.isFinite(n) ? n : 0) + 1;
  await kvSet(db, key, String(next));
  return next;
}

// ---------- items ----------

interface ItemRow {
  id: string;
  name: string;
  qty: number;
  unit: string;
  photo: string | null;
  code: string | null;
  location: string;
  category: string;
  cost: number | null;
  price: number | null;
  reorder_at: number | null;
  notes: string;
  sample: number;
  created_at: number;
  updated_at: number;
}

const num = (v: unknown): number | null => (v == null ? null : Number(v));

function toItem(r: ItemRow): Item {
  return {
    id: r.id,
    name: r.name,
    qty: roundQty(Number(r.qty)),
    unit: r.unit || 'each',
    photo: r.photo ?? null,
    code: r.code ?? null,
    location: r.location ?? '',
    category: r.category ?? '',
    cost: num(r.cost),
    price: num(r.price),
    reorderAt: num(r.reorder_at),
    notes: r.notes ?? '',
    sample: Number(r.sample) === 1,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  };
}

export async function listItems(db: Db): Promise<Item[]> {
  const rows = await db.all<ItemRow>('SELECT * FROM items ORDER BY name COLLATE NOCASE');
  return rows.map(toItem);
}

export async function getItem(db: Db, id: string): Promise<Item | null> {
  const r = await db.get<ItemRow>('SELECT * FROM items WHERE id = ?', [id]);
  return r ? toItem(r) : null;
}

export async function countItems(db: Db): Promise<number> {
  const r = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items');
  return Number(r?.n ?? 0);
}

/** The items whose code is this code (UPC-A and EAN-13 forms match). */
export async function findByCode(db: Db, code: string): Promise<Item[]> {
  const key = codeKey(code);
  if (!key) return [];
  const rows = await db.all<ItemRow>('SELECT * FROM items WHERE code_key = ? ORDER BY name COLLATE NOCASE', [key]);
  return rows.map(toItem);
}

function cleanItem(i: Item): Item {
  return {
    ...i,
    name: cleanText(i.name, MAX_NAME),
    unit: cleanText(i.unit) || 'each',
    code: cleanCode(i.code),
    location: cleanText(i.location),
    category: cleanText(i.category),
    notes: cleanNotes(i.notes),
    qty: roundQty(i.qty),
    reorderAt: i.reorderAt == null ? null : roundQty(i.reorderAt),
    cost: i.cost == null ? null : Math.round(i.cost),
    price: i.price == null ? null : Math.round(i.price),
  };
}

async function writeItem(db: Db, i: Item): Promise<void> {
  await db.run(
    `INSERT INTO items (id, name, qty, unit, photo, code, code_key, location, category, cost, price, reorder_at, notes, sample, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, qty = excluded.qty, unit = excluded.unit, photo = excluded.photo, code = excluded.code,
       code_key = excluded.code_key, location = excluded.location, category = excluded.category, cost = excluded.cost, price = excluded.price,
       reorder_at = excluded.reorder_at, notes = excluded.notes, sample = excluded.sample, updated_at = excluded.updated_at`,
    [i.id, i.name, i.qty, i.unit, i.photo, i.code, codeKey(i.code), i.location, i.category, i.cost, i.price, i.reorderAt, i.notes, i.sample ? 1 : 0, i.createdAt, i.updatedAt]
  );
}

async function writeMove(db: Db, m: Movement): Promise<void> {
  await db.run('INSERT INTO movements (id, item_id, t, delta, kind, reason, after, count_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    m.id,
    m.itemId,
    Math.round(m.t),
    roundQty(m.delta),
    m.kind,
    cleanText(m.reason),
    roundQty(m.after),
    m.countId,
    m.createdAt,
  ]);
}

/**
 * Saves an item. A new one gets a "start" movement with its quantity; an
 * edit that changes the quantity gets a "fix" movement for the difference,
 * so the history always adds up.
 */
export async function saveItem(db: Db, input: Item, now: number): Promise<Item> {
  const item = cleanItem({ ...input, updatedAt: now });
  if (!item.name) throw new Error('An item needs a name.');
  await db.tx(async () => {
    const before = await db.get<{ qty: number }>('SELECT qty FROM items WHERE id = ?', [item.id]);
    await writeItem(db, item);
    if (before == null) {
      await writeMove(db, { id: newId(), itemId: item.id, t: now, delta: item.qty, kind: 'start', reason: '', after: item.qty, countId: null, createdAt: now });
    } else if (roundQty(Number(before.qty)) !== item.qty) {
      await writeMove(db, { id: newId(), itemId: item.id, t: now, delta: roundQty(item.qty - Number(before.qty)), kind: 'fix', reason: '', after: item.qty, countId: null, createdAt: now });
    }
  });
  return item;
}

/** Deletes an item and its history. Counts already kept still read (their lines carry the name). */
export async function deleteItem(db: Db, id: string): Promise<void> {
  await db.tx(async () => {
    await db.run('DELETE FROM movements WHERE item_id = ?', [id]);
    await db.run('DELETE FROM items WHERE id = ?', [id]);
  });
}

export type StockMove = { ok: true; item: Item; move: Movement } | { ok: false; why: string };

/** Stock in or out, dated, with an optional reason. Refuses taking out more than is on hand. */
export async function moveStock(db: Db, opts: { itemId: string; dir: 'in' | 'out'; amount: number | null; t: number; reason: string; now: number }): Promise<StockMove> {
  let result: StockMove = { ok: false, why: 'That item is gone.' };
  await db.tx(async () => {
    const item = await getItem(db, opts.itemId);
    if (!item) return;
    const plan = planMove(item.qty, opts.dir, opts.amount, item.unit);
    if (!plan.ok) {
      result = plan;
      return;
    }
    // Dated before other moves (build 2): never before the item was added or its last count, and never leaving a day below 0.
    const moves = (await db.all<MoveRow>('SELECT * FROM movements WHERE item_id = ?', [item.id])).map(toMove);
    const t = Math.min(opts.now, Math.max(opts.t, earliestMoveTime(item.createdAt, moves) + 1));
    if (opts.dir === 'out') {
      const why = backdatedOutWhy(moves, item.qty, t, -plan.delta, item.unit);
      if (why) {
        result = { ok: false, why };
        return;
      }
    }
    const move: Movement = { id: newId(), itemId: item.id, t, delta: plan.delta, kind: opts.dir as MoveKind, reason: cleanText(opts.reason), after: plan.after, countId: null, createdAt: opts.now };
    await db.run('UPDATE items SET qty = ?, updated_at = ? WHERE id = ?', [plan.after, opts.now, item.id]);
    await writeMove(db, move);
    result = { ok: true, item: { ...item, qty: plan.after, updatedAt: opts.now }, move };
  });
  return result;
}

interface MoveRow {
  id: string;
  item_id: string;
  t: number;
  delta: number;
  kind: string;
  reason: string;
  after: number;
  count_id: string | null;
  created_at: number;
}

function toMove(r: MoveRow): Movement {
  const kind = (['in', 'out', 'count', 'start', 'fix'].includes(r.kind) ? r.kind : 'fix') as MoveKind;
  return { id: r.id, itemId: r.item_id, t: Number(r.t), delta: roundQty(Number(r.delta)), kind, reason: r.reason ?? '', after: roundQty(Number(r.after)), countId: r.count_id ?? null, createdAt: Number(r.created_at) };
}

/**
 * An item's history in the order things happened (build 2): newest first
 * by the day and time picked for each move, then by when it was entered.
 * Each line's "after" is worked out in that order from the quantity on
 * hand (src/stock.ts `historyByTime`), so a delivery entered a day late
 * sits on its own day and every balance still follows from the one below.
 * (Build 1 listed entry order with the balance stored at entry, so a move
 * dated Yesterday sat above Today's "Started with".)
 */
export async function history(db: Db, itemId: string): Promise<Movement[]> {
  const item = await getItem(db, itemId);
  const rows = await db.all<MoveRow>('SELECT * FROM movements WHERE item_id = ? ORDER BY created_at DESC, rowid DESC', [itemId]);
  return historyByTime(rows.map(toMove), item?.qty ?? 0);
}

// ---------- counts ----------

interface CountRow {
  id: string;
  location: string;
  started_at: number;
  applied_at: number | null;
  lines: string;
}

function toCount(r: CountRow): Count {
  let lines: CountLine[] = [];
  try {
    const v = JSON.parse(r.lines);
    if (Array.isArray(v)) lines = v.filter((l) => l && typeof l.itemId === 'string');
  } catch {
    lines = [];
  }
  return { id: r.id, location: r.location ?? '', startedAt: Number(r.started_at), appliedAt: num(r.applied_at), lines };
}

/** Every count, the open one first, then newest first. */
export async function listCounts(db: Db): Promise<Count[]> {
  const rows = await db.all<CountRow>('SELECT * FROM counts ORDER BY applied_at IS NOT NULL, COALESCE(applied_at, started_at) DESC');
  return rows.map(toCount);
}

export async function getCount(db: Db, id: string): Promise<Count | null> {
  const r = await db.get<CountRow>('SELECT * FROM counts WHERE id = ?', [id]);
  return r ? toCount(r) : null;
}

export async function appliedCounts(db: Db): Promise<number> {
  const r = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM counts WHERE applied_at IS NOT NULL');
  return Number(r?.n ?? 0);
}

/** The count in progress, if any. There is at most one. */
export async function openCount(db: Db): Promise<Count | null> {
  const r = await db.get<CountRow>('SELECT * FROM counts WHERE applied_at IS NULL ORDER BY started_at DESC LIMIT 1');
  return r ? toCount(r) : null;
}

export async function saveCount(db: Db, c: Count): Promise<void> {
  await db.run(
    'INSERT INTO counts (id, location, started_at, applied_at, lines) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET location = excluded.location, applied_at = excluded.applied_at, lines = excluded.lines',
    [c.id, c.location, c.startedAt, c.appliedAt, JSON.stringify(c.lines)]
  );
}

/** Throws away an open count. Applied counts are records and are not deleted here. */
export async function discardCount(db: Db, id: string): Promise<void> {
  await db.run('DELETE FROM counts WHERE id = ? AND applied_at IS NULL', [id]);
}

/**
 * Applies a count in one step: every counted item is set to its counted
 * number with a "count" movement, against what is on hand right now, and
 * the count is kept as a dated record. All of it lands, or none of it.
 */
export async function applyCount(db: Db, id: string, now: number): Promise<{ changed: number; checked: number } | null> {
  let out: { changed: number; checked: number } | null = null;
  await db.tx(async () => {
    const c = await getCount(db, id);
    if (!c || c.appliedAt != null) return;
    const ids = c.lines.filter((l) => l.counted != null).map((l) => l.itemId);
    const onHand = new Map<string, number>();
    for (const itemId of ids) {
      const r = await db.get<{ qty: number }>('SELECT qty FROM items WHERE id = ?', [itemId]);
      if (r) onHand.set(itemId, roundQty(Number(r.qty)));
    }
    const plan = applyPlan(c.lines, onHand);
    let changed = 0;
    for (const step of plan) {
      if (step.delta === 0) continue;
      changed++;
      await db.run('UPDATE items SET qty = ?, updated_at = ? WHERE id = ?', [step.after, now, step.itemId]);
      await writeMove(db, { id: newId(), itemId: step.itemId, t: now, delta: step.delta, kind: 'count', reason: '', after: step.after, countId: c.id, createdAt: now });
    }
    await saveCount(db, { ...c, appliedAt: now, lines: recordLines(c.lines, plan) });
    out = { changed, checked: plan.length };
  });
  return out;
}

// ---------- samples and test tools ----------

export async function addItemsWithMoves(db: Db, items: Item[], moves: Movement[]): Promise<void> {
  await db.tx(async () => {
    for (const i of items) await writeItem(db, cleanItem(i));
    for (const m of moves) await writeMove(db, m);
  });
}

export async function removeSamples(db: Db): Promise<number> {
  const rows = await db.all<{ id: string }>('SELECT id FROM items WHERE sample = 1');
  await db.tx(async () => {
    for (const r of rows) {
      await db.run('DELETE FROM movements WHERE item_id = ?', [r.id]);
      await db.run('DELETE FROM items WHERE id = ?', [r.id]);
    }
  });
  return rows.length;
}

export async function hasSamples(db: Db): Promise<boolean> {
  const r = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items WHERE sample = 1');
  return Number(r?.n ?? 0) > 0;
}

/** Test builds only: every item, movement and count. Settings stay. */
export async function clearStock(db: Db): Promise<void> {
  await db.tx(async () => {
    await db.run('DELETE FROM movements');
    await db.run('DELETE FROM items');
    await db.run('DELETE FROM counts');
  });
}
