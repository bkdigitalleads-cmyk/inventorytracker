import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme, space } from '../theme';
import { useData } from '../data';
import { useApp } from '../state';
import { canStartCount } from '../gates';
import { countTitle, diffs, progressLine, summarize } from '../count';
import { distinct } from '../stock';
import { formatMoment } from '../format';
import { Bin, Go, Head, Hint, Label, Line, Plain, Sheet } from '../ui/Shelf';

/** The count in progress, a way to start one, and every count kept. */
export default function Counts({ onCount, onRecord }: { onCount: () => void; onRecord: (id: string) => void }) {
  const theme = useTheme();
  const data = useData();
  const { isPro, askPro, say } = useApp();
  const [choosing, setChoosing] = useState(false);
  const loc = data.locale.tag;
  const places = useMemo(() => distinct(data.items.map((i) => i.location)), [data.items]);
  const open = data.open;
  const onHand = useMemo(() => new Map(data.items.map((i) => [i.id, i.qty])), [data.items]);

  const begin = async () => {
    if (!canStartCount(isPro, data.appliedCounts) && !(await askPro('count'))) return;
    if (places.length === 0) return start('');
    setChoosing(true);
  };

  const start = async (location: string) => {
    setChoosing(false);
    try {
      await data.startCount(location);
      onCount();
    } catch {
      // A tap never ends in nothing.
      say('The count did not start. Try again.');
    }
  };

  const discard = () =>
    Alert.alert('Throw away this count?', 'Nothing on your list changes. The numbers typed so far are lost.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Throw away', style: 'destructive', onPress: () => data.discardCount() },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={{ minHeight: 52, justifyContent: 'center' }}>
        <Head theme={theme}>Count</Head>
      </View>
      {open ? (
        <View style={{ gap: space.m }}>
          <Bin theme={theme}>
            <Line theme={theme} first icon="count" label={countTitle(open.location)} sub={`Started ${formatMoment(open.startedAt, Date.now(), loc)}. ${progressLine(summarize(diffs(open.lines, onHand)))}`} />
          </Bin>
          <Go theme={theme} label="Go on counting" icon="count" onPress={onCount} />
          <Plain theme={theme} label="Throw away this count" onPress={discard} />
        </View>
      ) : (
        <View style={{ gap: space.m }}>
          <Hint theme={theme}>Walk the shelves, type what is there, see what is different, and fix every number in one step.</Hint>
          <Go theme={theme} label="Start a count" icon="count" onPress={begin} why={data.items.length === 0 ? 'Add an item first. A count checks the items on your list.' : null} />
        </View>
      )}

      <View>
        <Label theme={theme}>Counts kept</Label>
        <Bin theme={theme}>
          {data.counts.length === 0 ? <Line theme={theme} first label="None yet" sub="Each applied count is kept here with its date and differences." /> : null}
          {data.counts.map((c, i) => {
            const s = summarize(diffs(c.lines, onHand, true));
            return <Line key={c.id} theme={theme} first={i === 0} label={countTitle(c.location)} sub={`${formatMoment(c.appliedAt ?? c.startedAt, Date.now(), loc)}. ${s.counted} checked, ${s.differences === 1 ? '1 difference' : `${s.differences} differences`}.`} onPress={() => onRecord(c.id)} />;
          })}
        </Bin>
      </View>

      <Sheet theme={theme} visible={choosing} onClose={() => setChoosing(false)} title="What to count">
        <Bin theme={theme} style={{ marginBottom: space.m }}>
          <Line theme={theme} first icon="box" label="Everything" sub={`${data.items.length} items`} onPress={() => start('')} />
          {places.map((p) => (
            <Line key={p} theme={theme} icon="pin" label={p} sub={`${data.items.filter((i) => i.location.trim().toLowerCase() === p.toLowerCase()).length} items`} onPress={() => start(p)} />
          ))}
        </Bin>
      </Sheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.l, paddingTop: space.s, gap: space.xl, paddingBottom: space.xxl },
});
