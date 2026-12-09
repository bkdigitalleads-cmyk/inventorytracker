import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Theme, space, type } from '../theme';
import Icon, { IconName } from './Icon';
import { Press } from './Shelf';
import { tick } from './motion';

export type Tab = 'stock' | 'low' | 'counts' | 'settings';

const LEFT: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'stock', label: 'Stock', icon: 'box' },
  { id: 'low', label: 'Low', icon: 'low' },
];
const RIGHT: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'counts', label: 'Count', icon: 'count' },
  { id: 'settings', label: 'Settings', icon: 'gear' },
];

/** Four tabs with the scan key in the middle, where a thumb rests. The Low tab shows how many are low. */
export default function Tabs({ theme, tab, onTab, onScan, low }: { theme: Theme; tab: Tab; onTab: (t: Tab) => void; onScan: () => void; low: number }) {
  const insets = useSafeAreaInsets();
  const one = (t: { id: Tab; label: string; icon: IconName }) => {
    const on = t.id === tab;
    return (
      <Press
        key={t.id}
        onPress={() => {
          if (!on) tick();
          onTab(t.id);
        }}
        style={styles.tab}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={t.id === 'low' && low > 0 ? `${t.label}, ${low}` : t.label}
      >
        <View>
          <Icon name={t.icon} size={26} color={on ? theme.ink : theme.inkFaint} weight={on ? 2.4 : 2} />
          {t.id === 'low' && low > 0 ? (
            <View style={[styles.badge, { backgroundColor: theme.solid, borderColor: theme.card }]}>
              <Text style={[styles.badgeText, { color: theme.onSolid }]}>{low > 99 ? '99' : low}</Text>
            </View>
          ) : null}
        </View>
        <Text style={[type.small, { fontSize: 13, color: on ? theme.ink : theme.inkFaint, fontFamily: on ? type.strong.fontFamily : type.small.fontFamily }]}>{t.label}</Text>
      </Press>
    );
  };
  return (
    <View style={[styles.bar, { backgroundColor: theme.card, borderTopColor: theme.edge, paddingBottom: Math.max(insets.bottom - 6, space.s) }]} accessibilityRole="tablist">
      {LEFT.map(one)}
      <Press onPress={onScan} style={[styles.scan, { backgroundColor: theme.accent }]} pressedStyle={{ opacity: 0.85 }} accessibilityRole="button" accessibilityLabel="Scan a barcode">
        <Icon name="scan" size={30} color={theme.onAccent} weight={2.4} />
        <Text style={[type.small, { fontSize: 13, color: theme.onAccent, fontFamily: type.strong.fontFamily }]}>Scan</Text>
      </Press>
      {RIGHT.map(one)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, paddingTop: space.s, paddingHorizontal: space.s },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 56, gap: 2 },
  scan: { width: 84, height: 64, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginHorizontal: space.xs, gap: 1 },
  badge: { position: 'absolute', top: -6, right: -14, minWidth: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { fontSize: 12, fontFamily: 'ANT-Bold' },
});
