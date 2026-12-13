/**
 * The PDF stock sheets: the stock list, the low stock list and a count.
 * A plain table a manager, an owner or an accountant can read on paper:
 * the person's own business name at the top, the title and the date, a
 * one-line summary, the rows, and page numbers. Nothing of ours is on it:
 * no app name, no logo, no link.
 *
 * Laid out once as drawing operations in points, top-left origin, page by
 * page. Pure: the PDF writer (pdf.ts, pdf-lib) and the on-screen preview
 * (ui/PageView.tsx, react-native-svg) draw these same operations with the
 * same font files, so the preview is the PDF. Checked by `npm test`.
 */
import { formatDate } from '../format.ts';
import { formatMoney } from '../money.ts';
import { formatQty, isLow, shortBy, totals, type Item } from '../stock.ts';
import { summarize, type LineDiff } from '../count.ts';

/** code: Atkinson Next Code, the same face with the slashed zero, for barcodes and SKU codes only (build 2). */
export type FontKey = 'regular' | 'bold' | 'code';

export interface Measure {
  /** Width of the text in points at this size, as the PDF will set it. */
  width(text: string, font: FontKey, size: number): number;
  /** The text with anything the font cannot draw replaced. */
  clean(text: string, font: FontKey): string;
}

export type Op =
  | { k: 'text'; x: number; y: number; text: string; font: FontKey; size: number; color: string }
  | { k: 'rect'; x: number; y: number; w: number; h: number; fill?: string; stroke?: string; lw?: number }
  | { k: 'line'; x1: number; y1: number; x2: number; y2: number; color: string; lw: number; dash?: number[] };

export interface Page {
  width: number;
  height: number;
  ops: Op[];
}

export type Paper = 'letter' | 'a4';

export const PAPER_SIZE: Record<Paper, { width: number; height: number }> = {
  letter: { width: 612, height: 792 },
  a4: { width: 595.28, height: 841.89 },
};

/** Letter in the US, Canada, Mexico and a few others; A4 elsewhere. */
export function paperForRegion(region: string | null): Paper {
  return region != null && ['US', 'CA', 'MX', 'PH', 'CL', 'CO', 'VE', 'GT', 'PR'].includes(region.toUpperCase()) ? 'letter' : 'a4';
}

export const PAGE_INK = '#111213';
export const PAGE_SOFT = '#4B4F54';
export const PAGE_FAINT = '#7A7F85';
export const PAGE_RULE = '#D5D7DA';
export const PAGE_BAND = '#F2F3F4';

export type SheetKind = 'stock' | 'low' | 'count';

export interface SheetInput {
  kind: SheetKind;
  /** The person's business name; nothing is printed when empty. */
  business: string;
  /** The stock list or the low stock list (already sorted). */
  items?: Item[];
  /** A count's lines with their differences. */
  count?: { title: string; at: number; diffs: LineDiff[] };
  /** Value at cost columns and totals (Pro). */
  showValue: boolean;
  currency: string;
  locale: string;
  paper: Paper;
  now: number;
}

interface Col {
  head: string;
  w: number;
  align: 'left' | 'right';
}

interface Row {
  cells: string[];
  /** The second line under the first cell: the code (in the code face, with its slashed zero) and the location. */
  sub: string;
  code: string;
  place: string;
  /** Printed bold (a low item, a count difference). */
  mark: boolean;
}

const M = 44;
const ROW_H = 30;
const HEAD_H = 22;
const SIZE = 10;
const SUB = 8;

export const ELLIPSIS = '…';

export function fit(m: Measure, text: string, font: FontKey, size: number, max: number): string {
  let t = m.clean(text, font);
  if (m.width(t, font, size) <= max) return t;
  while (t.length > 1 && m.width(t + ELLIPSIS, font, size) > max) t = t.slice(0, -1);
  return t.trimEnd() + ELLIPSIS;
}

const signed = (n: number, locale: string) => (n > 0 ? `+${formatQty(n, locale)}` : n < 0 ? `−${formatQty(-n, locale)}` : '0');

