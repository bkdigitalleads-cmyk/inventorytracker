import React, { useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme, space, type, Theme } from '../theme';
import { useData } from '../data';
import { useApp } from '../state';
import { canSeeValue } from '../gates';
import { countTitle, diffs, nudge, progressLine, summarize, type LineDiff } from '../count';
import { formatQty, parseQty, qtyWithUnit } from '../stock';
import { formatMoney } from '../money';
import Icon from '../ui/Icon';
import { Bar, Bin, Choice, Go, Hint, Key, Plain, Press, Sheet, type Work } from '../ui/Shelf';
import { savedHaptic, tick } from '../ui/motion';

type Filter = 'todo' | 'all' | 'diff';

/**
 * Count mode: walk the shelves and enter what is there. Each line shows
 * what the app says is on hand and, once counted, the difference. Review
 * shows only the differences; Apply sets them all in one step.
 */
export default function CountMode({ onBack, onScan, onApplied, flash }: { onBack: () => void; onScan: () => void; onApplied: (id: string, res: { changed: number; checked: number }) => void; flash: string | null }) {
  const theme = useTheme();
  const data = useData();
  const { isPro } = useApp();
  const [filter, setFilter] = useState<Filter>('todo');
  const [reviewing, setReviewing] = useState(false);
  const [work, setWork] = useState<Work>('idle');
  const listRef = useRef<FlatList<LineDiff>>(null);
  const loc = data.locale.tag;
  const open = data.open;
  const onHand = useMemo(() => new Map(data.items.map((i) => [i.id, i.qty])), [data.items]);
  const all = useMemo(() => (open ? diffs(open.lines, onHand) : []), [open, onHand]);
  const s = summarize(all);
  // A line typed in stays in the "To count" list until the filter is changed, so it does not jump away mid-typing.
  const keep = useRef(new Set<string>());
  const shown = all.filter((d) => (filter === 'all' ? true : filter === 'diff' ? d.diff != null && d.diff !== 0 : d.line.counted == null || keep.current.has(d.line.itemId)));
  const changed = all.filter((d) => d.diff != null && d.diff !== 0);

  if (!open) {
    return (
      <View style={{ flex: 1 }}>
        <Bar theme={theme} onBack={onBack} />
        <Hint theme={theme} style={{ padding: space.l }}>
          No count is open.
        </Hint>
      </View>
    );
  }

  const apply = async () => {
    setWork('busy');
    const id = open.id;
    const res = await data.applyCount();
    if (!res) {
      setWork('idle');
      return;
    }
    savedHaptic();
    setWork('done');
    setTimeout(() => {
      setReviewing(false);
      onApplied(id, res);
    }, 450);
  };

  return (
    <View style={{ flex: 1 }}>
      <Bar theme={theme} onBack={onBack} backLabel="Count" title={countTitle(open.location)} right={<Key theme={theme} icon="scan" label="Scan to count" onPress={onScan} color={theme.accent} size={52} />} />
      <View style={styles.head}>
        <Text style={[type.strong, { color: theme.ink }]} accessibilityLiveRegion="polite">
          {progressLine(s)}
        </Text>
        {flash ? <Hint theme={theme}>{flash}</Hint> : null}
        <Choice
          theme={theme}
          label="Show"
          value={filter}
          onChange={(f) => {
            keep.current = new Set();
            setFilter(f);
            listRef.current?.scrollToOffset({ offset: 0, animated: false });
          }}
          options={[
            { id: 'todo', label: `To count ${s.lines - s.counted}` },
            { id: 'all', label: `All ${s.lines}` },
            { id: 'diff', label: `Differences ${s.differences}` },
          ]}
        />
      </View>
      <FlatList
        ref={listRef}
        data={shown}
        keyExtractor={(d) => d.line.itemId}
        contentContainerStyle={styles.list}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item }) => (
          <CountRow
            theme={theme}
            d={item}
            locale={loc}
            onSet={(v) => {
              keep.current.add(item.line.itemId);
              data.setCounted(item.line.itemId, v);
            }}
          />
        )}
        ListEmptyComponent={<Hint theme={theme} style={{ textAlign: 'center', padding: space.xl }}>{filter === 'todo' ? 'Every line is counted. Review the differences below.' : filter === 'diff' ? 'No differences so far.' : 'No items in this count.'}</Hint>}
      />
      <View style={[styles.foot, { borderTopColor: theme.edge, backgroundColor: theme.bg }]}>
        <Go theme={theme} label={s.counted === 0 ? 'Review' : changed.length === 0 ? 'Review, no differences' : changed.length === 1 ? 'Review 1 difference' : `Review ${changed.length} differences`} onPress={() => setReviewing(true)} why={s.counted === 0 ? 'Count at least one item first.' : null} />
      </View>

      <Sheet theme={theme} visible={reviewing} onClose={() => work !== 'busy' && setReviewing(false)} title="Review">
        <View style={{ gap: space.l, paddingBottom: space.s }}>
          <Hint theme={theme}>
            {s.counted} counted. {changed.length === 0 ? 'Every counted number matches.' : `Apply sets ${changed.length === 1 ? 'this item' : `these ${changed.length} items`} to what you counted, records each change in its history, and keeps this count with today's date.`} Items you did not count stay as they are.
          </Hint>
          {changed.length > 0 ? (
            <Bin theme={theme}>
              {changed.map((d, i) => (
                <View key={d.line.itemId} style={[styles.diffLine, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.rule }]}>
                  <Text style={[type.strong, { color: theme.ink, flex: 1 }]} numberOfLines={2}>
                    {d.line.name}
                  </Text>
                  <Text style={[type.small, { color: theme.inkSoft }]}>
                    {formatQty(d.onHand ?? 0, loc)} to {formatQty(d.line.counted ?? 0, loc)}
                  </Text>
                  <DiffBadge theme={theme} diff={d.diff} locale={loc} />
                </View>
              ))}
            </Bin>
          ) : null}
          {changed.length > 0 && canSeeValue(isPro) ? <Hint theme={theme}>At cost: {s.valueCents >= 0 ? '+' : '−'}{formatMoney(Math.abs(s.valueCents), data.currency, loc)}</Hint> : null}
          <Go theme={theme} label="Apply count" icon="check" onPress={apply} work={work} />
          <Plain theme={theme} label="Keep counting" onPress={() => setReviewing(false)} why={work === 'busy' ? 'Applying the count.' : null} />
        </View>
      </Sheet>
    </View>
  );
}

