// The pure logic, exactly as the app runs it: barcodes, stock in and out,
// the low stock rule, counts, totals, money, search, CSV, the free and Pro
// gates and the rating rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const B = await import('../src/barcode.ts');
const S = await import('../src/stock.ts');
const C = await import('../src/count.ts');
const $ = await import('../src/money.ts');
const Q = await import('../src/search.ts');
const V = await import('../src/csv.ts');
const G = await import('../src/gates.ts');
const R = await import('../src/rules.ts');
const O = await import('../src/offer.ts');
const SM = await import('../src/sample.ts');

let n = 0;
const id = () => `id${++n}`;
function item(over = {}) {
  return { id: id(), name: 'Paper cups', qty: 10, unit: 'each', photo: null, code: null, location: '', category: '', cost: null, price: null, reorderAt: null, notes: '', sample: false, createdAt: 0, updatedAt: 0, ...over };
}

/**
 * What expo-camera 57.0.6 hands to JavaScript on iOS for a symbol that
 * carries `digits` (BarcodeScannerUtils.avMetadataCodeObjectToDictionary):
 * AVFoundation reads UPC-A as EAN-13 with a leading 0, and expo-camera
 * drops a leading 0 from every EAN-13.
 */
function iosScan(symbology, digits) {
  if (symbology === 'upc_a') return { type: 'ean13', data: `0${digits}`.replace(/^0/, '') };
  if (symbology === 'ean13') return { type: 'ean13', data: digits.startsWith('0') ? digits.slice(1) : digits };
  return { type: symbology, data: digits };
}

// ---------- barcodes ----------

test('scan: EAN-13, UPC-A, Code 128 and QR, as iOS hands them over, find the item they belong to', () => {
  const cases = [
    ['ean13', '4006381333931', '4006381333931'],
    ['upc_a', '036000291452', '036000291452'],
    ['code128', 'SKU-00417', 'SKU-00417'],
    ['qr', 'BIN-A3-0042', 'BIN-A3-0042'],
  ];
  for (const [sym, printed, stored] of cases) {
    const read = B.readScan(iosScan(sym, printed));
    assert.ok(read, `${sym} read`);
    assert.ok(B.sameCode(read.code, stored), `${sym}: ${read.code} matches ${stored}`);
  }
  assert.equal(iosScan('upc_a', '036000291452').type, 'ean13', 'iOS reports a UPC-A as ean13');
  assert.equal(iosScan('upc_a', '036000291452').data, '036000291452', 'with its 12 digits');
});

test('scan: a UPC-A typed with 12 digits, or as its 13-digit EAN form, is the same code; so is a 0-led EAN-13 that iOS shortens', () => {
  assert.ok(B.sameCode('036000291452', '0036000291452'));
  assert.ok(B.sameCode('0036000291452', iosScan('ean13', '0036000291452').data));
  assert.ok(B.sameCode('00036000291452', '036000291452'), 'a 14-digit GTIN with a leading 0');
  assert.ok(!B.sameCode('4006381333931', '036000291452'));
  assert.ok(B.sameCode('sku-00417 ', 'SKU-00417'), 'typed SKUs ignore case and spaces at the ends');
  assert.ok(!B.sameCode('', ''), 'empty never matches');
  assert.equal(B.codeKey('  '), null);
});

test('scan: a misread retail code (bad check digit) is ignored, so the scanner waits for a clean read', () => {
  assert.equal(B.readScan({ type: 'ean13', data: '4006381333932' }), null);
  assert.equal(B.readScan({ type: 'ean13', data: '03600029145' }), null);
  assert.equal(B.readScan({ type: 'ean13', data: 'ABC' }), null);
  assert.deepEqual(B.readScan({ type: 'ean13', data: '4006381333931' }), { code: '4006381333931', kind: 'retail' });
  assert.deepEqual(B.readScan({ type: 'code128', data: ' SKU-1 ' }), { code: 'SKU-1', kind: 'other' });
  assert.equal(B.readScan({ type: 'qr', data: '   ' }), null);
  assert.ok(B.isValidGtin('036000291452') && B.isValidGtin('4006381333931') && B.isValidGtin('96385074'));
  assert.equal(B.cleanCode('x'.repeat(500)).length, B.MAX_CODE);
  assert.deepEqual([...B.SCAN_TYPES], ['ean13', 'upc_a', 'code128', 'qr']);
});

// ---------- stock in and out ----------

