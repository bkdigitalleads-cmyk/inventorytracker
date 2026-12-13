// The database on Node's SQLite (the same migrations and SQL the app runs
// on expo-sqlite) and the PDF stock sheets, written by pdf-lib and read
// back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PDFDocument } from 'pdf-lib';

const Sch = await import('../src/db/schema.ts');
const repo = await import('../src/db/repo.ts');
const C = await import('../src/count.ts');
const L = await import('../src/pdf/layout.ts');
const F = await import('../src/pdf/fonts.ts');
const W = await import('../src/pdf/pdf.ts');
const SM = await import('../src/sample.ts');

const ROOT = new URL('..', import.meta.url).pathname;
const T0 = new Date(2026, 11, 9, 9, 41).getTime();

function nodeDb(file = ':memory:') {
  const sq = new DatabaseSync(file);
  return {
    sq,
    exec: async (sql) => sq.exec(sql),
    run: async (sql, params = []) => {
      sq.prepare(sql).run(...params);
    },
    all: async (sql, params = []) => sq.prepare(sql).all(...params),
    get: async (sql, params = []) => sq.prepare(sql).get(...params) ?? null,
    tx: async (fn) => {
      sq.exec('BEGIN');
      try {
        await fn();
        sq.exec('COMMIT');
      } catch (e) {
        sq.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

async function freshDb() {
  const db = nodeDb();
  await Sch.migrate(db);
  return db;
}

let n = 0;
const newItem = (over = {}) => ({ id: `i${++n}`, name: 'Paper cups', qty: 10, unit: 'each', photo: null, code: null, location: '', category: '', cost: null, price: null, reorderAt: null, notes: '', sample: false, createdAt: T0, updatedAt: T0, ...over });

test('database: two migrations; an item saved with its start movement; an edit that changes the quantity is recorded as a correction', async () => {
  const db = await freshDb();
  assert.equal(Sch.MIGRATIONS.length, 2);
  assert.equal((await db.get('PRAGMA user_version')).user_version, 2);
  const it = await repo.saveItem(db, newItem({ name: '  Paper   cups ', qty: 12, code: ' 036000291452 ' }), T0);
  assert.equal(it.name, 'Paper cups');
  assert.equal(it.code, '036000291452');
  let h = await repo.history(db, it.id);
  assert.deepEqual(h.map((m) => [m.kind, m.delta, m.after]), [['start', 12, 12]]);
  await repo.saveItem(db, { ...it, qty: 15 }, T0 + 1000);
  h = await repo.history(db, it.id);
  assert.deepEqual(h.map((m) => [m.kind, m.delta, m.after]), [['fix', 3, 15], ['start', 12, 12]]);
  await repo.saveItem(db, { ...it, qty: 15, notes: 'x' }, T0 + 2000);
  assert.equal((await repo.history(db, it.id)).length, 2, 'an edit that keeps the quantity adds no movement');
  await assert.rejects(repo.saveItem(db, newItem({ name: '   ' }), T0));
});

test('database: stock in and out with a date and a reason, kept as history; out never past what is on hand', async () => {
  const db = await freshDb();
  const it = await repo.saveItem(db, newItem({ qty: 10, unit: 'box', createdAt: T0 - 3 * 86_400_000 }), T0 - 3 * 86_400_000);
  const yesterday = T0 - 86_400_000;
  const r1 = await repo.moveStock(db, { itemId: it.id, dir: 'in', amount: 24, t: yesterday, reason: 'Received', now: T0 });
  assert.equal(r1.ok, true);
  assert.equal(r1.item.qty, 34);
  const r2 = await repo.moveStock(db, { itemId: it.id, dir: 'out', amount: 4, t: T0, reason: '', now: T0 });
  assert.equal(r2.item.qty, 30);
  const r3 = await repo.moveStock(db, { itemId: it.id, dir: 'out', amount: 31, t: T0, reason: 'Sold', now: T0 });
  assert.deepEqual(r3, { ok: false, why: 'Only 30 boxes on hand.' });
  assert.equal((await repo.getItem(db, it.id)).qty, 30, 'a refused move changes nothing');
  const h = await repo.history(db, it.id);
  assert.deepEqual(h.map((m) => [m.kind, m.delta, m.reason, m.after]), [['out', -4, '', 30], ['in', 24, 'Received', 34], ['start', 10, '', 10]]);
  assert.equal(h[1].t, yesterday, 'the date the person picked');
  assert.equal((await repo.moveStock(db, { itemId: 'nope', dir: 'in', amount: 1, t: T0, reason: '', now: T0 })).ok, false);
});

test('database, build 2: Brian\'s case. Added today with 300, 7 out dated Yesterday: the move sits after "Started with" on the added day, and the balances read 300, then 293', async () => {
  const db = await freshDb();
  const added = T0 - 2 * 3_600_000;
  const it = await repo.saveItem(db, newItem({ name: 'Water', qty: 300, unit: 'bottle', createdAt: added }), added);
  const r = await repo.moveStock(db, { itemId: it.id, dir: 'out', amount: 7, t: T0 - 86_400_000, reason: 'Used', now: T0 });
  assert.equal(r.ok, true);
  assert.equal(r.move.t, added + 1, 'never before the item was added');
  const h = await repo.history(db, it.id);
  assert.deepEqual(h.map((m) => [m.kind, m.delta, m.after]), [['out', -7, 293], ['start', 300, 300]]);
});

test('database, build 2: history follows the day of each move, not the order typed; every balance follows from the one below; a back-dated out never leaves a day below 0', async () => {
  const db = await freshDb();
  const D = 86_400_000;
  const it = await repo.saveItem(db, newItem({ qty: 5, unit: 'box', createdAt: T0 - 5 * D }), T0 - 5 * D);
  // Typed today, in this order: 10 in today, then 3 out dated 3 days ago, then 20 in dated yesterday.
  await repo.moveStock(db, { itemId: it.id, dir: 'in', amount: 10, t: T0, reason: 'Received', now: T0 });
  await repo.moveStock(db, { itemId: it.id, dir: 'out', amount: 3, t: T0 - 3 * D, reason: 'Sold', now: T0 + 1 });
  await repo.moveStock(db, { itemId: it.id, dir: 'in', amount: 20, t: T0 - D, reason: 'Received', now: T0 + 2 });
  const h = await repo.history(db, it.id);
  assert.deepEqual(h.map((m) => [m.kind, m.delta, m.after]), [['in', 10, 32], ['in', 20, 22], ['out', -3, 2], ['start', 5, 5]]);
  for (let i = 0; i + 1 < h.length; i++) assert.equal(h[i].after, h[i + 1].after + h[i].delta);
  assert.equal(h[0].after, (await repo.getItem(db, it.id)).qty, 'the top line is what is on hand');
  // 32 on hand now. Four days back there were 5, but the 3 sold after leave 2, so 4 out dated then is refused; so is 6; dated today it is fine.
  const r = await repo.moveStock(db, { itemId: it.id, dir: 'out', amount: 4, t: T0 - 4 * D, reason: '', now: T0 + 3 });
  assert.deepEqual(r, { ok: false, why: 'Later moves leave only 2 boxes. Pick a later day.' });
  assert.deepEqual(await repo.moveStock(db, { itemId: it.id, dir: 'out', amount: 6, t: T0 - 4 * D, reason: '', now: T0 + 3 }), { ok: false, why: 'Only 5 boxes on hand that day.' });
  const r2 = await repo.moveStock(db, { itemId: it.id, dir: 'out', amount: 4, t: T0 - 2 * D, reason: '', now: T0 + 3 });
  assert.deepEqual(r2, { ok: false, why: 'Only 2 boxes on hand that day.' });
  assert.equal((await repo.moveStock(db, { itemId: it.id, dir: 'out', amount: 4, t: T0 + 3, reason: '', now: T0 + 3 })).ok, true);
});

test('database, build 2: a build 1 database with a move dated before its item was added is fixed by migration 2; nothing else changes', async () => {
  const db = nodeDb();
  await db.exec(Sch.MIGRATIONS[0]);
  await db.exec('PRAGMA user_version = 1');
  const added = T0 - 3_600_000;
  const it = await repo.saveItem(db, newItem({ qty: 300, createdAt: added }), added);
  const other = await repo.saveItem(db, newItem({ name: 'Other', qty: 4, createdAt: T0 - 9 * 86_400_000 }), T0 - 9 * 86_400_000);
  // As build 1 wrote them: 7 out dated yesterday on an item added today, and a fine back-dated move on an older item.
  await db.run("INSERT INTO movements (id, item_id, t, delta, kind, reason, after, count_id, created_at) VALUES ('m1', ?, ?, -7, 'out', 'Used', 293, NULL, ?)", [it.id, T0 - 86_400_000, T0]);
  await db.run("UPDATE items SET qty = 293 WHERE id = ?", [it.id]);
  await db.run("INSERT INTO movements (id, item_id, t, delta, kind, reason, after, count_id, created_at) VALUES ('m2', ?, ?, 2, 'in', '', 6, NULL, ?)", [other.id, T0 - 2 * 86_400_000, T0]);
  await db.run("UPDATE items SET qty = 6 WHERE id = ?", [other.id]);
  assert.equal(await Sch.migrate(db), 2);
  assert.equal((await db.get("SELECT t FROM movements WHERE id = 'm1'")).t, added + 1);
  assert.equal((await db.get("SELECT t FROM movements WHERE id = 'm2'")).t, T0 - 2 * 86_400_000, 'a move after its item was added keeps its date');
  assert.deepEqual((await repo.history(db, it.id)).map((m) => [m.kind, m.after]), [['out', 293], ['start', 300]]);
  assert.deepEqual((await repo.history(db, other.id)).map((m) => [m.kind, m.after]), [['in', 6], ['start', 4]]);
});

test('database: find by code matches UPC-A and EAN-13 forms and typed SKUs', async () => {
  const db = await freshDb();
  const a = await repo.saveItem(db, newItem({ name: 'Gum', code: '036000291452' }), T0);
  await repo.saveItem(db, newItem({ name: 'Tape', code: 'sku-9' }), T0);
  assert.deepEqual((await repo.findByCode(db, '0036000291452')).map((i) => i.id), [a.id]);
  assert.deepEqual((await repo.findByCode(db, 'SKU-9')).map((i) => i.name), ['Tape']);
  assert.deepEqual(await repo.findByCode(db, '4006381333931'), []);
  // The 12 digits the camera hands over for a UPC-A find it too.
  assert.deepEqual((await repo.findByCode(db, '036000291452')).map((i) => i.id), [a.id]);
  // Two items with one code are both found (the scan sheet asks which one).
  await repo.saveItem(db, newItem({ name: 'Gum, mint', code: '0036000291452' }), T0);
  assert.deepEqual((await repo.findByCode(db, '036000291452')).map((i) => i.name).sort(), ['Gum', 'Gum, mint']);
});

test('database: a count is started, entered, applied in one step, and kept as a dated record', async () => {
  const db = await freshDb();
  const cups = await repo.saveItem(db, newItem({ name: 'Cups', qty: 10, location: 'Back room', cost: 9 }), T0);
  const lids = await repo.saveItem(db, newItem({ name: 'Lids', qty: 5, location: 'Back room' }), T0);
  const pens = await repo.saveItem(db, newItem({ name: 'Pens', qty: 7, location: 'Front' }), T0);
  const items = await repo.listItems(db);
  const count = { id: 'c1', location: 'Back room', startedAt: T0, appliedAt: null, lines: C.startLines(items, 'Back room') };
  await repo.saveCount(db, count);
  assert.equal((await repo.openCount(db)).id, 'c1');
  count.lines.find((l) => l.itemId === cups.id).counted = 8;
  count.lines.find((l) => l.itemId === lids.id).counted = 6;
  await repo.saveCount(db, count);
  // Two sold while the count was open: the difference is against on hand at apply.
  await repo.moveStock(db, { itemId: cups.id, dir: 'out', amount: 2, t: T0, reason: 'Sold', now: T0 });
  const res = await repo.applyCount(db, 'c1', T0 + 60_000);
  assert.deepEqual(res, { changed: 1, checked: 2 });
  assert.equal((await repo.getItem(db, cups.id)).qty, 8);
  assert.equal((await repo.getItem(db, lids.id)).qty, 6);
  assert.equal((await repo.getItem(db, pens.id)).qty, 7, 'not in this count');
  const lidsHistory = await repo.history(db, lids.id);
  assert.deepEqual([lidsHistory[0].kind, lidsHistory[0].delta, lidsHistory[0].countId], ['count', 1, 'c1']);
  const kept = await repo.getCount(db, 'c1');
  assert.equal(kept.appliedAt, T0 + 60_000);
  assert.deepEqual(kept.lines.map((l) => [l.name, l.expected, l.counted]), [['Cups', 8, 8], ['Lids', 5, 6]]);
  assert.equal(await repo.openCount(db), null);
  assert.equal(await repo.appliedCounts(db), 1);
  assert.equal(await repo.applyCount(db, 'c1', T0), null, 'a record is applied once');
  await repo.discardCount(db, 'c1');
  assert.ok(await repo.getCount(db, 'c1'), 'a kept record is never thrown away by discard');
});

test('database: a deleted item leaves counts readable; samples come and go in one step; a reopened file keeps everything', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'inv-'));
  const file = join(dir, 'inventory.db');
  let db = nodeDb(file);
  await Sch.migrate(db);
  let k = 0;
  const { items, moves } = SM.sampleItems(T0, () => `s${++k}`);
  await repo.addItemsWithMoves(db, items, moves);
  const mine = await repo.saveItem(db, newItem({ name: 'Mine' }), T0);
  assert.equal(await repo.countItems(db), 11);
  assert.equal(await repo.hasSamples(db), true);
  await repo.kvSet(db, 'business', 'Corner Shop');
  await repo.kvBump(db, 'pdfs');
  db.sq.close();
  db = nodeDb(file);
  await Sch.migrate(db);
  assert.equal(await repo.kvGet(db, 'business'), 'Corner Shop');
  assert.equal(await repo.kvBump(db, 'pdfs'), 2);
  assert.equal(await repo.removeSamples(db), 10);
  assert.deepEqual((await repo.listItems(db)).map((i) => i.id), [mine.id], 'only the person\'s own items stay');
  await repo.deleteItem(db, mine.id);
  assert.deepEqual(await repo.history(db, mine.id), []);
  db.sq.close();
});

test('database: a database from a newer app version is refused, not damaged', async () => {
  const db = nodeDb();
  await db.exec('PRAGMA user_version = 99');
  await assert.rejects(Sch.migrate(db), /newer version/);
});

// ---------- PDF ----------

const fontBytes = () => {
  const out = {};
  for (const [k, f] of Object.entries(F.FONT_FILES)) out[k] = new Uint8Array(readFileSync(`${ROOT}assets/fonts/${f}`));
  return out;
};

function texts(pages) {
  return pages.flatMap((p) => p.ops.filter((o) => o.k === 'text').map((o) => o.text));
}

test('PDF: the stock list with the business name at the top and nothing of ours on it; pages numbered; a real PDF that reads back', async () => {
  const bytes = fontBytes();
  const m = F.makeMeasure(bytes);
  let k = 0;
  const { items } = SM.sampleItems(T0, () => `p${++k}`);
  const many = Array.from({ length: 60 }, (_, i) => ({ ...items[i % items.length], id: `m${i}`, name: `${items[i % items.length].name} ${i + 1}` }));
  const input = { kind: 'stock', business: 'Corner Shop', items: many, showValue: true, currency: 'USD', locale: 'en-US', paper: 'letter', now: T0 };
  const pages = L.layoutSheet(m, input);
  assert.ok(pages.length >= 3, `${pages.length} pages for 60 items`);
  const t = texts(pages);
  assert.equal(t[0], 'Corner Shop', 'the business name first');
  assert.ok(t.includes('Stock list'));
  assert.ok(t.includes('Page 1 of ' + pages.length));
  assert.ok(t.includes('Value'));
  for (const s of t) assert.doesNotMatch(s, /Inventory|inventorytracker|bkdigitalleads|github|apple|\.com/i, s);
  for (const p of pages) for (const o of p.ops) if (o.k === 'text') assert.ok(o.x >= 0 && o.x + m.width(o.text, o.font, o.size) <= p.width - 40 + 0.5, `inside the margin: ${o.text}`);
  const pdf = await W.writePdf(pages, bytes, { title: 'Stock list', subject: 'Stock list', creator: 'Corner Shop' });
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  assert.equal(doc.getPageCount(), pages.length);
  assert.equal(doc.getCreator(), 'Corner Shop');
  assert.equal(doc.getProducer(), 'Corner Shop');
  assert.ok(!Buffer.from(pdf).toString('latin1').includes('pdf-lib'), 'no library name in the file either');
  assert.deepEqual([doc.getPage(0).getWidth(), doc.getPage(0).getHeight()], [612, 792]);
});

test('PDF: with no business name nothing is printed in its place; free sheets carry no value columns; A4 outside North America', () => {
  const m = F.makeMeasure(fontBytes());
  let k = 0;
  const { items } = SM.sampleItems(T0, () => `q${++k}`);
  const pages = L.layoutSheet(m, { kind: 'stock', business: '  ', items, showValue: false, currency: 'USD', locale: 'en-US', paper: 'a4', now: T0 });
  const t = texts(pages);
  assert.equal(t[0], 'Stock list');
  assert.ok(!t.includes('Value') && !t.includes('Cost'));
  assert.ok(!t.some((s) => s.includes('$')), 'no money on a free sheet');
  assert.equal(pages[0].width, 595.28);
  assert.equal(L.paperForRegion('US'), 'letter');
  assert.equal(L.paperForRegion('DE'), 'a4');
});

test('PDF: the low stock sheet and a count sheet', () => {
  const m = F.makeMeasure(fontBytes());
  let k = 0;
  const { items } = SM.sampleItems(T0, () => `r${++k}`);
  const low = texts(L.layoutSheet(m, { kind: 'low', business: 'Corner Shop', items, showValue: false, currency: 'USD', locale: 'en-US', paper: 'letter', now: T0 }));
  assert.ok(low.includes('Low stock'));
  assert.ok(low.includes('3 items are at or under their reorder level.'));
  assert.ok(low.includes('Order at least'));
  const lines = C.startLines(items, '');
  lines[0].counted = lines[0] ? 4 : 0;
  lines[1].counted = 99;
  const onHand = new Map(items.map((i) => [i.id, i.qty]));
  const d = C.diffs(lines, onHand);
  const count = texts(L.layoutSheet(m, { kind: 'count', business: '', count: { title: 'Count, all locations', at: T0, diffs: d }, showValue: true, currency: 'USD', locale: 'en-US', paper: 'letter', now: T0 }));
  assert.ok(count.includes('Count, all locations'));
  assert.ok(count.some((s) => /^Counted Dec 9, 2026\. 2 items checked, 2 differences/.test(s)), count.join(' | '));
  assert.ok(count.includes('Difference'));
  const empty = texts(L.layoutSheet(m, { kind: 'low', business: '', items: [], showValue: false, currency: 'USD', locale: 'en-US', paper: 'letter', now: T0 }));
  assert.ok(empty.includes('Every item is above its reorder level.'));
});

test('PDF: a long name is cut with an ellipsis the font can draw; text the font lacks never breaks the sheet', () => {
  const m = F.makeMeasure(fontBytes());
  const s = L.fit(m, 'A very long item name '.repeat(10), 'regular', 10, 120);
  assert.ok(s.endsWith(L.ELLIPSIS) && m.width(s, 'regular', 10) <= 120);
  assert.equal(m.clean('…', 'regular'), '…', 'the font has the ellipsis');
  assert.equal(m.clean('Boxes \u{1F4E6}', 'regular'), 'Boxes ?');
});