function CountRow({ theme, d, locale, onSet }: { theme: Theme; d: LineDiff; locale: string; onSet: (v: number | null) => void }) {
  const [text, setText] = useState(d.line.counted == null ? '' : formatQty(d.line.counted, 'en-US').replace(/,/g, ''));
  const [last, setLast] = useState(d.line.counted);
  // A scan or a plus outside this field moves the number: follow it.
  if (d.line.counted !== last) {
    setLast(d.line.counted);
    setText(d.line.counted == null ? '' : formatQty(d.line.counted, 'en-US').replace(/,/g, ''));
  }
  const bump = (by: number) => {
    tick();
    onSet(nudge(d.line.counted, by));
  };
  return (
    <View style={[styles.row, { backgroundColor: theme.card, borderColor: d.diff != null && d.diff !== 0 ? theme.ink : theme.edge, borderWidth: d.diff != null && d.diff !== 0 ? 2 : 1 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
        <View style={{ flex: 1 }}>
          <Text style={[type.strong, { color: theme.ink }]} numberOfLines={2}>
            {d.line.name}
          </Text>
          <Text style={[type.small, { color: theme.inkSoft }]} numberOfLines={1}>
            {d.onHand == null ? 'Deleted from your list' : `On hand ${qtyWithUnit(d.onHand, d.line.unit, locale)}`}
            {d.line.location ? `  ·  ${d.line.location}` : ''}
          </Text>
        </View>
        <DiffBadge theme={theme} diff={d.diff} locale={locale} />
      </View>
      <View style={styles.controls}>
        <Press onPress={() => bump(-1)} style={[styles.small, { backgroundColor: theme.well, borderColor: theme.edge }]} accessibilityRole="button" accessibilityLabel={`One less, ${d.line.name}`}>
          <Icon name="minus" size={26} color={theme.ink} weight={3} />
        </Press>
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t);
            if (!t.trim()) onSet(null);
            else {
              const n = parseQty(t);
              if (n != null && n >= 0) onSet(n);
            }
          }}
          placeholder="Count"
          placeholderTextColor={theme.inkFaint}
          keyboardType="decimal-pad"
          selectTextOnFocus
          accessibilityLabel={`Counted, ${d.line.name}`}
          style={[type.figure, styles.field, { color: theme.ink, borderColor: theme.edge, backgroundColor: theme.bg }]}
        />
        <Press onPress={() => bump(1)} style={[styles.small, { backgroundColor: theme.accent, borderColor: theme.accent }]} accessibilityRole="button" accessibilityLabel={`One more, ${d.line.name}`}>
          <Icon name="plus" size={26} color={theme.onAccent} weight={3} />
        </Press>
        {d.line.counted == null && d.onHand != null ? (
          <Press onPress={() => onSet(d.onHand)} style={[styles.same, { borderColor: theme.edge }]} accessibilityRole="button" accessibilityLabel={`Same as on hand, ${formatQty(d.onHand, locale)}`}>
            <Text style={[type.small, { color: theme.ink, fontFamily: type.strong.fontFamily }]}>Same</Text>
          </Press>
        ) : null}
      </View>
    </View>
  );
}

function DiffBadge({ theme, diff, locale }: { theme: Theme; diff: number | null; locale: string }) {
  if (diff == null) return null;
  if (diff === 0)
    return (
      <View style={[styles.badge, { borderColor: theme.edge }]} accessible accessibilityLabel="Matches">
        <Icon name="check" size={18} color={theme.ink} weight={2.6} />
      </View>
    );
  return (
    <View style={[styles.badge, { backgroundColor: theme.solid, borderColor: theme.solid }]} accessible accessibilityLabel={`${diff > 0 ? 'Over' : 'Short'} by ${formatQty(Math.abs(diff), locale)}`}>
      <Text style={[type.strong, { color: theme.onSolid, fontSize: 17 }]}>{diff > 0 ? `+${formatQty(diff, locale)}` : `−${formatQty(-diff, locale)}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: space.l, gap: space.s, paddingBottom: space.m },
  list: { paddingHorizontal: space.l, gap: space.s, paddingBottom: space.xl },
  row: { borderRadius: 10, padding: space.m, gap: space.s },
  controls: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  small: { width: 56, height: 56, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  field: { width: 104, height: 56, textAlign: 'center', borderWidth: 1.5, borderRadius: 10, paddingVertical: 0 },
  same: { minHeight: 56, paddingHorizontal: space.m, borderRadius: 12, borderWidth: 1.5, justifyContent: 'center' },
  badge: { minWidth: 48, minHeight: 32, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.s },
  foot: { borderTopWidth: 1, padding: space.l, paddingBottom: space.m },
  diffLine: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 56, paddingHorizontal: space.l, paddingVertical: space.s },
});