test('stock in and out: in adds, out takes away, both need an amount above 0', () => {
  assert.deepEqual(S.planMove(10, 'in', 5), { ok: true, after: 15, delta: 5 });
  assert.deepEqual(S.planMove(10, 'out', 4), { ok: true, after: 6, delta: -4 });
  assert.deepEqual(S.planMove(10, 'out', 10), { ok: true, after: 0, delta: -10 });
  assert.deepEqual(S.planMove(2.5, 'in', 0.125), { ok: true, after: 2.625, delta: 0.125 });
  assert.deepEqual(S.planMove(0.3, 'out', 0.1), { ok: true, after: 0.2, delta: -0.1 }, 'no floating point drift');
  assert.equal(S.planMove(10, 'in', 0).ok, false);
  assert.equal(S.planMove(10, 'in', -3).ok, false);
  assert.equal(S.planMove(10, 'in', null).why, 'Type how many.');
});

test('stock out: never more than is on hand, and the reason says how many there are', () => {
  assert.deepEqual(S.planMove(4, 'out', 5, 'box'), { ok: false, why: 'Only 4 boxes on hand.' });
  assert.deepEqual(S.planMove(4, 'out', 5, 'each'), { ok: false, why: 'Only 4 on hand.' });
  assert.deepEqual(S.planMove(0, 'out', 1), { ok: false, why: 'None on hand to take out.' });
  assert.equal(S.planMove(S.MAX_QTY, 'in', 1).ok, false);
});

test('quantities: typed in either decimal style, three decimals at most', () => {
  assert.equal(S.parseQty('12'), 12);
  assert.equal(S.parseQty('2.5'), 2.5);
  assert.equal(S.parseQty('2,5'), 2.5);
  assert.equal(S.parseQty('1,200'), 1200);
  assert.equal(S.parseQty('1.200,5'), 1200.5);
  assert.equal(S.parseQty('0.12345'), 0.123);
  assert.equal(S.parseQty(''), null);
  assert.equal(S.parseQty('abc'), null);
  assert.equal(S.formatQty(1200.5), '1,200.5');
  assert.equal(S.qtyWithUnit(3, 'box'), '3 boxes');
  assert.equal(S.qtyWithUnit(3, 'each'), '3');
});

test('units: the built-in units read as plurals after any count but 1; measures, each and typed units stay as they are', () => {
  const plurals = { bag: 'bags', box: 'boxes', case: 'cases', pack: 'packs', pair: 'pairs', roll: 'rolls', bottle: 'bottles' };
  assert.deepEqual({ ...S.UNIT_PLURALS }, plurals);
  for (const [one, many] of Object.entries(plurals)) {
    assert.ok(S.UNITS.includes(one), one);
    assert.equal(S.qtyWithUnit(1, one), `1 ${one}`);
    assert.equal(S.qtyWithUnit(6, one), `6 ${many}`);
    assert.equal(S.qtyWithUnit(0, one), `0 ${many}`);
    assert.equal(S.qtyWithUnit(1.5, one), `1.5 ${many}`);
    assert.equal(S.qtyWithUnit(1200, one), `1,200 ${many}`);
    assert.equal(S.unitFor(1, one), one);
    assert.equal(S.unitFor(2, one), many);
  }
  assert.equal(S.qtyWithUnit(1.0001, 'bag'), '1 bag', 'what rounds to 1 reads as 1');
  for (const u of ['kg', 'g', 'lb', 'oz', 'l', 'ml', 'm', 'ft']) {
    assert.equal(S.qtyWithUnit(6, u), `6 ${u}`);
    assert.equal(S.unitFor(6, u), u);
  }
  assert.equal(S.unitFor(6, 'each'), 'each');
  assert.equal(S.qtyWithUnit(6, 'each'), '6');
  // Typed by the person: shown as typed, never guessed at.
  for (const u of ['crate', 'Box', 'tub', 'sleeves', 'dozen']) assert.equal(S.qtyWithUnit(6, u), `6 ${u}`);
  // The lines the brief names.
  assert.equal(`${S.qtyWithUnit(6, 'bag')} on hand now, ${S.qtyWithUnit(16, 'bag')} after.`, '6 bags on hand now, 16 bags after.');
  assert.equal(`On hand ${S.qtyWithUnit(6, 'bag')}`, 'On hand 6 bags');
  assert.deepEqual(S.planMove(4, 'out', 5, 'box'), { ok: false, why: 'Only 4 boxes on hand.' });
  assert.deepEqual(S.planMove(1, 'out', 5, 'box'), { ok: false, why: 'Only 1 box on hand.' });
  assert.equal(S.moveTitle({ delta: 10, kind: 'start', reason: '', after: 10 }, 'roll'), 'Started with 10 rolls');
  assert.equal(S.moveTitle({ delta: 1, kind: 'start', reason: '', after: 1 }, 'roll'), 'Started with 1 roll');
});