/** The title, summary, columns and rows for a sheet. Exported for the tests and the CSV check. */
export function sheetTable(input: SheetInput): { title: string; summary: string; cols: Col[]; rows: Row[] } {
  const { locale, currency, showValue } = input;
  const money = (c: number) => formatMoney(c, currency, locale);
  const subOf = (code: string | null, loc: string) => [code, loc].filter(Boolean).join('   ');
  const subParts = (code: string | null, loc: string) => ({ sub: subOf(code, loc), code: code ?? '', place: loc ?? '' });
  if (input.kind === 'count' && input.count) {
    const s = summarize(input.count.diffs);
    const cols: Col[] = [
      { head: 'Item', w: 0, align: 'left' },
      { head: 'Unit', w: 46, align: 'left' },
      { head: 'Expected', w: 58, align: 'right' },
      { head: 'Counted', w: 58, align: 'right' },
      { head: 'Difference', w: 64, align: 'right' },
    ];
    if (showValue) cols.push({ head: 'At cost', w: 70, align: 'right' });
    const rows = input.count.diffs.map((d) => {
      const cells = [d.line.name, d.line.unit, d.onHand == null ? '' : formatQty(d.onHand, locale), d.line.counted == null ? '' : formatQty(d.line.counted, locale), d.diff == null ? '' : signed(d.diff, locale)];
      if (showValue) cells.push(d.diff == null || d.line.cost == null || d.diff === 0 ? '' : money(Math.round(d.diff * d.line.cost)));
      return { cells, ...subParts(d.line.code, d.line.location), mark: d.diff != null && d.diff !== 0 };
    });
    const diffs = s.differences === 1 ? '1 difference' : `${s.differences} differences`;
    const value = showValue && s.differences > 0 ? `, ${s.valueCents >= 0 ? '+' : '−'}${money(Math.abs(s.valueCents))} at cost` : '';
    return { title: input.count.title, summary: `Counted ${formatDate(input.count.at, locale)}. ${s.counted} items checked, ${diffs}${value}.`, cols, rows };
  }
  const items = input.items ?? [];
  if (input.kind === 'low') {
    const cols: Col[] = [
      { head: 'Item', w: 0, align: 'left' },
      { head: 'Unit', w: 46, align: 'left' },
      { head: 'On hand', w: 58, align: 'right' },
      { head: 'Reorder at', w: 62, align: 'right' },
      { head: 'Order at least', w: 78, align: 'right' },
    ];
    const low = items.filter(isLow);
    const rows = low.map((i) => ({
      cells: [i.name, i.unit, formatQty(i.qty, locale), formatQty(i.reorderAt ?? 0, locale), formatQty(shortBy(i) ?? 0, locale)],
      ...subParts(i.code, i.location),
      mark: i.qty <= 0,
    }));
    const n = low.length;
    return { title: 'Low stock', summary: n === 0 ? 'Nothing is at or under its reorder level.' : n === 1 ? '1 item is at or under its reorder level.' : `${n} items are at or under their reorder level.`, cols, rows };
  }
  const t = totals(items);
  const cols: Col[] = [
    { head: 'Item', w: 0, align: 'left' },
    { head: 'Unit', w: 46, align: 'left' },
    { head: 'On hand', w: 58, align: 'right' },
    { head: 'Reorder at', w: 62, align: 'right' },
  ];
  if (showValue) cols.push({ head: 'Cost', w: 60, align: 'right' }, { head: 'Value', w: 70, align: 'right' });
  const rows = items.map((i) => {
    const cells = [i.name, i.unit, formatQty(i.qty, locale), i.reorderAt == null ? '' : formatQty(i.reorderAt, locale)];
    if (showValue) cells.push(i.cost == null ? '' : money(i.cost), i.cost == null ? '' : money(Math.round(Math.max(0, i.qty) * i.cost)));
    return { cells, ...subParts(i.code, i.location), mark: isLow(i) };
  });
  const itemsWord = t.items === 1 ? '1 item' : `${formatQty(t.items, locale)} items`;
  const unitsWord = `${formatQty(t.units, locale)} units`;
  const value = showValue ? `, ${money(t.valueCents)} at cost${t.noCost > 0 ? ` (${t.noCost} without a cost)` : ''}` : '';
  return { title: 'Stock list', summary: `${itemsWord}, ${unitsWord}${value}. Bold rows are at or under their reorder level.`, cols, rows };
}

