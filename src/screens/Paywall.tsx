import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Keyboard, Linking, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PurchasesOffering, PurchasesPackage } from 'react-native-purchases';
import { useTheme, radius, space, type, Theme } from '../theme';
import { useApp } from '../state';
import type { PaywallReason } from '../gates';
import { FREE_ITEMS } from '../gates';
import { getOffering, purchasePackage, restorePurchases, isBillingAvailable } from '../purchases';
import { getTrialEligibleIds, trialLabel } from '../trial';
import { cancelTrialReminder, scheduleTrialReminderIfTrial } from '../reminder';
import { disclosureText, planOrder, planTitle, planTypeOf, preselect, yearlySavingPct, type PlanType } from '../offer';
import { TERMS_URL } from '../links';
import Icon, { type IconName } from '../ui/Icon';
import { Go, Key, Plain, Press, type Work } from '../ui/Shelf';
import { COVER_FADE_MS, savedHaptic } from '../ui/motion';
import { withTimeout } from '../proGate';

/** On the first-launch upgrade screen the close button appears after this delay. */
const ONBOARDING_CLOSE_DELAY_MS = 3000;
/** Text in the pinned bar grows at most this much with large Dynamic Type, so Continue stays on screen. */
const BAR_TEXT_SCALE = 1.3;
/** How long the upgrade screen waits for the App Store before it says so (and offers Try again). */
const STORE_WAIT_MS = 10000;

/** The headline and one line, by why the upgrade screen opened. */
export const REASON: Record<PaywallReason, { title: string; line: string }> = {
  items: { title: 'Add every item you stock.', line: `The free plan keeps ${FREE_ITEMS} items. Pro has no limit.` },
  count: { title: 'Count the shelves as often as you like.', line: 'Your first count was free. Pro keeps count mode open for every count after it.' },
  pdf: { title: 'Hand over a stock sheet anytime.', line: 'Your first PDF was free. Pro makes a PDF of any list or count, as often as you need.' },
  csv: { title: 'Open your stock in a spreadsheet.', line: 'A CSV of the stock list, the low stock list or any count, for any spreadsheet app.' },
  value: { title: 'Know what your stock is worth.', line: 'The value at cost of each item and of all your stock, on screen and on every sheet.' },
  lock: { title: 'Keep your stock list to yourself.', line: 'Face ID before the app opens, every time.' },
  pro: { title: 'Know what you have. Count it in minutes.', line: 'Unlimited items, every count, PDF and CSV of any list, value totals and Face ID lock.' },
};

const FEATURES: { icon: IconName; title: string; sub: string }[] = [
  { icon: 'box', title: 'Unlimited items', sub: `The free plan keeps ${FREE_ITEMS}.` },
  { icon: 'count', title: 'Count mode, every time', sub: 'Walk the shelves, fix every number in one step.' },
  { icon: 'sheet', title: 'PDF and CSV of any list', sub: 'The stock list, the low list and every count.' },
  { icon: 'tag', title: 'Value at cost', sub: 'What each item and all your stock is worth.' },
  { icon: 'lock', title: 'Face ID lock', sub: 'Only you open your stock list.' },
];

/**
 * The upgrade screen, in two places: after onboarding (close button after
 * 3 seconds, trial wording only when this Apple ID can get it) and in the
 * app (item 26, a second PDF or any CSV, a second count, the value totals,
 * Face ID lock, Settings). Layout from Attendance Tracker: the headline
 * and features scroll; the plans (Yearly first and preselected, then
 * Weekly, then Lifetime), Continue and the legal lines sit in a bar pinned
 * outside the scroll area. Prices and trial lengths come from StoreKit.
 * Restore on both.
 *
 * Build 2: a cover drawn inside the app, not an iOS modal. In build 1 a
 * modal that iOS refused to show (another sheet still closing) stayed
 * "open" with nothing on screen, and every locked tap after it did
 * nothing. A cover is only a state change, so a locked tap always shows
 * it. It must be mounted after everything it covers (App.tsx).
 */
