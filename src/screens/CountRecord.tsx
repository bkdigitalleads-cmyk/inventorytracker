import React, { useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useTheme, space, type } from '../theme';
import { useData } from '../data';
import { useApp } from '../state';
import { canSeeValue } from '../gates';
import { countTitle, diffs, summarize } from '../count';
import { formatQty, qtyWithUnit } from '../stock';
import { formatMoney } from '../money';
import { formatDate, formatTime } from '../format';
import { Bar, Bin, Go, Hint } from '../ui/Shelf';

/** A kept count: when it was applied, what was checked, and each difference. */
export default function CountRecord({ id, onBack, onExport }: { id: string; onBack: () => void; onExport: () => void }) {
  const theme = useTheme();
  const data = useData();
  const { isPro } = useApp();
  const loc = data.locale.tag;
  const count = data.counts.find((c) => c.id === id) ?? null;
  const lines = useMemo(() => (count ? diffs(count.lines, new Map(), true) : []), [count]);
  const s = summarize(lines);
  // Differences first, then the rest by name.
  const sorted = useMemo(() => [...lines].sort((a, b) => Number((b.diff ?? 0) !== 0) - Number((a.diff ?? 0) !== 0) || a.line.name.localeCompare(b.line.name)), [lines]);

  if (!count) {
    return (
      <View style={{ flex: 1 }}>
        <Bar theme={theme} onBack={onBack} />
        <Hint theme={theme} style={{ padding: space.l }}>
          This count is no longer here.
        </Hint>
      </View>
    );
  }
  const at = count.appliedAt ?? count.startedAt;

  return (
    <View style={{ flex: 1 }}>
      <Bar theme={theme} onBack={onBack} backLabel="Counts" />
      <FlatList
        data={sorted}
        keyExtractor={(d) => d.line.itemId}
        contentContainerStyle={styles.scroll}
        ListHeaderComponent={
          <View style={{ gap: space.m, paddingBottom: space.m }}>
            <Text style={[type.title, { color: theme.ink }]}>{countTitle(count.location)}</Text>
            <Hint theme={theme}>
              Applied {formatDate(at, loc)}, {formatTime(at, loc)}
            </Hint>
            <Text style={[type.strong, { color: theme.ink }]}>
              {s.counted === 1 ? '1 item checked' : `${s.counted} items checked`}, {s.differences === 0 ? 'no differences' : s.differences === 1 ? '1 difference' : `${s.differences} differences`}.
            </Text>
            {s.differences > 0 && canSeeValue(isPro) ? (
              <Hint theme={theme}>
                At cost: {s.valueCents >= 0 ? '+' : '−'}
                {formatMoney(Math.abs(s.valueCents), data.currency, loc)}
              </Hint>
            ) : null}
            <Go theme={theme} label="Share this count" icon="share" onPress={onExport} />
          </View>
        }
        renderItem={({ item, index }) => {
          const d = item.diff ?? 0;
          return (
            <Bin theme={theme} style={[styles.row, index > 0 && { marginTop: space.s }, d !== 0 && { borderColor: theme.ink, borderWidth: 2 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[type.strong, { color: theme.ink }]} numberOfLines={2}>
                  {item.line.name}
                </Text>
                <Text style={[type.small, { color: theme.inkSoft }]}>
                  Was {formatQty(item.onHand ?? 0, loc)}, counted {qtyWithUnit(item.line.counted ?? 0, item.line.unit, loc)}
                </Text>
              </View>
              {d === 0 ? (
                <Text style={[type.strong, { color: theme.inkSoft }]}>Same</Text>
              ) : (
                <Text style={[type.figure, { color: theme.ink }]}>{d > 0 ? `+${formatQty(d, loc)}` : `−${formatQty(-d, loc)}`}</Text>
              )}
            </Bin>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.l, paddingTop: space.s, paddingBottom: space.xxl },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, minHeight: 64 },
});
