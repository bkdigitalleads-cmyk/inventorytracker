import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { useTheme, UI_FONT_FILES, space, type } from './src/theme';
import { AppProvider, useApp, ONBOARDED_KEY } from './src/state';
import { kvGet, kvSet, sweepCache } from './src/store';
import { afterOnboardingPaywall, dayKey, tenItemsLaunch, withoutItem } from './src/rules';
import { canAddItem, FREE_ITEMS } from './src/gates';
import { maybeRequestReview, setCountingGuard } from './src/reviews';
import { PRIVACY_URL } from './src/links';
import { nudge } from './src/count';
import { formatQty, lowItems } from './src/stock';
import { DataProvider, useData } from './src/data';
import LockGate from './src/Lock';
import StockList from './src/screens/StockList';
import ItemScreen from './src/screens/ItemScreen';
import EditItem from './src/screens/EditItem';
import Scanner, { type ScanPurpose } from './src/screens/Scanner';
import ScanResult, { type Found } from './src/screens/ScanResult';
import Low from './src/screens/Low';
import Counts from './src/screens/Counts';
import CountMode from './src/screens/CountMode';
import CountRecord from './src/screens/CountRecord';
import Export, { type ExportWhat } from './src/screens/Export';
import Settings from './src/screens/Settings';
import PaywallModal from './src/screens/Paywall';
import Intro, { TrialSteps } from './src/screens/Intro';
import type { PlanType } from './src/offer';
import Tabs, { type Tab } from './src/ui/Tabs';
import { Go, Hint, NoticeContext, Plain, Sheet, Toast, WhyContext } from './src/ui/Shelf';
import { nopeHaptic } from './src/ui/motion';

/** A screen pushed over the tabs. Back pops one. Every screen in the stack stays mounted, so a half-typed item survives a trip to the scanner. */
type Over =
  | { name: 'item'; id: string; move?: 'in' | 'out' }
  | { name: 'edit'; id: string | null; code?: string | null; pending?: string | null }
  | { name: 'scan'; purpose: ScanPurpose }
  | { name: 'count' }
  | { name: 'record'; id: string }
  | { name: 'export'; what: ExportWhat };