test('units: a cost or price is "each" only for each; otherwise per the unit, singular, a typed unit as typed', () => {
  assert.equal(S.perUnit('each'), 'each');
  assert.equal(S.perUnit(''), 'each');
  assert.equal(S.perUnit('bag'), 'per bag');
  assert.equal(S.perUnit('bottle'), 'per bottle');
  for (const u of ['box', 'case', 'pack', 'pair', 'roll', 'kg', 'g', 'lb', 'oz', 'l', 'ml', 'm', 'ft']) assert.equal(S.perUnit(u), `per ${u}`);
  assert.equal(S.perUnit(' crate '), 'per crate');
  assert.equal(`${$.formatMoney(1850, 'USD', 'en-US')} ${S.perUnit('bag')}`, '$18.50 per bag');
  assert.equal(`${$.formatMoney(400, 'USD', 'en-US')} ${S.perUnit('bottle')}`, '$4.00 per bottle');
  assert.equal(`${$.formatMoney(150, 'USD', 'en-US')} ${S.perUnit('each')}`, '$1.50 each');
});

test('units: the PDF and CSV Unit columns keep the stored, singular unit', () => {
  const rows = [item({ name: 'Flour', qty: 6, unit: 'bag', reorderAt: 8 }), item({ name: 'Cups', qty: 3, unit: 'box' })];
  for (const csv of [V.stockCsv(rows), V.lowCsv(rows)]) {
    assert.match(csv, /,bag,/);
    assert.doesNotMatch(csv, /bags|boxes/);
  }
});

test('history: each movement reads as a ledger line', () => {
  assert.equal(S.moveTitle({ delta: 12, kind: 'in', reason: 'Received', after: 22 }), '+12 Received');
  assert.equal(S.moveTitle({ delta: -3, kind: 'out', reason: 'Sold', after: 19 }), '−3 Sold');
  assert.equal(S.moveTitle({ delta: -3, kind: 'out', reason: '', after: 19 }), '−3 Out');
  assert.equal(S.moveTitle({ delta: -2, kind: 'count', reason: '', after: 17 }), 'Count −2');
  assert.equal(S.moveTitle({ delta: 10, kind: 'start', reason: '', after: 10 }, 'box'), 'Started with 10 boxes');
  assert.equal(S.moveTitle({ delta: 1, kind: 'fix', reason: '', after: 11 }), 'Corrected +1');
});

test('day choices, build 3: the row keeps its rule and says why it is short', () => {
  const D = 86_400_000;
  const now = new Date(2026, 11, 15, 10, 0).getTime();
  // Added today: only Today, and a line that says why.
  const today = now - 2 * 3_600_000;
  assert.deepEqual(S.moveDays(now, S.earliestMoveTime(today, [])).map((d) => d.back), [0]);
  assert.equal(S.moveDaysNote(now, today, [{ kind: 'start', t: today }]), 'Today only, as this item was added today.');
  // The next day Yesterday is back, with the line about the added day.
  assert.deepEqual(S.moveDays(now + D, today).map((d) => d.back), [0, 1]);
  assert.equal(S.moveDaysNote(now + D, today, [{ kind: 'start', t: today }]), 'No days before this item was added.');
  // Added last week: all seven days, no line.
  const lastWeek = now - 7 * D;
  assert.equal(S.moveDays(now, lastWeek).length, 7);
  assert.equal(S.moveDaysNote(now, lastWeek, [{ kind: 'start', t: lastWeek }]), null);
  // A count or a correction today sets the first day, and the line names it; ins and outs do not.
  assert.equal(S.moveDaysNote(now, lastWeek, [{ kind: 'count', t: now - 60_000 }]), 'Today only, as this item was counted today.');
  assert.equal(S.moveDaysNote(now, lastWeek, [{ kind: 'fix', t: now - 3 * D }]), 'No days before its quantity was corrected.');
  assert.equal(S.moveDaysNote(now, lastWeek, [{ kind: 'out', t: now - 60_000 }, { kind: 'in', t: now - D }]), null);
  // No em dashes in what is said.
  for (const t of [today, lastWeek]) assert.doesNotMatch(String(S.moveDaysNote(now, t, [])), /\u2014/);
});

