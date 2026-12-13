import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useTheme, space, type, fonts, Theme } from '../theme';
import { useData } from '../data';
import { useApp } from '../state';
import { canSeeValue, itemsLeftLine } from '../gates';
import { formatQty, isLow, lowLine, qtyWithUnit, totals, unitFor, type Item } from '../stock';
import { formatMoney } from '../money';
import { searchItems, SORTS, type SortId } from '../search';
import Icon from '../ui/Icon';
import { Bin, Choice, Entry, Go, Head, Hint, Key, LowTag, Plain, Press, Sheet } from '../ui/Shelf';

/** Home: the totals, search and sort, the low stock line, and every item with its quantity. */
export default function StockList({ onOpen, onAdd, onLow, onExport }: { onOpen: (id: string) => void; onAdd: () => void; onLow: () => void; onExport: () => void }) {
  const theme = useTheme();
  const data = useData();
  const { isPro, askPro } = useApp();
  const [q, setQ] = useState('');
  const [sorting, setSorting] = useState(false);
  const loc = data.locale.tag;
  const t = useMemo(() => totals(data.items), [data.items]);
  const list = useMemo(() => searchItems(data.items, q, data.prefs.sort), [data.items, q, data.prefs.sort]);
  const footer = itemsLeftLine(isPro, data.items.length);

  if (data.items.length === 0) return <Empty theme={theme} onAdd={onAdd} onSample={() => data.addSample()} />;

  const header = (
    <View style={{ gap: space.m, paddingBottom: space.m }}>
      <View style={styles.titleRow}>
        <Head theme={theme} style={{ flex: 1 }}>
          Stock
        </Head>
        <Key theme={theme} icon="share" label="Share the stock list" onPress={onExport} size={52} />
        <Key theme={theme} icon="plus" label="Add item" onPress={onAdd} size={52} filled />
      </View>
      <View style={styles.totals}>
        <Total theme={theme} label="Items" value={formatQty(t.items, loc)} />
        <Total theme={theme} label="Units" value={formatQty(t.units, loc)} />
        {canSeeValue(isPro) ? (
          <Total theme={theme} label="At cost" value={formatMoney(t.valueCents, data.currency, loc)} />
        ) : (
          <Press onPress={() => askPro('value')} style={{ flex: 1.3 }} accessibilityRole="button" accessibilityLabel="Value at cost. Pro." pressedStyle={{ opacity: 0.6 }}>
            <Total theme={theme} label="At cost" value="Pro" locked />
          </Press>
        )}
      </View>
      {t.low > 0 ? (
        <Press onPress={onLow} style={[styles.lowBar, { backgroundColor: theme.solid }]} pressedStyle={{ opacity: 0.85 }} accessibilityRole="button" accessibilityHint="Opens the low stock list">
          <Icon name="low" size={22} color={theme.onSolid} />
          <Text style={[type.strong, { color: theme.onSolid, flex: 1, fontSize: 16 }]}>{lowLine(t.low)}</Text>
          <Icon name="chevron" size={18} color={theme.onSolid} />
        </Press>
      ) : null}
      <View style={styles.searchRow}>
        <View style={{ flex: 1 }}>
          <Entry theme={theme} value={q} onChangeText={setQ} placeholder="Search name, code, place" returnKeyType="search" autoCorrect={false} clearButtonMode="while-editing" accessibilityLabel="Search" right={<Icon name="search" size={20} color={theme.inkFaint} />} />
        </View>
        <Key theme={theme} icon="sort" label={`Sort: ${SORTS.find((s) => s.id === data.prefs.sort)?.label}`} onPress={() => setSorting(true)} size={54} filled />
      </View>
      {q && list.length === 0 ? <Hint theme={theme}>Nothing matches “{q}”.</Hint> : null}
    </View>
  );

  return (
    <>
      <FlatList
        data={list}
        keyExtractor={(i) => i.id}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => <ItemRow theme={theme} item={item} first={index === 0} last={index === list.length - 1} locale={loc} onPress={() => onOpen(item.id)} />}
        ListFooterComponent={footer ? <Hint theme={theme} style={{ textAlign: 'center', marginTop: space.l }}>{footer}</Hint> : null}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      />
      <Sheet theme={theme} visible={sorting} onClose={() => setSorting(false)} title="Sort by">
        <View style={{ paddingBottom: space.m }}>
          <Choice
            theme={theme}
            label="Sort by"
            options={SORTS}
            value={data.prefs.sort}
            onChange={(v: SortId) => {
              data.setPrefs({ sort: v });
              setSorting(false);
            }}
          />
        </View>
      </Sheet>
    </>
  );
}