function Shell() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { ready, notice, isPro, askPro, say } = useApp();
  const data = useData();
  const [tab, setTab] = useState<Tab>('stock');
  const [stack, setStack] = useState<(Over & { key: number })[]>([]);
  const keyRef = useRef(0);
  const push = (o: Over) => setStack((s) => [...s, { ...o, key: ++keyRef.current }]);
  const pop = () => setStack((s) => s.slice(0, -1));
  /** Swaps the top screen for another (the scanner for the item it found). */
  const swap = (o: Over) => setStack((s) => [...s.slice(0, -1), { ...o, key: ++keyRef.current }]);
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  // New installs: three screens, the trial and reminder screens, then the upgrade screen.
  const [step, setStep] = useState<'intro' | 'trial'>('intro');
  // The plan whose trial the trial screen offered: the upgrade screen after it opens on that plan.
  const [trialPlan, setTrialPlan] = useState<PlanType | null>(null);
  // After the onboarding upgrade screen is closed with the X: the small "free" sheet.
  const [claim, setClaim] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [scanPause, setScanPause] = useState(false);
  const [countFlash, setCountFlash] = useState<string | null>(null);
  const paywallOpened = useRef(false);
  const askedRating = useRef(false);
  const stackRef = useRef(stack);
  stackRef.current = stack;

  useEffect(() => {
    sweepCache();
    // The rating prompt never shows while a count is on screen.
    setCountingGuard(() => stackRef.current.some((o) => o.name === 'count'));
  }, []);

  useEffect(() => {
    if (!ready || !data.loaded || onboarded !== null) return;
    (async () => {
      if ((await kvGet(ONBOARDED_KEY)) === '1') return setOnboarded(true);
      // Anyone who is Pro, or already has items, has used the app: no onboarding.
      if (isPro || data.items.length > 0) {
        kvSet(ONBOARDED_KEY, '1').catch(() => {});
        return setOnboarded(true);
      }
      setOnboarded(false);
    })().catch(() => setOnboarded(true)); // fail open: never trap anyone
  }, [ready, data.loaded, onboarded, isPro, data.items.length]);

  // The rating ask: a launch on a later day than install, once ten items exist.
  useEffect(() => {
    if (!onboarded || askedRating.current || !data.loaded) return;
    if (tenItemsLaunch(data.installDay, dayKey(Date.now()), data.items.length)) {
      askedRating.current = true;
      maybeRequestReview('tenItems');
    }
  }, [onboarded, data.loaded, data.installDay, data.items.length]);

  const openOnboardingPaywall = () => {
    if (paywallOpened.current) return;
    paywallOpened.current = true;
    askPro('pro').then((pro) => {
      if (afterOnboardingPaywall(pro) === 'claim') setTimeout(() => setClaim(true), 450);
      kvSet(ONBOARDED_KEY, '1').catch(() => {});
      setOnboarded(true);
      setTab('stock');
    });
  };

  /** Adding an item: the 26th opens the upgrade screen on the free plan. */
  const addItem = async (code: string | null = null, replace = false) => {
    if (!canAddItem(isPro, data.items.length) && !(await askPro('items'))) return;
    const o: Over = { name: 'edit', id: null, code };
    if (replace) swap(o);
    else push(o);
  };

  const scan = () => {
    setFound(null);
    push({ name: 'scan', purpose: 'find' });
  };

  /** A code from the scanner (or typed on it). */
  const onCode = async (purpose: ScanPurpose, code: string) => {
    if (purpose === 'code') {
      // Back to the item being edited, with the code filled in.
      setStack((s) => {
        const rest = s.slice(0, -1);
        const top = rest[rest.length - 1];
        if (top?.name !== 'edit') return rest;
        return [...rest.slice(0, -1), { ...top, pending: code }];
      });
      return;
    }
    if (purpose === 'count') return countScan(code);
    setScanPause(true);
    setFound({ code, items: await data.findByCode(code) });
  };

  /** Count mode: each scan adds one to that item's line, then listens again. */
  const countScan = async (code: string) => {
    setScanPause(true);
    const open = data.open;
    const matches = (await data.findByCode(code)).filter((i) => open?.lines.some((l) => l.itemId === i.id));
    let line: string;
    if (!open) line = 'No count is open.';
    else if (matches.length === 0) {
      nopeHaptic();
      line = (await data.findByCode(code)).length > 0 ? 'That item is not in this count.' : 'No item has this code.';
    } else if (matches.length > 1) {
      nopeHaptic();
      line = `${matches.length} items share this code. Count them on the list.`;
    } else {
      const i = matches[0];
      const now = nudge(open.lines.find((l) => l.itemId === i.id)?.counted ?? null, 1);
      data.setCounted(i.id, now);
      line = `${i.name}: ${formatQty(now, data.locale.tag)} counted.`;
    }
    say(line);
    setCountFlash(line);
    setTimeout(() => setScanPause(false), 1200);
  };

  if (!ready || !data.loaded || onboarded === null) return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  if (data.failed) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, padding: space.l, paddingTop: insets.top + space.xxl }}>
        <Text style={[type.title, { color: theme.ink }]}>Your stock list did not open.</Text>
        <Text style={[type.body, { color: theme.inkSoft, marginTop: space.s }]}>Close the app and open it again. If it keeps happening, write to support from the App Store page. ({data.failed})</Text>
      </View>
    );
  }

  if (!onboarded) {
    // The upgrade screen is a cover drawn in the app (Paywall.tsx): mounted last, outside the padded view, so it covers everything.
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, paddingTop: insets.top }}>
          <StatusBar style={theme.isDark ? 'light' : 'dark'} />
          {step === 'intro' ? (
            <Intro onDone={() => setStep('trial')} />
          ) : (
            <TrialSteps
              onDone={(plan) => {
                setTrialPlan(plan);
                openOnboardingPaywall();
              }}
            />
          )}
        </View>
        <PaywallModal privacyUrl={PRIVACY_URL} onboarding trialPlan={trialPlan} />
      </View>
    );
  }

  const render = (o: Over, isTop: boolean): React.ReactNode => {
    switch (o.name) {
      case 'item':
        return <ItemScreen id={o.id} startMove={o.move} onBack={pop} onEdit={() => push({ name: 'edit', id: o.id })} />;
      case 'edit':
        return (
          <EditItem
            id={o.id}
            code={o.code}
            pendingCode={o.pending}
            onBack={pop}
            onDeleted={(id) => setStack((s) => withoutItem(s, id))}
            onScanCode={() => push({ name: 'scan', purpose: 'code' })}
            onSaved={(id) => (o.id ? pop() : swap({ name: 'item', id }))}
          />
        );
      case 'scan':
        return (
          <Scanner
            purpose={o.purpose}
            paused={!isTop || (o.purpose === 'find' ? found != null : o.purpose === 'count' ? scanPause : false)}
            onBack={() => {
              setFound(null);
              setScanPause(false);
              pop();
            }}
            onCode={(c) => onCode(o.purpose, c)}
          />
        );
      case 'count':
        return (
          <CountMode
            flash={countFlash}
            onBack={pop}
            onScan={() => {
              setCountFlash(null);
              setScanPause(false);
              push({ name: 'scan', purpose: 'count' });
            }}
            onApplied={(id, res) => {
              swap({ name: 'record', id });
              say(res.changed === 0 ? 'Count applied. Every number matched.' : res.changed === 1 ? 'Count applied. 1 item changed.' : `Count applied. ${res.changed} items changed.`);
              // After the count is off screen, so never mid-count.
              setTimeout(() => maybeRequestReview('firstCount'), 1500);
            }}
          />
        );
      case 'record':
        return <CountRecord id={o.id} onBack={pop} onExport={() => push({ name: 'export', what: { kind: 'count', id: o.id } })} />;
      case 'export':
        return <Export what={o.what} onBack={pop} />;
    }
  };

  const tabBody =
    tab === 'stock' ? (
      <StockList onOpen={(id) => push({ name: 'item', id })} onAdd={() => addItem()} onLow={() => setTab('low')} onExport={() => push({ name: 'export', what: { kind: 'stock' } })} />
    ) : tab === 'low' ? (
      <Low onOpen={(id) => push({ name: 'item', id })} onExport={() => push({ name: 'export', what: { kind: 'low' } })} />
    ) : tab === 'counts' ? (
      <Counts onCount={() => push({ name: 'count' })} onRecord={(id) => push({ name: 'record', id })} />
    ) : (
      <Settings
        onExport={() => push({ name: 'export', what: { kind: 'stock' } })}
        onReplayOnboarding={() => {
          paywallOpened.current = false;
          setStack([]);
          setStep('intro');
          setOnboarded(false);
        }}
      />
    );

  const lowCount = lowItems(data.items).length;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <StatusBar style={theme.isDark ? 'light' : 'dark'} />
        <View style={{ flex: 1 }}>
          <View style={[StyleSheet.absoluteFill, stack.length > 0 && styles.hidden]}>{tabBody}</View>
          {stack.map((o, i) => {
            const isTop = i === stack.length - 1;
            return (
              <View key={o.key} style={[StyleSheet.absoluteFill, { backgroundColor: theme.bg }, !isTop && styles.hidden]} importantForAccessibility={isTop ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={!isTop}>
                {render(o, isTop)}
              </View>
            );
          })}
        </View>
        {stack.length === 0 ? <Tabs theme={theme} tab={tab} onTab={setTab} onScan={scan} low={lowCount} /> : null}
        <Toast theme={theme} text={notice} top={insets.top} />
        <ScanResult
          found={found}
          onClose={() => setFound(null)}
          onOpen={(id) => {
            setFound(null);
            swap({ name: 'item', id });
          }}
          onMove={(id, dir) => {
            setFound(null);
            swap({ name: 'item', id, move: dir });
          }}
          onAdd={(code) => {
            setFound(null);
            addItem(code, true);
          }}
        />
        <Sheet theme={theme} visible={claim} onClose={() => setClaim(false)} title="Inventory is free to use.">
          <View style={{ gap: space.l, paddingBottom: space.s }}>
            <Hint theme={theme} style={{ fontSize: 17, lineHeight: 23 }}>
              Up to {FREE_ITEMS} items, stock in and out, the low stock list, scanning, search, your first count and your first PDF. Pro adds the rest whenever you need it.
            </Hint>
            <Go
              theme={theme}
              label="Add your first item"
              onPress={() => {
                setClaim(false);
                addItem();
              }}
            />
            <Plain
              theme={theme}
              label="Try it with sample items"
              onPress={() => {
                setClaim(false);
                data.addSample().then(() => say('Ten sample items added.'));
              }}
            />
          </View>
        </Sheet>
      </View>
      {/* Last, outside the padded view: the upgrade screen covers every screen above (Paywall.tsx). */}
      <PaywallModal privacyUrl={PRIVACY_URL} />
    </View>
  );
}