test('history, build 2: newest first by the day of each move, balances worked out in that order; the days offered start on the day the item was added', () => {
  const D = 86_400_000;
  const now = new Date(2026, 11, 13, 21, 0).getTime();
  const added = new Date(2026, 11, 13, 19, 0).getTime();
  const mv = (o) => ({ id: o.id, itemId: 'w', countId: null, reason: '', ...o });
  // Brian's build 1 rows: started with 300 today, 7 out typed after it but dated yesterday.
  const lines = S.historyByTime([mv({ id: 'b', t: now - D, delta: -7, kind: 'out', after: 293, createdAt: now }), mv({ id: 'a', t: added, delta: 300, kind: 'start', after: 300, createdAt: added })], 293);
  assert.deepEqual(lines.map((m) => m.id), ['a', 'b'], 'by date: the yesterday row is below today');
  // The days: added this evening, so only Today; added three days ago, Today back to that day; never more than seven.
  assert.deepEqual(S.moveDays(now, added).map((d) => d.back), [0]);
  assert.deepEqual(S.moveDays(now, now - 3 * D).map((d) => d.back), [0, 1, 2, 3]);
  assert.equal(S.moveDays(now, now - 40 * D).length, 7);
  // On the added day the time is after "Started with", never before it, and never after now.
  const early = new Date(2026, 11, 10, 22, 0).getTime();
  const days = S.moveDays(now, early);
  assert.equal(days.at(-1).back, 3);
  assert.equal(days.at(-1).t, early + 1);
  assert.equal(days[0].t, now);
  // Counts and corrections set the number outright, so nothing is dated before the last one.
  assert.equal(S.earliestMoveTime(added, [{ kind: 'out', t: now }, { kind: 'count', t: added + 5 }]), added + 5);
  assert.equal(S.earliestMoveTime(added, [{ kind: 'in', t: added + 9 }]), added);
  // A back-dated out: only what was on hand that day, and no later day below 0.
  const h = [mv({ id: 's', t: now - 5 * D, delta: 5, kind: 'start', after: 5, createdAt: now - 5 * D }), mv({ id: 'i', t: now - D, delta: 20, kind: 'in', after: 25, createdAt: now })];
  assert.equal(S.backdatedOutWhy(h, 25, now - 2 * D, 6, 'box'), 'Only 5 boxes on hand that day.');
  assert.equal(S.backdatedOutWhy(h, 25, now - 2 * D, 5, 'box'), null);
  assert.equal(S.backdatedOutWhy(h, 25, now, 25, 'box'), null);
  const h2 = [...h, mv({ id: 'o', t: now - 1000, delta: -24, kind: 'out', after: 1, createdAt: now })];
  assert.equal(S.backdatedOutWhy(h2, 1, now - 2 * D, 3, 'box'), 'Later moves leave only 1 box. Pick a later day.');
});

// ---------- low stock ----------

test('low stock: at or under the reorder level; no level, never low', () => {
  assert.equal(S.isLow({ qty: 5, reorderAt: 5 }), true, 'at the level');
  assert.equal(S.isLow({ qty: 4, reorderAt: 5 }), true, 'under');
  assert.equal(S.isLow({ qty: 6, reorderAt: 5 }), false, 'over');
  assert.equal(S.isLow({ qty: 0, reorderAt: null }), false, 'no level set');
  assert.equal(S.isLow({ qty: 0, reorderAt: 0 }), true, 'a level of 0 means "when it runs out"');
  assert.equal(S.isLow({ qty: 0.1 + 0.2, reorderAt: 0.3 }), true, 'decimals compare after rounding');
  const list = S.lowItems([item({ name: 'B', qty: 3, reorderAt: 5 }), item({ name: 'A', qty: 9, reorderAt: 10 }), item({ name: 'C', qty: 50, reorderAt: 10 }), item({ name: 'D', qty: 0, reorderAt: 5 })]);
  assert.deepEqual(list.map((i) => i.name), ['D', 'B', 'A'], 'the furthest under first');
  assert.equal(S.shortBy({ qty: 3, reorderAt: 5 }), 3);
  assert.equal(S.shortBy({ qty: 9, reorderAt: 5 }), null);
});

test('low stock: the line says how many, in the brief\'s words', () => {
  assert.equal(S.lowLine(3), '3 items are at or under their reorder level.');
  assert.equal(S.lowLine(1), '1 item is at or under its reorder level.');
  assert.equal(S.lowLine(0), 'Nothing is at or under its reorder level.');
});

// ---------- totals ----------

test('totals: items, units and value at cost; items without a cost are left out of the value and counted', () => {
  const t = S.totals([item({ qty: 10, cost: 250 }), item({ qty: 2.5, cost: 1000, reorderAt: 3 }), item({ qty: 7, cost: null })]);
  assert.deepEqual(t, { items: 3, units: 19.5, valueCents: 2500 + 2500, noCost: 1, low: 1 });
  assert.deepEqual(S.totals([]), { items: 0, units: 0, valueCents: 0, noCost: 0, low: 0 });
  assert.equal(S.totals([item({ qty: 3, cost: 33 })]).valueCents, 99);
});

