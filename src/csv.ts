/**
 * The spreadsheets: the stock list, the low stock list and a count, as
 * CSV. Pure, checked by `npm test`.
 *
 * Comma separated, CRLF line ends, UTF-8 with a byte order mark so
 * spreadsheet apps read accents right. A cell is quoted when it holds a
 * comma, a quote, a line break or spaces at its ends; quotes are doubled.
 * A text cell that starts with = + - @ is prefixed with ' so a
 * spreadsheet shows it instead of running it as a formula. Numbers are
 * plain, with a dot: 12.5, 4.50.
 */
import { moneyPlain } from './money.ts';
import { isLow, roundQty, shortBy, type Item } from './stock.ts';
import type { LineDiff } from './count.ts';

export const BOM = '﻿';

export function cell(v: string | number | null | undefined): string {
  if (v == null) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(roundQty(v)) : '';
  let s = String(v);
  // A plain number written as text ("-0.18") stays a number.
  if (/^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return BOM + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

const money = (c: number | null) => moneyPlain(c);
const value = (i: Pick<Item, 'qty' | 'cost'>) => (i.cost == null ? '' : moneyPlain(Math.round(Math.max(0, i.qty) * i.cost)));

export const STOCK_HEADER = ['Name', 'Quantity', 'Unit', 'Barcode or SKU', 'Location', 'Category', 'Cost', 'Price', 'Reorder level', 'Value at cost', 'Low', 'Notes'];

export function stockCsv(items: Item[]): string {
  return toCsv([
    STOCK_HEADER,
    ...items.map((i) => [i.name, i.qty, i.unit, i.code ?? '', i.location, i.category, money(i.cost), money(i.price), i.reorderAt, value(i), isLow(i) ? 'yes' : '', i.notes]),
  ]);
}

export const LOW_HEADER = ['Name', 'Quantity', 'Unit', 'Reorder level', 'Order at least', 'Barcode or SKU', 'Location', 'Cost'];

export function lowCsv(items: Item[]): string {
  return toCsv([LOW_HEADER, ...items.filter(isLow).map((i) => [i.name, i.qty, i.unit, i.reorderAt, shortBy(i), i.code ?? '', i.location, money(i.cost)])]);
}

export const COUNT_HEADER = ['Name', 'Barcode or SKU', 'Location', 'Unit', 'Expected', 'Counted', 'Difference', 'Difference at cost'];

export function countCsv(d: LineDiff[]): string {
  return toCsv([
    COUNT_HEADER,
    ...d.map((x) => [
      x.line.name,
      x.line.code ?? '',
      x.line.location,
      x.line.unit,
      x.onHand,
      x.line.counted,
      x.diff,
      x.diff == null || x.line.cost == null ? '' : moneyPlain(Math.round(x.diff * x.line.cost)),
    ]),
  ]);
}
