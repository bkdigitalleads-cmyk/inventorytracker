import React, { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme, space, type, fonts, Theme } from '../theme';
import { useData } from '../data';
import { useApp } from '../state';
import { canSeeValue } from '../gates';
import { formatMoment } from '../format';
import { formatMoney } from '../money';
import { codeLabel } from '../barcode';
import { formatQty, isLow, moveTitle, perUnit, qtyWithUnit, shortBy, unitFor, type Movement } from '../stock';
import { photoUri } from '../photos';
import { Bar, Bin, Bump, Hint, Key, Label, Line, LowTag, Plain } from '../ui/Shelf';
import MoveSheet from './MoveSheet';

/** One item: the quantity, big, with minus and plus for stock out and in; its details; and its history. */
export default function ItemScreen({ id, onBack, onEdit, startMove }: { id: string; onBack: () => void; onEdit: () => void; startMove?: 'in' | 'out' }) {
  const theme = useTheme();
  const data = useData();
  const { isPro, askPro, say } = useApp();
  const item = data.items.find((i) => i.id === id) ?? null;
  const [moves, setMoves] = useState<Movement[]>([]);
  const [moving, setMoving] = useState<'in' | 'out' | null>(startMove ?? null);
  const loc = data.locale.tag;
  const money = (c: number) => formatMoney(c, data.currency, loc);

  const load = useCallback(() => {
    data.history(id).then(setMoves).catch(() => setMoves([]));
  }, [data, id]);
  useEffect(load, [load, item?.qty, item?.updatedAt]);

  if (!item) {
    return (
      <View style={{ flex: 1 }}>
        <Bar theme={theme} onBack={onBack} />
        <Hint theme={theme} style={{ padding: space.l }}>
          This item was deleted.
        </Hint>
      </View>
    );
  }
  const low = isLow(item);
  const uri = photoUri(item.photo);
  const order = shortBy(item);

  return (
    <View style={{ flex: 1 }}>
      <Bar theme={theme} onBack={onBack} title="Item" right={<Key theme={theme} icon="edit" label="Edit item" onPress={onEdit} />} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.top}>
          {uri ? <Image source={{ uri }} style={[styles.photo, { borderColor: theme.edge }]} accessibilityLabel={`Photo of ${item.name}`} /> : null}
          <View style={{ flex: 1, gap: space.xs }}>
            <Text style={[type.title, { color: theme.ink, fontSize: 26, lineHeight: 31 }]} accessibilityRole="header">
              {item.name}
            </Text>
            {item.code ? (
              <Text style={[type.small, { color: theme.inkSoft }]} selectable>
                {codeLabel(item.code)} <Text style={{ fontFamily: fonts.code }}>{item.code}</Text>
              </Text>
            ) : null}
            {item.location || item.category ? <Text style={[type.small, { color: theme.inkSoft }]}>{[item.location, item.category].filter(Boolean).join('  ·  ')}</Text> : null}
          </View>
        </View>

        <Bin theme={theme} style={styles.qtyBin}>
          <Bump theme={theme} label={item.name} onMinus={() => setMoving('out')} onPlus={() => setMoving('in')} minusWhy={item.qty <= 0 ? 'None on hand to take out.' : null}>
            <View style={{ alignItems: 'center' }} accessible accessibilityLabel={`${qtyWithUnit(item.qty, item.unit, loc)} on hand${low ? ', low stock' : ''}`}>
              <Text style={[type.giant, { color: theme.ink }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatQty(item.qty, loc)}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                <Text style={[type.small, { color: theme.inkSoft }]}>{item.unit === 'each' ? 'on hand' : `${unitFor(item.qty, item.unit)} on hand`}</Text>
                {low ? <LowTag theme={theme} small /> : null}
              </View>
            </View>
          </Bump>
          <View style={styles.moveRow}>
            <Plain theme={theme} label="Stock out" icon="out" onPress={() => setMoving('out')} why={item.qty <= 0 ? 'None on hand to take out.' : null} style={{ flex: 1 }} />
            <Plain theme={theme} label="Stock in" icon="in" onPress={() => setMoving('in')} style={{ flex: 1 }} />
          </View>
        </Bin>

        <View>
          <Label theme={theme}>Details</Label>
          <Bin theme={theme}>
            <Line theme={theme} first label="Reorder level" sub={item.reorderAt == null ? 'Not set. Set one to see this item on the low stock list.' : low && order != null ? `${formatQty(item.reorderAt, loc)}. Order at least ${formatQty(order, loc)}.` : formatQty(item.reorderAt, loc)} />
            <Line theme={theme} label="Cost" sub={item.cost == null ? 'Not set' : `${money(item.cost)} ${perUnit(item.unit)}`} />
            <Line theme={theme} label="Price" sub={item.price == null ? 'Not set' : `${money(item.price)} ${perUnit(item.unit)}`} />
            {item.cost != null ? (
              canSeeValue(isPro) ? (
                <Line theme={theme} label="Value at cost" sub={money(Math.round(Math.max(0, item.qty) * item.cost))} />
              ) : (
                <Line theme={theme} label="Value at cost" sub="Pro" onPress={() => askPro('value')} />
              )
            ) : null}
            {item.notes ? <Line theme={theme} label="Notes" sub={item.notes} /> : null}
          </Bin>
        </View>

        <View>
          <Label theme={theme}>History</Label>
          <Bin theme={theme}>
            {moves.length === 0 ? <Line theme={theme} first label="Nothing yet" /> : null}
            {moves.map((m, i) => (
              <HistoryLine key={m.id} theme={theme} m={m} first={i === 0} unit={item.unit} locale={loc} />
            ))}
          </Bin>
        </View>
      </ScrollView>
      <MoveSheet
        item={moving ? item : null}
        moves={moves}
        dir={moving ?? 'in'}
        onClose={() => setMoving(null)}
        onDone={(text) => {
          setMoving(null);
          say(text);
        }}
      />
    </View>
  );
}

function HistoryLine({ theme, m, first, unit, locale }: { theme: Theme; m: Movement; first: boolean; unit: string; locale: string }) {
  return (
    <View style={[styles.hist, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.rule }]} accessible accessibilityLabel={`${moveTitle(m, unit, locale)}, ${formatMoment(m.t, Date.now(), locale)}, ${qtyWithUnit(m.after, unit, locale)} after`}>
      <View style={{ flex: 1 }}>
        <Text style={[type.strong, { color: theme.ink }]}>{moveTitle(m, unit, locale)}</Text>
        <Text style={[type.small, { color: theme.inkSoft }]}>{formatMoment(m.t, Date.now(), locale)}</Text>
      </View>
      <Text style={[type.figure, { color: theme.inkSoft, fontSize: 20 }]}>{formatQty(m.after, locale)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.l, paddingTop: space.s, gap: space.xl, paddingBottom: space.xxl },
  top: { flexDirection: 'row', gap: space.m, alignItems: 'center' },
  photo: { width: 84, height: 84, borderRadius: 10, borderWidth: 1 },
  qtyBin: { padding: space.l, gap: space.l },
  moveRow: { flexDirection: 'row', gap: space.s },
  hist: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 60, paddingHorizontal: space.l, paddingVertical: space.s },
});