test('money: typed prices in either style become cents; shown in the phone\'s currency', () => {
  assert.equal($.parseMoney('4.50'), 450);
  assert.equal($.parseMoney('4,50'), 450);
  assert.equal($.parseMoney('$1,299.00'), 129900);
  assert.equal($.parseMoney('1.299,00'), 129900);
  assert.equal($.parseMoney('1,299'), 129900);
  assert.equal($.parseMoney('0.09'), 9);
  assert.equal($.parseMoney(''), null);
  assert.equal($.parseMoney('-3'), null);
  assert.equal($.formatMoney(129900, 'USD', 'en-US'), '$1,299.00');
  assert.equal($.moneyPlain(450), '4.50');
});

// ---------- counts ----------

test('count: one location or everything; lines start empty', () => {
  const items = [item({ name: 'Cups', location: 'Back room' }), item({ name: 'Lids', location: 'back room ' }), item({ name: 'Pens', location: 'Front' })];
  assert.equal(C.startLines(items, '').length, 3);
  const back = C.startLines(items, 'Back room');
  assert.deepEqual(back.map((l) => l.name), ['Cups', 'Lids']);
  assert.ok(back.every((l) => l.counted == null && l.expected == null));
  assert.equal(C.countTitle(''), 'Count, all locations');
  assert.equal(C.countTitle('Back room'), 'Count, Back room');
});

test('count: differences against what is on hand now; uncounted lines have none', () => {
  const a = item({ qty: 10 });
  const b = item({ qty: 5 });
  const c = item({ qty: 7 });
  const lines = C.startLines([a, b, c], '');
  lines.find((l) => l.itemId === a.id).counted = 8;
  lines.find((l) => l.itemId === b.id).counted = 5;
  const onHand = new Map([[a.id, 10], [b.id, 5], [c.id, 7]]);
  const d = C.diffs(lines, onHand);
  assert.deepEqual(d.map((x) => x.diff), lines.map((l) => (l.itemId === a.id ? -2 : l.itemId === b.id ? 0 : null)));
  const s = C.summarize(d);
  assert.equal(s.counted, 2);
  assert.equal(s.differences, 1);
  assert.equal(s.short, -2);
  assert.equal(C.progressLine(s), '2 of 3 counted, 1 difference.');
});

test('count: stock that moved during the count is not counted twice (the difference is against on hand at apply)', () => {
  const a = item({ qty: 10 });
  const lines = C.startLines([a], '');
  lines[0].counted = 7;
  // 3 were sold while the count was open: on hand is now 7, so nothing is missing.
  const plan = C.applyPlan(lines, new Map([[a.id, 7]]));
  assert.deepEqual(plan, [{ itemId: a.id, expected: 7, after: 7, delta: 0 }]);
});

test('count: applying sets every counted item in one step; empty lines and deleted items are left alone', () => {
  const a = item({ qty: 10 });
  const b = item({ qty: 5 });
  const c = item({ qty: 7 });
  const gone = item({ qty: 1 });
  const lines = C.startLines([a, b, c, gone], '');
  const set = (x, v) => (lines.find((l) => l.itemId === x.id).counted = v);
  set(a, 12);
  set(b, 3);
  set(gone, 4);
  const onHand = new Map([[a.id, 10], [b.id, 5], [c.id, 7]]);
  const plan = C.applyPlan(lines, onHand);
  assert.deepEqual(plan.map((p) => [p.itemId, p.expected, p.after, p.delta]), [
    [a.id, 10, 12, 2],
    [b.id, 5, 3, -2],
  ]);
  const kept = C.recordLines(lines, plan);
  assert.equal(kept.length, 2, 'the record keeps the checked lines');
  assert.ok(kept.every((l) => l.expected != null));
  assert.equal(C.nudge(null, 1), 1);
  assert.equal(C.nudge(0, -1), 0, 'never under 0');
  assert.equal(C.nudge(2.5, 1), 3.5);
});

test('count: the value of the differences at cost', () => {
  const a = item({ qty: 10, cost: 250 });
  const b = item({ qty: 5, cost: 100 });
  const lines = C.startLines([a, b], '');
  lines.find((l) => l.itemId === a.id).counted = 8;
  lines.find((l) => l.itemId === b.id).counted = 6;
  const s = C.summarize(C.diffs(lines, new Map([[a.id, 10], [b.id, 5]])));
  assert.equal(s.valueCents, -500 + 100);
  assert.equal(s.over, 1);
  assert.equal(s.short, -2);
});

