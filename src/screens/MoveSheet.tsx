import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme, space, type } from '../theme';
import { useData } from '../data';
import { formatShortDate, formatWeekday } from '../format';
import { backdatedOutWhy, earliestMoveTime, formatQty, IN_REASONS, OUT_REASONS, moveDays, moveDaysNote, parseQty, planMove, qtyWithUnit, unitFor, type Item, type Movement } from '../stock';
import { Bump, Choice, Entry, Go, Hint, Label, Sheet, type Work } from '../ui/Shelf';
import { nopeHaptic, savedHaptic } from '../ui/motion';

/**
 * Up to the last week as choices: Today, Yesterday, then weekday and date.
 * Build 2: none before the day the item was added or its last count
 * (src/stock.ts `moveDays`), so history in date order always starts with
 * "Started with".
 */
function dayChoices(now: number, earliest: number, locale: string) {
  return moveDays(now, earliest).map(({ back, t }) => ({ id: String(back), label: back === 0 ? 'Today' : back === 1 ? 'Yesterday' : `${formatWeekday(t, locale)} ${formatShortDate(t, locale)}`, t }));
}

/** Stock in or out: how many (big minus and plus, or typed), the day, and an optional reason. */
export default function MoveSheet({ item, moves, dir, onClose, onDone }: { item: Item | null; moves: Movement[]; dir: 'in' | 'out'; onClose: () => void; onDone: (text: string) => void }) {
  const theme = useTheme();
  const data = useData();
  const loc = data.locale.tag;
  const [text, setText] = useState('1');
  const [day, setDay] = useState('0');
  const [reason, setReason] = useState<string | null>(null);
  const [other, setOther] = useState('');
  const [work, setWork] = useState<Work>('idle');
  const [refused, setRefused] = useState<string | null>(null);
  const earliest = item ? earliestMoveTime(item.createdAt, moves) : 0;
  const days = useMemo(() => dayChoices(Date.now(), earliest, loc), [loc, item?.id, earliest]);
  // Build 3: says why the row is short (added or counted recently), so it never looks broken.
  const daysNote = useMemo(() => (item ? moveDaysNote(Date.now(), item.createdAt, moves) : null), [item?.id, item?.createdAt, moves]);

  useEffect(() => {
    if (!item) return;
    setText('1');
    setDay('0');
    setReason(null);
    setOther('');
    setWork('idle');
  }, [item?.id, dir]);
  useEffect(() => setRefused(null), [text, day, dir]);

  if (!item) return null;
  const amount = parseQty(text);
  const chosen = days.find((d) => d.id === day) ?? days[0];
  const t = chosen?.t ?? Date.now();
  const plan = planMove(item.qty, dir, amount, item.unit, loc);
  // An earlier day: what was on hand then, and every day after it, must cover what goes out.
  const why = !plan.ok ? plan.why : dir === 'out' && amount != null && t < Date.now() - 60_000 ? backdatedOutWhy(moves, item.qty, t, amount, item.unit, loc) : refused;
  const reasons = (dir === 'in' ? IN_REASONS : OUT_REASONS).map((r) => ({ id: r, label: r }));
  const set = (n: number) => setText(formatQty(Math.max(0, n), 'en-US').replace(/,/g, ''));
  const verb = dir === 'in' ? 'Add' : 'Take out';
  const label = amount != null && amount > 0 ? `${verb} ${formatQty(amount, loc)}` : verb;

  const save = async () => {
    setWork('busy');
    const res = await data.move({ itemId: item.id, dir, amount, t: chosen?.id === '0' ? Date.now() : t, reason: other.trim() || reason || '' });
    if (!res.ok) {
      setWork('idle');
      nopeHaptic();
      // Said under the amount, never a tap that does nothing.
      setRefused(res.why);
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
            maxFontSizeMultiplier={1}
            style={[styles.amount, { fontFamily: type.giant.fontFamily, letterSpacing: type.giant.letterSpacing, fontSize: amountSize(text), color: theme.ink, borderColor: theme.edge, backgroundColor: theme.card }]}
          />
          <Text style={[type.small, { color: theme.inkSoft }]}>{unitFor(amount ?? 0, item.unit)}</Text>
        </Bump>
        <Hint theme={theme} style={{ textAlign: 'center' }}>
          {plan.ok && !why ? `${qtyWithUnit(item.qty, item.unit, loc)} on hand now, ${qtyWithUnit(plan.after, item.unit, loc)} after.` : why}
        </Hint>
        <View>
          <Label theme={theme}>Day</Label>
          <Choice theme={theme} label="Day" options={days} value={day} onChange={setDay} />
          {daysNote ? <Hint theme={theme} style={{ marginTop: space.s }}>{daysNote}</Hint> : null}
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
        <Go theme={theme} label={label} icon={dir === 'in' ? 'in' : 'out'} onPress={save} why={why} work={work} />
      </View>
    </Sheet>
  );
}

/**
 * The amount's size: 72 points up to four characters, smaller after that so
 * a long number stays inside the box. Build 2: the box no longer takes the
 * giant style's line height. Atkinson's own line is 94 points tall at 72
 * points (ascent 984 and descent 316 per 1000), and the box gave it 80; on
 * iOS a one-line field with a line height shorter than the font's own
 * draws the text low and cuts its top off, which is what clipped the 7. With a fixed box height and no line height, iOS centers
 * the number in the box; it does not grow with Dynamic Type (already 72
 * points), so it stays centered at every text size.
 */
export function amountSize(text: string): number {
  const n = text.length;
  return n <= 4 ? 72 : n === 5 ? 60 : n === 6 ? 50 : 42;
}

const styles = StyleSheet.create({
  amount: { alignSelf: 'stretch', width: '100%', minWidth: 0, height: 96, textAlign: 'center', textAlignVertical: 'center', borderWidth: 1.5, borderRadius: 12, paddingVertical: 0, paddingHorizontal: space.s, includeFontPadding: false },
});
