/**
 * Search and sort for the stock list. Pure, checked by `npm test`.
 * Search matches every word typed, in any order, against the name, code,
 * location, category and notes, ignoring case and accents. A scanned or
 * typed barcode also matches its other form (UPC-A and EAN-13, see
 * barcode.ts).
 */
import { codeKey } from './barcode.ts';
import { isLow, type Item } from './stock.ts';

export type SortId = 'name' | 'qty' | 'low' | 'location' | 'recent';

export const SORTS: { id: SortId; label: string }[] = [
  { id: 'name', label: 'Name' },
  { id: 'low', label: 'Low first' },
  { id: 'qty', label: 'Quantity' },
  { id: 'location', label: 'Location' },
  { id: 'recent', label: 'Recent' },
];

export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

export function matches(item: Pick<Item, 'name' | 'code' | 'location' | 'category' | 'notes'>, query: string): boolean {
  const q = fold(query.trim());
  if (!q) return true;
  const key = codeKey(query);
  if (key && item.code && codeKey(item.code) === key) return true;
  const hay = fold([item.name, item.code ?? '', item.location, item.category, item.notes].join(' \u0001 '));
  return q.split(/\s+/).every((w) => hay.includes(w));
}

const byName = (a: Pick<Item, 'name'>, b: Pick<Item, 'name'>) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });

export function sortItems<T extends Item>(items: T[], sort: SortId): T[] {
  const list = [...items];
  switch (sort) {
    case 'qty':
      return list.sort((a, b) => a.qty - b.qty || byName(a, b));
    case 'low':
      return list.sort((a, b) => Number(isLow(b)) - Number(isLow(a)) || byName(a, b));
    case 'location':
      return list.sort((a, b) => (a.location || '￿').localeCompare(b.location || '￿') || byName(a, b));
    case 'recent':
      return list.sort((a, b) => b.updatedAt - a.updatedAt || byName(a, b));
    default:
      return list.sort(byName);
  }
}

export function searchItems<T extends Item>(items: T[], query: string, sort: SortId): T[] {
  return sortItems(
    items.filter((i) => matches(i, query)),
    sort
  );
}
