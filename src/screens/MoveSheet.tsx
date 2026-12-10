import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme, space, type } from '../theme';
import { useData } from '../data';
import { formatShortDate, formatWeekday } from '../format';
import { formatQty, IN_REASONS, OUT_REASONS, parseQty, planMove, qtyWithUnit, unitFor, type Item } from '../stock';
import { Bump, Choice, Entry, Go, Hint, Label, Sheet, type Work } from '../ui/Shelf';
import { nopeHaptic, savedHaptic } from '../ui/motion';

const DAY = 86_400_000;

/** The last week as choices: Today, Yesterday, then weekday and date. */
function dayChoices(now: number, locale: string) {
  return Array.from({ length: 7 }, (_, i) => {
    // The same time of day, i days back, so entries on one day stay in order.
    const t = now - i * DAY;
    return { id: String(i), label: i === 0 ? 'Today' : i === 1 ? 'Yesterday' : `${formatWeekday(t, locale)} ${formatShortDate(t, locale)}`, t };
  });
}

/** Stock in or out: how many (big minus and plus, or typed), the day, and an optional reason. */
export default function MoveSheet({ item, dir, onClose, onDone }: { item: Item | null; dir: 'in' | 'out'; onClose: () => void; onDone: (text: string) => void }) {
  const theme = useTheme();
  const data = useData();
  const loc = data.locale.tag;
  const [text, setText] = useState('1');
  const [day, setDay] = useState('0');
  const [reason, setReason] = useState<string | null>(null);
  const [other, setOther] = useState('');
  const [work, setWork] = useState<Work>('idle');
  const days = useMemo(() => dayChoices(Date.now(), loc), [loc, item?.id]);

  useEffect(() => {
    if (!item) return;
    setText('1');
    setDay('0');
    setReason(null);
    setOther('');
    setWork('idle');
  }, [item?.id, dir]);

  if (!item) return null;
  const amount = parseQty(text);
  const plan = planMove(item.qty, dir, amount, item.unit, loc);
  const reasons = (dir === 'in' ? IN_REASONS : OUT_REASONS).map((r) => ({ id: r, label: r }));
  const set = (n: number) => setText(formatQty(Math.max(0, n), 'en-US').replace(/,/g, ''));
  const verb = dir === 'in' ? 'Add' : 'Take out';
  const label = amount != null && amount > 0 ? `${verb} ${formatQty(amount, loc)}` : verb;

  const save = async () => {
    setWork('busy');
    const back = Number(day) || 0;
    const t = Date.now() - back * DAY;
    const res = await data.move({ itemId: item.id, dir, amount, t, reason: other.trim() || reason || '' });
    if (!res.ok) {
      setWork('idle');
      nopeHaptic();
      return;
    }
    savedHaptic();
    setWork('done');
    setTimeout(() => onDone(`${dir === 'in' ? 'Added' : 'Took out'} ${qtyWithUnit(Math.abs(res.move.delta), item.unit, loc)}. ${qtyWithUnit(res.item.qty, item.unit, loc)} on hand.`), 350);
  };

  return (
    <Sheet theme={theme} visible onClose={onClose} title={dir === 'in' ? 'Stock in' : 'Stock out'}>
      <View style={{ gap: space.l, paddingBottom: space.s }}>
        <Text style={[type.strong, { color: theme.ink }]} numberOfLines={2}>
          {item.name}
        </Text>
        <Bump
          theme={theme}
          label="amount"
          onMinus={() => set((amount ?? 1) - 1)}
          onPlus={() => set((amount ?? 0) + 1)}
          minusWhy={amount != null && amount <= 1 ? 'The amount is at least 1. Type a smaller part, like 0.5, if you need one.' : null}
        >
          <TextInput
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            selectTextOnFocus
            accessibilityLabel={`How many to ${dir === 'in' ? 'add' : 'take out'}`}
            style={[type.giant, styles.amount, { color: theme.ink, borderColor: theme.edge, backgroundColor: theme.card }]}
          />
          <Text style={[type.small, { color: theme.inkSoft }]}>{unitFor(amount ?? 0, item.unit)}</Text>
        </Bump>
        <Hint theme={theme} style={{ textAlign: 'center' }}>
          {plan.ok ? `${qtyWithUnit(item.qty, item.unit, loc)} on hand now, ${qtyWithUnit(plan.after, item.unit, loc)} after.` : plan.why}
        </Hint>
        <View>
          <Label theme={theme}>Day</Label>
          <Choice theme={theme} label="Day" options={days} value={day} onChange={setDay} />
        </View>
        <View>
          <Label theme={theme}>Reason, if you like</Label>
          <Choice
            theme={theme}
            label="Reason"
            options={reasons}
            value={reason}
            onChange={(r) => {
              setReason(r === reason ? null : r);
              setOther('');
            }}
          />
          <View style={{ marginTop: space.s }}>
            <Entry theme={theme} value={other} onChangeText={setOther} placeholder="Or type one" maxLength={60} returnKeyType="done" accessibilityLabel="Another reason" />
          </View>
        </View>
        <Go theme={theme} label={label} icon={dir === 'in' ? 'in' : 'out'} onPress={save} why={plan.ok ? null : plan.why} work={work} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  amount: { alignSelf: 'stretch', width: '100%', minWidth: 0, textAlign: 'center', borderWidth: 1.5, borderRadius: 12, paddingVertical: 0, paddingHorizontal: space.m },
});