// ---------- search and sort ----------

test('search: every word, any order, name, code, location, category and notes; accents and case ignored; a barcode finds its other form', () => {
  const items = [item({ name: 'Café crème pods', location: 'Back room', code: '036000291452' }), item({ name: 'Paper cups', category: 'Packaging', notes: 'twelve ounce' }), item({ name: 'Lids', code: 'SKU-9' })];
  const names = (q) => Q.searchItems(items, q, 'name').map((i) => i.name);
  assert.deepEqual(names('cafe'), ['Café crème pods']);
  assert.deepEqual(names('back pods'), ['Café crème pods']);
  assert.deepEqual(names('packaging'), ['Paper cups']);
  assert.deepEqual(names('ounce'), ['Paper cups']);
  assert.deepEqual(names('0036000291452'), ['Café crème pods']);
  assert.deepEqual(names('sku-9'), ['Lids']);
  assert.deepEqual(names(''), ['Café crème pods', 'Lids', 'Paper cups']);
});

test('sort: name, low first, quantity, location, recent', () => {
  const items = [item({ name: 'b', qty: 5, reorderAt: 10, location: 'Z', updatedAt: 1 }), item({ name: 'a', qty: 50, location: '', updatedAt: 3 }), item({ name: 'c', qty: 1, location: 'A', updatedAt: 2 })];
  const by = (s) => Q.sortItems(items, s).map((i) => i.name).join('');
  assert.equal(by('name'), 'abc');
  assert.equal(by('low'), 'bac');
  assert.equal(by('qty'), 'cba');
  assert.equal(by('location'), 'cba', 'no location last');
  assert.equal(by('recent'), 'acb');
});

// ---------- CSV ----------

test('CSV: quoting and escaping: commas, quotes, line breaks and edge spaces; formulas made harmless', () => {
  assert.equal(V.cell('plain'), 'plain');
  assert.equal(V.cell('a, b'), '"a, b"');
  assert.equal(V.cell('12" ruler'), '"12"" ruler"');
  assert.equal(V.cell('line\nbreak'), '"line\nbreak"');
  assert.equal(V.cell(' padded'), '" padded"');
  assert.equal(V.cell('=SUM(A1:A9)'), "'=SUM(A1:A9)");
  assert.equal(V.cell('+1 555'), "'+1 555");
  assert.equal(V.cell('@home'), "'@home");
  assert.equal(V.cell(-2), '-2', 'a number is a number');
  assert.equal(V.cell(0.1 + 0.2), '0.3');
  assert.equal(V.cell(null), '');
  assert.equal(V.toCsv([['a', 'b'], [1, 2]]), '﻿a,b\r\n1,2\r\n', 'BOM, CRLF');
});

test('CSV: the stock list, the low stock list and a count', () => {
  const cups = item({ name: 'Cups, 12 oz', qty: 340, cost: 9, price: 25, reorderAt: 200, code: 'SKU-00417', location: 'Back room', notes: 'Ask for "the white ones"' });
  const lids = item({ name: 'Lids', qty: 150, cost: 5, reorderAt: 200 });
  const stock = V.stockCsv([cups, lids]);
  const rows = stock.slice(1).trim().split('\r\n');
  assert.equal(rows[0], V.STOCK_HEADER.join(','));
  assert.equal(rows[1], '"Cups, 12 oz",340,each,SKU-00417,Back room,,0.09,0.25,200,30.60,,"Ask for ""the white ones"""');
  assert.equal(rows[2], 'Lids,150,each,,,,0.05,,200,7.50,yes,');
  const low = V.lowCsv([cups, lids]).slice(1).trim().split('\r\n');
  assert.equal(low.length, 2);
  assert.equal(low[1], 'Lids,150,each,200,51,,,0.05');
  const lines = C.startLines([cups, lids], '');
  lines[0].counted = 338;
  const count = V.countCsv(C.diffs(lines, new Map([[cups.id, 340], [lids.id, 150]]))).slice(1).trim().split('\r\n');
  assert.equal(count[0], V.COUNT_HEADER.join(','));
  assert.equal(count[1], '"Cups, 12 oz",SKU-00417,Back room,each,340,338,-2,-0.18');
  assert.equal(count[2], 'Lids,,,each,150,,,');
});

// ---------- gates ----------

test('gates: 25 items free; adding the 26th asks; Pro has no limit', () => {
  assert.equal(G.FREE_ITEMS, 25);
  assert.equal(G.canAddItem(false, 24), true, 'the 25th is free');
  assert.equal(G.canAddItem(false, 25), false, 'the 26th asks');
  assert.equal(G.canAddItem(false, 40), false);
  assert.equal(G.canAddItem(true, 5000), true);
  assert.equal(G.itemsLeftLine(false, 18), '18 of 25 free items');
  assert.equal(G.itemsLeftLine(true, 18), null);
});

