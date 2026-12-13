import React from 'react';
import { Text, View } from 'react-native';
import { useTheme, space, type, fonts } from '../theme';
import { useData } from '../data';
import { useApp } from '../state';
import { canAddItem } from '../gates';
import { qtyWithUnit, isLow, type Item } from '../stock';
import { Bin, Go, Hint, Line, LowTag, Plain, Sheet } from '../ui/Shelf';

export interface Found {
  code: string;
  items: Item[];
}

/**
 * What a scan found: one item (stock in, stock out, or open it), several
 * with the same code (pick one), or none (add an item with this code).
 */
export default function ScanResult({ found, onClose, onOpen, onMove, onAdd }: { found: Found | null; onClose: () => void; onOpen: (id: string) => void; onMove: (id: string, dir: 'in' | 'out') => void; onAdd: (code: string) => void }) {
  const theme = useTheme();
  const data = useData();
  const { isPro } = useApp();
  const loc = data.locale.tag;
  if (!found) return null;
  const one = found.items.length === 1 ? found.items[0] : null;

  return (
    <Sheet theme={theme} visible onClose={onClose} title={one ? 'Found' : found.items.length > 1 ? 'Which one?' : 'Not on your list'}>
      <View style={{ gap: space.l, paddingBottom: space.s }}>
        <Text style={[type.small, { color: theme.inkSoft }]} selectable>
          Code <Text style={{ fontFamily: fonts.code }}>{found.code}</Text>
        </Text>
        {one ? (
          <>
            <Bin theme={theme} style={{ padding: space.l, gap: space.xs }}>
              <Text style={[type.strong, { color: theme.ink, fontSize: 20, lineHeight: 26 }]}>{one.name}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                <Text style={[type.figure, { color: theme.ink }]}>{qtyWithUnit(one.qty, one.unit, loc)}</Text>
                <Text style={[type.small, { color: theme.inkSoft }]}>on hand</Text>
                {isLow(one) ? <LowTag theme={theme} small /> : null}
              </View>
              {one.location ? <Hint theme={theme}>{one.location}</Hint> : null}
            </Bin>
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Plain theme={theme} label="Stock out" icon="out" onPress={() => onMove(one.id, 'out')} why={one.qty <= 0 ? 'None on hand to take out.' : null} style={{ flex: 1 }} />
              <Plain theme={theme} label="Stock in" icon="in" onPress={() => onMove(one.id, 'in')} style={{ flex: 1 }} />
            </View>
            <Go theme={theme} label="Open item" onPress={() => onOpen(one.id)} />
          </>
        ) : found.items.length > 1 ? (
          <Bin theme={theme}>
            {found.items.map((i, n) => (
              <Line key={i.id} theme={theme} first={n === 0} label={i.name} sub={`${qtyWithUnit(i.qty, i.unit, loc)} on hand${i.location ? `, ${i.location}` : ''}`} onPress={() => onOpen(i.id)} />
            ))}
          </Bin>
        ) : (
          <>
            <Hint theme={theme}>No item has this code yet. Add one with it, or put the code on an item you already have from its Edit screen.</Hint>
            <Go theme={theme} label="Add item with this code" icon="plus" onPress={() => onAdd(found.code)} hint={canAddItem(isPro, data.items.length) ? undefined : 'The free plan holds 25 items. This opens Pro.'} />
          </>
        )}
        <Plain theme={theme} label="Scan another" icon="scan" onPress={onClose} />
      </View>
    </Sheet>
  );
}