/** The whole sheet, page by page. Always at least one page. */
export function layoutSheet(m: Measure, input: SheetInput): Page[] {
  const { width: W, height: H } = PAPER_SIZE[input.paper];
  const { title, summary, cols, rows } = sheetTable(input);
  const inner = W - 2 * M;
  const fixed = cols.reduce((a, c) => a + c.w, 0);
  const widths = cols.map((c) => (c.w === 0 ? inner - fixed : c.w));
  const xs: number[] = [];
  widths.reduce((x, w) => (xs.push(x), x + w), M);

  const pages: Page[] = [];
  let ops: Op[] = [];
  let y = 0;
  const text = (x: number, yy: number, t: string, font: FontKey, size: number, color: string, align: 'left' | 'right' = 'left', max = inner) => {
    const s = fit(m, t, font, size, max);
    if (!s) return;
    const tx = align === 'right' ? x - m.width(s, font, size) : x;
    ops.push({ k: 'text', x: tx, y: yy, text: s, font, size, color });
  };

  const header = (first: boolean) => {
    y = M;
    if (first) {
      if (input.business.trim()) {
        text(M, y + 16, input.business.trim(), 'bold', 18, PAGE_INK);
        y += 26;
      }
      text(M, y + 20, title, 'bold', 22, PAGE_INK);
      text(W - M, y + 20, formatDate(input.now, input.locale), 'regular', 11, PAGE_SOFT, 'right', 160);
      y += 32;
      text(M, y + 10, summary, 'regular', 10, PAGE_SOFT);
      y += 22;
    } else {
      text(M, y + 12, `${input.business.trim() ? `${input.business.trim()}, ` : ''}${title}`, 'bold', 11, PAGE_SOFT);
      y += 22;
    }
    ops.push({ k: 'line', x1: M, y1: y, x2: W - M, y2: y, color: PAGE_INK, lw: 1.2 });
    cols.forEach((c, i) => {
      const x = c.align === 'right' ? xs[i] + widths[i] - 4 : xs[i] + (i === 0 ? 0 : 4);
      text(x, y + 15, c.head, 'bold', 8.5, PAGE_SOFT, c.align, widths[i] - 8);
    });
    y += HEAD_H;
    ops.push({ k: 'line', x1: M, y1: y, x2: W - M, y2: y, color: PAGE_RULE, lw: 0.6 });
  };

  const finish = () => pages.push({ width: W, height: H, ops });
  header(true);
  const bottom = H - M - 18;
  if (rows.length === 0) {
    text(M, y + 22, input.kind === 'low' ? 'Every item is above its reorder level.' : 'No items.', 'regular', SIZE, PAGE_SOFT);
  }
  rows.forEach((r, n) => {
    if (y + ROW_H > bottom) {
      finish();
      ops = [];
      header(false);
    }
    if (n % 2 === 1) ops.push({ k: 'rect', x: M, y, w: inner, h: ROW_H, fill: PAGE_BAND });
    const font: FontKey = r.mark ? 'bold' : 'regular';
    r.cells.forEach((c, i) => {
      const col = cols[i];
      const x = col.align === 'right' ? xs[i] + widths[i] - 4 : xs[i] + (i === 0 ? 4 : 4);
      text(x, y + (r.sub && i === 0 ? 13 : 18), c, font, SIZE, PAGE_INK, col.align, widths[i] - 8);
    });
    if (r.sub) {
      // The code in the code face (slashed zero), then the place in the regular face, both within the first column.
      const room = widths[0] - 8;
      let x0 = xs[0] + 4;
      if (r.code) {
        const c = fit(m, r.code, 'code', SUB, room);
        text(x0, y + 24, r.code, 'code', SUB, PAGE_FAINT, 'left', room);
        x0 += m.width(c, 'code', SUB) + m.width('   ', 'regular', SUB);
      }
      if (r.place && x0 < xs[0] + 4 + room) text(x0, y + 24, r.place, 'regular', SUB, PAGE_FAINT, 'left', xs[0] + 4 + room - x0);
    }
    y += ROW_H;
  });
  finish();
  const total = pages.length;
  pages.forEach((p, i) => {
    const s = `Page ${i + 1} of ${total}`;
    p.ops.push({ k: 'line', x1: M, y1: H - M - 8, x2: W - M, y2: H - M - 8, color: PAGE_RULE, lw: 0.6 });
    p.ops.push({ k: 'text', x: W - M - m.width(s, 'regular', 8), y: H - M + 4, text: s, font: 'regular', size: 8, color: PAGE_FAINT });
  });
  return pages;
}

/** "Stock list 2026-12-09" for the file name. */
export function sheetFileParts(title: string, now: number): string[] {
  const d = new Date(now);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return [title, day];
}