function Total({ theme, label, value, locked = false }: { theme: Theme; label: string; value: string; locked?: boolean }) {
  return (
    <View style={[styles.total, { backgroundColor: theme.card, borderColor: theme.edge }]} accessible accessibilityLabel={`${label}, ${value}`}>
      <Text style={[type.label, { color: theme.inkSoft, fontSize: 11 }]}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {locked ? <Icon name="lock" size={16} color={theme.inkSoft} /> : null}
        <Text style={[type.figure, { color: locked ? theme.inkSoft : theme.ink, fontSize: 22 }]} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
      </View>
    </View>
  );
}

export function ItemRow({ theme, item, first, last, locale, onPress, right }: { theme: Theme; item: Item; first: boolean; last: boolean; locale: string; onPress: () => void; right?: React.ReactNode }) {
  const low = isLow(item);
  const sub = [item.location, item.code].filter(Boolean).join('  ·  ');
  return (
    <Press
      onPress={onPress}
      style={[styles.row, { backgroundColor: theme.card, borderColor: theme.edge }, first && styles.rowFirst, last && styles.rowLast, !first && { borderTopWidth: 0 }]}
      pressedStyle={{ backgroundColor: theme.pressed }}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${qtyWithUnit(item.qty, item.unit, locale)}${low ? ', low stock' : ''}${sub ? `, ${sub}` : ''}`}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.strong, { color: theme.ink }]} numberOfLines={2}>
          {item.name}
        </Text>
        {sub ? (
          <Text style={[type.small, { color: theme.inkSoft }]} numberOfLines={1}>
            {item.location}
            {item.location && item.code ? '  ·  ' : ''}
            {/* Codes keep the slashed zero (fonts.code). */}
            {item.code ? <Text style={{ fontFamily: fonts.code }}>{item.code}</Text> : null}
          </Text>
        ) : null}
      </View>
      {right ?? (
        <View style={styles.qty}>
          {low ? <LowTag theme={theme} small /> : null}
          <Text style={[type.figure, { color: theme.ink }]}>{formatQty(item.qty, locale)}</Text>
          <Text style={[type.small, { color: theme.inkSoft, fontSize: 13 }]}>{unitFor(item.qty, item.unit)}</Text>
        </View>
      )}
    </Press>
  );
}

function Empty({ theme, onAdd, onSample }: { theme: Theme; onAdd: () => void; onSample: () => void }) {
  return (
    <View style={styles.empty}>
      <Head theme={theme}>Stock</Head>
      <View style={{ flex: 1, justifyContent: 'center', gap: space.l }}>
        <Bin theme={theme} style={{ padding: space.xl, alignItems: 'center', gap: space.m }}>
          <Icon name="box" size={56} color={theme.ink} weight={1.8} />
          <Text style={[type.strong, { color: theme.ink, textAlign: 'center', fontSize: 20, lineHeight: 26 }]}>Add your first item to start counting.</Text>
          <Hint theme={theme} style={{ textAlign: 'center' }}>
            A name and how many you have is enough. Add a barcode, a place and a reorder level when you like.
          </Hint>
        </Bin>
        <Go theme={theme} label="Add item" icon="plus" onPress={onAdd} />
        <Plain theme={theme} label="Try it with sample items" onPress={onSample} hint="Adds ten made-up items. Remove them in Settings." />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.l, paddingTop: space.s, paddingBottom: space.xxl },
  titleRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: space.xs },
  totals: { flexDirection: 'row', gap: space.s },
  total: { flex: 1, borderWidth: 1, borderRadius: 10, paddingHorizontal: space.m, paddingVertical: space.s, gap: 2 },
  lowBar: { flexDirection: 'row', alignItems: 'center', gap: space.m, borderRadius: 10, paddingHorizontal: space.l, minHeight: 56, paddingVertical: space.s },
  searchRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 68, paddingHorizontal: space.l, paddingVertical: space.m, borderWidth: 1 },
  rowFirst: { borderTopLeftRadius: 10, borderTopRightRadius: 10 },
  rowLast: { borderBottomLeftRadius: 10, borderBottomRightRadius: 10 },
  qty: { alignItems: 'flex-end', minWidth: 64 },
  empty: { flex: 1, padding: space.l, paddingTop: space.s, paddingBottom: space.xl },
});