/** A failure while a screen renders: shown instead of a frozen screen. Nothing is lost on disk. */
class Guard extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: '#F4F4F1', padding: space.l, paddingTop: 80 }}>
        <Text style={[type.title, { color: '#0E0F10' }]}>Something went wrong on this screen.</Text>
        <Text style={[type.body, { color: '#0E0F10', marginTop: space.s }]}>Close the app and open it again. Your items and counts are kept.</Text>
        <Text style={{ fontSize: 12, color: '#6B6F73', marginTop: space.l }}>{error.message}</Text>
      </View>
    );
  }
}

/** Gives the kit the app's notice line: disabled buttons say why there. */
function WithWhy({ children }: { children: React.ReactNode }) {
  const { say, notice } = useApp();
  return (
    <WhyContext.Provider value={say}>
      <NoticeContext.Provider value={notice}>{children}</NoticeContext.Provider>
    </WhyContext.Provider>
  );
}

export default function App() {
  const theme = useTheme();
  const [fontsLoaded, fontError] = useFonts({ ...UI_FONT_FILES });
  // If the fonts are still not in after a few seconds, open anyway with the system font.
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGaveUp(true), 6000);
    return () => clearTimeout(t);
  }, []);
  // The background colour while fonts load, so launch never flashes white.
  if (!fontsLoaded && !fontError && !gaveUp) return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  return (
    <Guard>
      <SafeAreaProvider>
        <AppProvider>
          <DataProvider>
            <WithWhy>
              <LockGate>
                <Shell />
              </LockGate>
            </WithWhy>
          </DataProvider>
        </AppProvider>
      </SafeAreaProvider>
    </Guard>
  );
}

const styles = StyleSheet.create({
  hidden: { display: 'none' },
});
