import React, { useRef, useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { useTheme, space, type } from '../theme';
import { useData } from '../data';
import { useApp, ONBOARDED_KEY } from '../state';
import { canLock, FREE_ITEMS, lockActive } from '../gates';
import { restorePurchases } from '../purchases';
import { cancelTrialReminder } from '../reminder';
import { kvSet } from '../store';
import { checkCanLock } from '../Lock';
import { PRIVACY_URL, SUPPORT_EMAIL, SUPPORT_MAIL_URL, SUPPORT_URL, TERMS_URL } from '../links';
import Icon from '../ui/Icon';
import { Bin, Entry, Flip, Head, Hint, Label, Line } from '../ui/Shelf';

/**
 * The business name, Face ID lock, sharing, sample items, Pro, restore,
 * help and About. Test tools behind seven taps on the version line, in
 * test builds only.
 */
export default function Settings({ onExport, onReplayOnboarding }: { onExport: () => void; onReplayOnboarding: () => void }) {
  const theme = useTheme();
  const data = useData();
  const { isPro, setIsPro, askPro, testBuild, actFree, setActFree, say } = useApp();
  const [restoring, setRestoring] = useState(false);
  const [business, setBusiness] = useState(data.prefs.business);
  const [taps, setTaps] = useState(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const version = `${Constants.expoConfig?.version ?? '1.0.0'} (${Constants.expoConfig?.ios?.buildNumber ?? '1'})`;

  const restore = async () => {
    if (restoring) return;
    setRestoring(true);
    const res = await restorePurchases();
    setRestoring(false);
    if (res.ok) cancelTrialReminder();
    if (res.ok && res.isPro) {
      setIsPro(true);
      Alert.alert('Pro is back on', 'Unlimited items, every count, PDF and CSV, value totals and Face ID lock are open again.');
    } else if (res.ok) Alert.alert('Nothing to restore', 'This Apple ID has no Inventory Pro purchase.');
    else Alert.alert('Restore did not work', res.error ?? 'Try once more.');
  };

  const versionTap = () => {
    if (!testBuild) return;
    if (tapTimer.current) clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => setTaps(0), 2000);
    setTaps((t) => t + 1);
  };

  const setLock = async (v: boolean) => {
    if (!v) return data.setPrefs({ lockOn: false });
    if (!canLock(isPro) && !(await askPro('lock'))) return;
    const why = await checkCanLock();
    if (why) return say(why);
    data.setPrefs({ lockOn: true });
    say('Face ID lock is on.');
  };

  const keepName = () => {
    const b = business.trim();
    if (b !== data.prefs.business) {
      data.setPrefs({ business: b });
      say(b ? 'Business name saved.' : 'Business name cleared.');
    }
  };

  const removeSamples = () =>
    Alert.alert('Remove the sample items?', 'Items you added yourself stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const n = await data.removeSamples();
          say(n === 1 ? '1 sample item removed.' : `${n} sample items removed.`);
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={{ minHeight: 52, justifyContent: 'center' }}>
        <Head theme={theme}>Settings</Head>
      </View>

      <View style={{ gap: space.s }}>
        <Entry theme={theme} label="Business name" value={business} onChangeText={setBusiness} onEndEditing={keepName} onSubmitEditing={keepName} placeholder="Printed at the top of every sheet" maxLength={80} autoCapitalize="words" returnKeyType="done" />
        <Hint theme={theme}>At the top of every PDF. Nothing else is printed on it.</Hint>
      </View>

      <View>
        <Label theme={theme}>Stock sheets</Label>
        <Bin theme={theme}>
          <Line
            theme={theme}
            first
            icon="share"
            label="Share a stock sheet"
            sub="The stock list or the low stock list, as PDF or CSV"
            onPress={() => {
              // A name still being typed is kept first, so the sheet opens with it.
              keepName();
              onExport();
            }}
          />
        </Bin>
      </View>

      <View>
        <Label theme={theme}>Lock</Label>
        <Bin theme={theme}>
          <Flip theme={theme} first icon="lock" label="Face ID lock" sub={isPro ? 'Face ID each time Inventory opens' : 'Pro. Face ID each time Inventory opens'} value={lockActive(isPro, data.prefs.lockOn)} onChange={setLock} />
        </Bin>
      </View>

      <View>
        <Label theme={theme}>Sample items</Label>
        <Bin theme={theme}>
          {data.hasSamples ? (
            <Line theme={theme} first icon="trash" label="Remove the sample items" sub="Your own items stay" onPress={removeSamples} right={<View />} />
          ) : (
            <Line
              theme={theme}
              first
              icon="box"
              label="Add ten sample items"
              sub="A small shop's back room, to try things out. They count toward the free 25."
              onPress={() => data.addSample().then(() => say('Ten sample items added.'))}
              right={<View />}
            />
          )}
        </Bin>
      </View>

      <View>
        <Label theme={theme}>Pro</Label>
        <Bin theme={theme}>
          {isPro ? (
            <Line theme={theme} first icon="check" label="Inventory Pro is on" sub="Unlimited items, every count, PDF and CSV, value totals and Face ID lock" />
          ) : (
            <Line theme={theme} first icon="star" label="Inventory Pro" sub={`Up to ${FREE_ITEMS} items, stock in and out, the low list, scanning, your first count and first PDF are free. Pro adds the rest.`} onPress={() => askPro('pro')} />
          )}
          <Line theme={theme} icon="undo" label={restoring ? 'Restoring' : 'Restore purchases'} onPress={restore} right={<View />} />
        </Bin>
      </View>

      <View>
        <Label theme={theme}>Help</Label>
        <Bin theme={theme}>
          <Line theme={theme} first label="Questions and answers" sub="Scanning, counts, sheets and Pro" onPress={() => Linking.openURL(SUPPORT_URL)} />
          <Line theme={theme} label="Email support" sub={SUPPORT_EMAIL} hint="Opens Mail with the subject Inventory support" onPress={() => Linking.openURL(SUPPORT_MAIL_URL).catch(() => Alert.alert('Mail did not open', `Write to ${SUPPORT_EMAIL}.`))} />
          <Line theme={theme} label="Privacy Policy" onPress={() => Linking.openURL(PRIVACY_URL)} />
          <Line theme={theme} label="Terms of Use (EULA)" onPress={() => Linking.openURL(TERMS_URL)} />
        </Bin>
      </View>

      <View>
        <Label theme={theme}>About</Label>
        <Bin theme={theme} style={styles.about}>
          <Text style={[type.body, { color: theme.ink }]}>An inventory list for a small business: what you have, what is running low, counts and stock sheets.</Text>
          <Hint theme={theme}>No account. Your items, counts and photos stay on this iPhone and it works offline.</Hint>
          <Text style={[type.small, { color: theme.inkFaint, paddingVertical: space.xs }]} onPress={versionTap} accessibilityRole="text">
            Version {version}
          </Text>
        </Bin>
      </View>

      {testBuild && taps >= 7 ? (
        <View>
          <Label theme={theme}>Testing (test builds only)</Label>
          <Bin theme={theme}>
            <Line theme={theme} first label="Act as a free user" right={<Switch value={actFree} onValueChange={(v) => setActFree(v)} />} />
            <Line theme={theme} label="Add ten sample items" onPress={() => data.addSample().then(() => say('Ten sample items added.'))} right={<View />} />
            <Line theme={theme} label={`Add test items up to ${FREE_ITEMS}`} sub={`${data.items.length} now`} onPress={() => data.fillTo(FREE_ITEMS).then((n) => say(n === 0 ? `Already ${data.items.length} items.` : `${n} test items added.`))} right={<View />} />
            <Line theme={theme} label="Make the free PDF free again" sub={`${data.pdfsMade} PDF made`} onPress={() => data.resetPdfs().then(() => say('PDF counter reset.'))} right={<View />} />
            <Line
              theme={theme}
              label="Clear every item and count"
              danger
              onPress={() =>
                Alert.alert('Clear every item and count?', 'Test builds only.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Clear', style: 'destructive', onPress: () => data.clearAll().then(() => say('Cleared.')) },
                ])
              }
              right={<Icon name="trash" size={20} color={theme.danger} />}
            />
            <Line
              theme={theme}
              label="Show onboarding again"
              onPress={() => {
                kvSet(ONBOARDED_KEY, '0').catch(() => {});
                onReplayOnboarding();
              }}
              right={<View />}
            />
          </Bin>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.l, paddingTop: space.s, gap: space.xl, paddingBottom: space.xxl },
  about: { padding: space.l, gap: space.s },
});