export default function PaywallModal({ privacyUrl, onboarding = false, trialPlan = null }: { privacyUrl: string; onboarding?: boolean; trialPlan?: PlanType | null }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 700;
  const { paywall, hidePaywall, setIsPro } = useApp();
  const visible = paywall != null;
  const reason: PaywallReason = onboarding ? 'pro' : paywall ?? 'pro';
  const scrollRef = useRef<ScrollView>(null);
  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  const [selected, setSelected] = useState<PurchasesPackage | null>(null);
  const [trialEligible, setTrialEligible] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [work, setWork] = useState<Work>('idle');
  const [restoring, setRestoring] = useState(false);
  const [canClose, setCanClose] = useState(!onboarding);
  const [attempt, setAttempt] = useState(0);
  const [mounted, setMounted] = useState(visible);
  const fade = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    if (visible) {
      Keyboard.dismiss();
      setMounted(true);
      Animated.timing(fade, { toValue: 1, duration: COVER_FADE_MS, useNativeDriver: true }).start();
      return;
    }
    Animated.timing(fade, { toValue: 0, duration: COVER_FADE_MS, useNativeDriver: true }).start();
    // Gone after the fade by the clock, not by the animation's callback, so a closed cover never stays mounted (it would hide the app from VoiceOver).
    const t = setTimeout(() => setMounted(false), COVER_FADE_MS + 60);
    return () => clearTimeout(t);
  }, [visible, fade]);

  useEffect(() => {
    if (!visible) return;
    setWork('idle');
    if (!onboarding) return;
    setCanClose(false);
    const t = setTimeout(() => setCanClose(true), ONBOARDING_CLOSE_DELAY_MS);
    return () => clearTimeout(t);
  }, [visible, onboarding]);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    setLoading(true);
    (async () => {
      // Never wait forever: a slow or silent store ends in the plain message and Try again.
      const off = await withTimeout(getOffering(), STORE_WAIT_MS, null);
      const eligible = await withTimeout(getTrialEligibleIds(off?.availablePackages ?? []), STORE_WAIT_MS, new Set<string>());
      if (!live) return;
      setOffering(off);
      setTrialEligible(eligible);
      const pkgs = (off?.availablePackages ?? []).filter((p) => planTypeOf(p.packageType) != null);
      const pick = preselect(pkgs.map((p) => p.packageType), onboarding, trialPlan);
      setSelected(pkgs.find((p) => p.packageType === pick) ?? null);
      setLoading(false);
      setTimeout(() => scrollRef.current?.flashScrollIndicators(), 500);
    })();
    return () => {
      live = false;
    };
  }, [visible, onboarding, trialPlan, attempt]);

  const close = () => {
    if (canClose && work !== 'busy') hidePaywall();
  };

  const buy = async () => {
    if (!selected) return;
    setWork('busy');
    const res = await purchasePackage(selected);
    if (res.ok && res.isPro) {
      savedHaptic();
      setWork('done');
      setIsPro(true);
      const reminded = await scheduleTrialReminderIfTrial();
      setTimeout(() => {
        hidePaywall();
        // On the onboarding upgrade screen the app opening with Pro on says the rest.
        if (!onboarding) Alert.alert('Pro is on', `Unlimited items, every count, PDF and CSV, value totals and Face ID lock.${reminded ? ' You will get a reminder the day before the trial ends.' : ''}`);
      }, 600);
      return;
    }
    setWork('idle');
    if (res.ok) Alert.alert('Paid, but Pro is not showing', 'The App Store can lag a minute. Tap Restore purchases in a moment and it turns on.');
    else if (!res.userCancelled && res.error) Alert.alert('The purchase did not go through', res.error);
  };

  const onRestore = async () => {
    if (restoring) return;
    setRestoring(true);
    const res = await restorePurchases();
    setRestoring(false);
    if (res.ok) cancelTrialReminder();
    if (res.ok && res.isPro) {
      setIsPro(true);
      hidePaywall();
      Alert.alert('Pro is back on', 'Unlimited items, every count, PDF and CSV, value totals and Face ID lock are open again.');
    } else if (res.ok) {
      Alert.alert('Nothing to restore', 'This Apple ID has no Inventory Pro purchase.');
    } else {
      Alert.alert('Restore did not work', res.error ?? 'Try once more.');
    }
  };

  const order = planOrder(onboarding);
  const packages = [...(offering?.availablePackages ?? [])]
    .filter((p) => planTypeOf(p.packageType) != null)
    .sort((a, b) => order.indexOf(a.packageType as PlanType) - order.indexOf(b.packageType as PlanType));
  const weeklyPkg = packages.find((p) => p.packageType === 'WEEKLY');
  const yearlyPkg = packages.find((p) => p.packageType === 'ANNUAL');
  const lifetimePkg = packages.find((p) => p.packageType === 'LIFETIME');
  const weeklyTrial = trialLabel(weeklyPkg, trialEligible);
  const yearlyTrial = trialLabel(yearlyPkg, trialEligible);
  const selectedTrial = selected ? trialLabel(selected, trialEligible) : null;
  const money = (n: number, cur?: string) => n.toLocaleString(undefined, { style: 'currency', currency: cur ?? 'USD' });
  const yearlyPerWeek = yearlyPkg?.product.price ? `About ${money(yearlyPkg.product.price / 52, yearlyPkg.product.currencyCode)} a week` : null;
  const saving = weeklyPkg && yearlyPkg ? yearlySavingPct(weeklyPkg.product.price, yearlyPkg.product.price) : null;
  // The terms of the plan that is picked (as in Attendance Tracker), so the pinned bar stays short; every plan's own row shows its price and trial.
  const pick = selected?.packageType;
  const disclosure = disclosureText({
    weekly: pick === 'WEEKLY' ? weeklyPkg?.product.priceString : null,
    yearly: pick === 'ANNUAL' ? yearlyPkg?.product.priceString : null,
    lifetime: pick === 'LIFETIME' ? lifetimePkg?.product.priceString : null,
    trial: weeklyTrial,
    yearlyTrial,
  });

  const copy = REASON[reason];
  // Trial wording in the headline only on the onboarding screen, and only for a plan this Apple ID can try.
  const sub = onboarding && selectedTrial ? `Start with ${selectedTrial}. ${copy.line}` : copy.line;

  if (!mounted) return null;
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.cover, { opacity: fade }]}
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityViewIsModal={visible}
      accessibilityElementsHidden={!visible}
      testID="paywall"
    >
      <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
        {/* Holds its space while hidden so nothing jumps when the close button appears. */}
        <View style={[styles.closeRow, { opacity: canClose ? 1 : 0 }]} accessibilityElementsHidden={!canClose} importantForAccessibility={canClose ? 'auto' : 'no-hide-descendants'}>
          <Key theme={theme} icon="close" label="Close" onPress={close} color={theme.inkSoft} />
        </View>
        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
          <Text style={[type.title, { color: theme.ink }]} accessibilityRole="header">
            {copy.title}
          </Text>
          <Text style={[type.body, { color: theme.inkSoft, marginTop: space.s }]}>{sub}</Text>
          <View style={[styles.features, compact && { marginTop: space.l, gap: space.m }]}>
            {FEATURES.map((f) => (
              <View key={f.title} style={styles.feature}>
                <View style={[styles.featureIcon, { backgroundColor: theme.card, borderColor: theme.edge }]}>
                  <Icon name={f.icon} size={24} color={theme.ink} weight={2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[type.strong, { color: theme.ink }]}>{f.title}</Text>
                  {!compact ? <Text style={[type.small, { color: theme.inkSoft }]}>{f.sub}</Text> : null}
                </View>
              </View>
            ))}
          </View>
          <Text style={[type.small, { color: theme.inkSoft, marginTop: space.xl }]}>Stock in and out, the low stock list, scanning, search and your first count and PDF are free. Everything stays on this iPhone.</Text>
        </ScrollView>

        {/*
          Pinned bar: plans, Continue, then the App Review guideline 3.1.2(c)
          lines (title, length, price, and working Terms of Use (EULA) and
          Privacy Policy links). Outside the ScrollView so the plans and the
          button are always on screen; the legal lines show even with no products.
        */}
        <View style={[styles.bottom, { borderTopColor: theme.edge, backgroundColor: theme.bg, paddingBottom: Math.max(insets.bottom, space.m) }]}>
          {loading ? (
            <ActivityIndicator style={{ marginVertical: space.xl }} color={theme.inkSoft} />
          ) : packages.length === 0 || !isBillingAvailable() ? (
            <View style={{ gap: space.s, marginVertical: space.s }}>
              <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={[type.body, { color: theme.inkSoft, textAlign: 'center' }]}>
                The App Store did not answer. Check the connection and try again.
              </Text>
              <Plain theme={theme} label="Try again" onPress={() => setAttempt((n) => n + 1)} />
            </View>
          ) : (
            <View style={{ gap: space.s }} accessibilityRole="radiogroup">
              {packages.map((p) => {
                const t = p.packageType as PlanType;
                const on = selected?.identifier === p.identifier;
                const title = planTitle(t);
                const line =
                  t === 'ANNUAL'
                    ? yearlyTrial
                      ? `${yearlyTrial}, then ${p.product.priceString} a year`
                      : `${p.product.priceString} a year`
                    : t === 'WEEKLY'
                      ? weeklyTrial
                        ? `${weeklyTrial}, then ${p.product.priceString} a week`
                        : `${p.product.priceString} a week`
                      : 'One payment, no subscription';
                const extra = t === 'ANNUAL' ? yearlyPerWeek : null;
                const tag = t === 'ANNUAL' ? (saving ? `Save ${saving}%` : 'Best value') : null;
                return (
                  <Press
                    key={p.identifier}
                    onPress={() => setSelected(p)}
                    style={[styles.plan, { backgroundColor: theme.card, borderColor: on ? theme.ink : theme.edge, borderWidth: on ? 2.5 : 1 }]}
                    pressedStyle={{ backgroundColor: theme.pressed }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${title}, ${line}${extra ? `, ${extra}` : ''}`}
                  >
                    <Radio theme={theme} on={on} />
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                        <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={[type.strong, { color: theme.ink }]}>
                          {title}
                        </Text>
                        {tag ? (
                          <View style={[styles.tag, { backgroundColor: theme.solid }]}>
                            <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={[type.label, { color: theme.onSolid }]}>
                              {tag}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={[type.small, { color: theme.inkSoft }]}>
                        {line}
                      </Text>
                      {extra && !compact ? (
                        <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={[type.label, { color: theme.inkFaint, textTransform: 'none', letterSpacing: 0 }]}>
                          {extra}
                        </Text>
                      ) : null}
                    </View>
                    <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={[type.strong, { color: theme.ink }]}>
                      {p.product.priceString}
                    </Text>
                  </Press>
                );
              })}
            </View>
          )}
          {/* The button says Continue, never Subscribe. */}
          <Go theme={theme} label="Continue" onPress={buy} work={work} why={loading ? 'Waiting for the App Store.' : !selected ? 'Pick a plan first.' : null} />
          {selected?.packageType === 'LIFETIME' ? (
            <CheckLine theme={theme} text="One payment, no subscription" />
          ) : selectedTrial ? (
            <CheckLine theme={theme} text="No payment now" />
          ) : null}
          <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={[styles.legalText, { color: theme.inkFaint }]}>
            Inventory Pro. {disclosure}
          </Text>
          <View style={styles.legalLinks}>
            <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={[styles.legalLink, { color: theme.inkSoft }]} onPress={onRestore} accessibilityRole="button">
              {restoring ? 'Restoring' : 'Restore purchases'}
            </Text>
            <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={[styles.legalLink, { color: theme.inkSoft }]} onPress={() => Linking.openURL(TERMS_URL)} accessibilityRole="link">
              Terms of Use (EULA)
            </Text>
            <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={[styles.legalLink, { color: theme.inkSoft }]} onPress={() => Linking.openURL(privacyUrl)} accessibilityRole="link">
              Privacy Policy
            </Text>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

function CheckLine({ theme, text }: { theme: Theme; text: string }) {
  return (
    <View style={styles.checkLine}>
      <Icon name="check" size={18} color={theme.ink} weight={2.6} />
      <Text maxFontSizeMultiplier={BAR_TEXT_SCALE} style={[type.strong, { color: theme.ink, fontSize: 16 }]}>
        {text}
      </Text>
    </View>
  );
}

function Radio({ theme, on }: { theme: Theme; on: boolean }) {
  return (
    <View style={[styles.radio, { borderColor: on ? theme.ink : theme.inkFaint }]}>
      {on ? <View style={[styles.radioDot, { backgroundColor: theme.ink }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Above every screen, tab bar, toast and sheet drawn in the app; the Face ID cover (LockGate) is mounted after it and stays on top.
  cover: { zIndex: 100 },
  container: { flex: 1 },
  closeRow: { alignItems: 'flex-end', paddingHorizontal: space.s },
  scroll: { paddingHorizontal: space.xl, paddingBottom: space.xl },
  features: { marginTop: space.xl, gap: space.l },
  feature: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  featureIcon: { width: 44, height: 44, borderRadius: radius.small, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bottom: { borderTopWidth: 1, paddingHorizontal: space.l, paddingTop: space.m, gap: space.s },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 60, paddingHorizontal: space.m, paddingVertical: space.s, borderRadius: radius.card },
  tag: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  checkLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s },
  legalText: { fontSize: 11, lineHeight: 15, textAlign: 'center' },
  legalLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.m },
  legalLink: { fontSize: 12, fontWeight: '600', textDecorationLine: 'underline', paddingVertical: space.xs },
});