test('gates: the first count is free, a second asks; an open count is never asked about (App.tsx resumes it)', () => {
  assert.equal(G.canStartCount(false, 0), true);
  assert.equal(G.canStartCount(false, 1), false);
  assert.equal(G.canStartCount(true, 9), true);
});

test('gates: the first PDF is free, then Pro; CSV, value totals and the Face ID lock are Pro', () => {
  assert.equal(G.canExportPdf(false, 0), true);
  assert.equal(G.canExportPdf(false, 1), false);
  assert.equal(G.canExportPdf(true, 50), true);
  assert.equal(G.canExportCsv(false), false);
  assert.equal(G.canExportCsv(true), true);
  assert.equal(G.canSeeValue(false), false);
  assert.equal(G.canSeeValue(true), true);
  assert.equal(G.canLock(false), false);
  assert.equal(G.lockActive(false, true), false, 'Pro ending turns the lock off without losing the setting');
  assert.equal(G.lockActive(true, true), true);
});

// ---------- rating and plans ----------

test('rating: first applied count, first export, or a later-day launch with ten items; one per launch; never mid-count', () => {
  assert.equal(R.shouldAsk({ askedThisLaunch: false, triggerUsed: false, counting: false, storeCanAsk: true }), true);
  assert.equal(R.shouldAsk({ askedThisLaunch: true, triggerUsed: false, counting: false, storeCanAsk: true }), false);
  assert.equal(R.shouldAsk({ askedThisLaunch: false, triggerUsed: true, counting: false, storeCanAsk: true }), false);
  assert.equal(R.shouldAsk({ askedThisLaunch: false, triggerUsed: false, counting: true, storeCanAsk: true }), false);
  assert.equal(R.shouldAsk({ askedThisLaunch: false, triggerUsed: false, counting: false, storeCanAsk: false }), false);
  assert.equal(R.tenItemsLaunch('2026-12-08', '2026-12-09', 10), true);
  assert.equal(R.tenItemsLaunch('2026-12-09', '2026-12-09', 40), false, 'not on install day');
  assert.equal(R.tenItemsLaunch('2026-12-08', '2026-12-09', 9), false);
  assert.equal(R.tenItemsLaunch(null, '2026-12-09', 40), false);
  assert.equal(R.dayKey(new Date(2026, 11, 9, 23, 59).getTime()), '2026-12-09');
});

test('plans: Yearly first and preselected, then Weekly, then Lifetime; the disclosure has every price and each trial from StoreKit', () => {
  assert.deepEqual(O.planOrder(true), ['ANNUAL', 'WEEKLY', 'LIFETIME']);
  assert.deepEqual(O.planOrder(false), ['ANNUAL', 'WEEKLY', 'LIFETIME']);
  assert.equal(O.preselect(['LIFETIME', 'WEEKLY', 'ANNUAL'], false), 'ANNUAL');
  assert.equal(O.preselect(['LIFETIME', 'WEEKLY'], true), 'WEEKLY', 'without Yearly, Weekly leads');
  // The two store states. A: Yearly 7 days free and Weekly 3 days free. B: Weekly 3 days free only (the store today).
  const all = ['ANNUAL', 'WEEKLY', 'LIFETIME'];
  const a = O.trialPlanOf({ ANNUAL: true, WEEKLY: true });
  assert.equal(a, 'ANNUAL', 'A: the trial screen offers the Yearly trial');
  assert.equal(O.preselect(all, true, a), 'ANNUAL', 'A: the upgrade screen after it opens on Yearly, as before');
  const b = O.trialPlanOf({ ANNUAL: false, WEEKLY: true });
  assert.equal(b, 'WEEKLY', 'B: the trial screen offers the Weekly trial');
  assert.equal(O.preselect(all, true, b), 'WEEKLY', 'B: the upgrade screen after it opens on Weekly, so Continue starts that trial');
  assert.equal(O.trialPlanOf({ ANNUAL: false, WEEKLY: false }), null, 'no trial this Apple ID can get: no trial screen');
  assert.equal(O.preselect(all, true, null), 'ANNUAL', 'no trial screen: Yearly');
  assert.equal(O.preselect(all, false, 'WEEKLY'), 'ANNUAL', 'the in-app upgrade screen always opens on Yearly');
  assert.equal(O.preselect(['ANNUAL', 'LIFETIME'], true, 'WEEKLY'), 'ANNUAL', 'a plan the store did not return is never picked');
  for (const t of [a, b, null]) assert.deepEqual(O.planOrder(true), ['ANNUAL', 'WEEKLY', 'LIFETIME'], `order unchanged with ${t}`);
  const d = O.disclosureText({ weekly: '$4.99', yearly: '$29.99', lifetime: '$49.99', trial: null, yearlyTrial: '3 days free' });
  assert.match(d, /^Yearly \$29\.99\/year .*3 days free/);
  assert.match(d, /Weekly \$4\.99\/week is an auto-renewing subscription billed once a week until cancelled\./);
  assert.match(d, /Lifetime \$49\.99 is a one-time purchase/);
  assert.equal(O.trialLabelFrom({ price: 0, periodNumberOfUnits: 3, periodUnit: 'DAY' }, false), null, 'no trial words when this Apple ID can not get it');
});

test('trial wording, build 2: a one week trial reads 7 days everywhere, beside 3 days free on Weekly', () => {
  const week = { price: 0, periodNumberOfUnits: 1, periodUnit: 'WEEK' };
  assert.equal(O.trialLength(week), '7 days');
  assert.equal(O.trialLength({ ...week, periodNumberOfUnits: 2 }), '14 days');
  assert.equal(O.trialLength({ price: 0, periodNumberOfUnits: 7, periodUnit: 'DAY' }), '7 days');
  assert.equal(O.trialLength({ price: 0, periodNumberOfUnits: 1, periodUnit: 'DAY' }), '1 day');
  assert.equal(O.trialLength({ price: 0, periodNumberOfUnits: 1, periodUnit: 'MONTH' }), '1 month');
  assert.equal(O.trialLabelFrom(week, true), '7 days free');
  // Every place the length is said takes it from trialLength: the trial screen, the plan line and the onboarding headline.
  const intro = readFileSync(new URL('../src/screens/Intro.tsx', import.meta.url), 'utf8');
  assert.match(intro, /title=\{`Try Pro free for \$\{offer\.length\}\.`\}/);
  assert.match(intro, /label=\{`After \$\{offer\.length\}`\}/);
  const pw = readFileSync(new URL('../src/screens/Paywall.tsx', import.meta.url), 'utf8');
  assert.match(pw, /`Start with \$\{selectedTrial\}\. \$\{copy\.line\}`/);
  assert.match(pw, /`\$\{yearlyTrial\}, then \$\{p\.product\.priceString\} a year`/);
  assert.doesNotMatch(pw + intro, /week free|1 week/);
});

// ---------- samples ----------

test('sample items: ten made-up items, three low, four carry the scan test sheet codes, histories add up', () => {
  let k = 0;
  const { items, moves } = SM.sampleItems(new Date(2026, 11, 9, 9, 41).getTime(), () => `s${++k}`);
  assert.equal(items.length, 10);
  assert.ok(items.every((i) => i.sample));
  assert.equal(S.lowLine(S.lowItems(items).length), '3 items are at or under their reorder level.');
  for (const code of ['4006381333931', '036000291452', 'SKU-00417', 'BIN-A3-0042']) assert.ok(items.some((i) => B.sameCode(i.code, code)), code);
  for (const i of items) {
    const mine = moves.filter((m) => m.itemId === i.id).sort((a, b) => a.t - b.t);
    assert.equal(mine.reduce((q, m) => q + m.delta, 0), i.qty, i.name);
    assert.equal(mine[mine.length - 1].after, i.qty, i.name);
  }
  assert.ok(items.length < G.FREE_ITEMS, 'the samples fit the free plan with room to spare');
});

test('after a delete: every screen for that item leaves the stack, and nothing else does', () => {
  const stack = [
    { name: 'item', id: 'a', key: 1 },
    { name: 'edit', id: 'a', key: 2 },
  ];
  assert.deepEqual(R.withoutItem(stack, 'a'), []);
  // Reached through the scanner or a count: the screens under the item stay, in order.
  const deep = [
    { name: 'count', key: 1 },
    { name: 'item', id: 'b', key: 2 },
    { name: 'item', id: 'a', key: 3 },
    { name: 'edit', id: 'a', key: 4 },
  ];
  assert.deepEqual(R.withoutItem(deep, 'a'), [deep[0], deep[1]]);
  // A new item being typed (id null) and a kept count's record with the same id are not this item's screens.
  const other = [
    { name: 'record', id: 'a', key: 1 },
    { name: 'edit', id: null, key: 2 },
  ];
  assert.deepEqual(R.withoutItem(other, 'a'), other);
  assert.equal(stack.length, 2, 'the stack handed in is not changed');
});
