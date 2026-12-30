import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, radius, space, Theme, type } from '../theme';
import { getOffering } from '../purchases';
import { getTrialEligibleIds, trialLabel } from '../trial';
import { withTimeout } from '../proGate';
import { requestReminderPermission } from '../reminder';
import { trialLength, trialPlanOf, type PlanType } from '../offer';
import { useData } from '../data';
import { sampleItems } from '../sample';
import { formatQty, isLow, lowItems, qtyWithUnit } from '../stock';
import { pageKit, sheetPages } from '../pageAssets';
import type { Page as SheetPage } from '../pdf/layout';
import Icon from '../ui/Icon';
import PageView from '../ui/PageView';
import { Bin, Go, LowTag, Plain } from '../ui/Shelf';

/**
 * First launch, in this order (App.tsx runs it):
 *   1-3. three short screens: know what you have; count the shelves in
 *        minutes; hand over a clean stock sheet
 *   a.   TrialSteps "Try it free"           } only when RevenueCat says this
 *   b.   TrialSteps the reminder screen     } Apple ID can get a free trial
 *   then the onboarding upgrade screen (close button after 3 seconds).
 * Nothing is asked for here: the camera is asked for on the first tap on
 * Scan, and notifications only on the reminder screen.
 */
const PAGES: { title: string; line: string; show: 'list' | 'count' | 'sheet' }[] = [
  { title: 'Know what you have.', line: 'Every item, how many are on the shelf and where, with the ones running low at the top. No account, nothing to set up.', show: 'list' },
  { title: 'Count the shelves in minutes.', line: 'Walk the shelves, type or scan what is there, see the differences, and fix every number in one step.', show: 'count' },
  { title: 'Hand over a clean stock sheet.', line: 'A PDF or a spreadsheet with your business name at the top, ready to send or print.', show: 'sheet' },
];

interface TrialOffer {
  length: string;
  then: string;
  /** The plan whose trial this is; the upgrade screen after it opens on that plan. */
  plan: PlanType;
}

/** How long a screen waits for the App Store's answer. After that it carries on as if there is no free trial. */
const TRIAL_WAIT_MS = 5000;

let offerPromise: Promise<TrialOffer | null> | null = null;

/** The Yearly trial, or the Weekly one when only Weekly has a trial this Apple ID can get (offer.ts `trialPlanOf`). */
async function loadTrialOffer(): Promise<TrialOffer | null> {
  const off = await getOffering();
  const annual = off?.annual ?? null;
  const weekly = off?.weekly ?? null;
  const pkgs = [annual, weekly].filter((p): p is NonNullable<typeof p> => !!p);
  if (pkgs.length === 0) return null;
  const eligible = await getTrialEligibleIds(pkgs);
  const canTry = (pkg: typeof annual) => !!pkg && !!trialLabel(pkg, eligible) && !!trialLength(pkg.product.introPrice);
  const plan = trialPlanOf({ ANNUAL: canTry(annual), WEEKLY: canTry(weekly) });
  const pkg = plan === 'ANNUAL' ? annual : plan === 'WEEKLY' ? weekly : null;
  const length = pkg ? trialLength(pkg.product.introPrice) : null;
  if (!plan || !pkg || !length) return null;
  return { length, then: `${pkg.product.priceString} a ${plan === 'ANNUAL' ? 'year' : 'week'}`, plan };
}

/** Starts the eligibility check early; it is ready long before the trial screen. */
function trialOffer(): Promise<TrialOffer | null> {
  if (!offerPromise) offerPromise = loadTrialOffer().catch(() => null);
  return withTimeout(offerPromise, TRIAL_WAIT_MS, null);
}

export default function Intro({ onDone }: { onDone: () => void }) {
  const theme = useTheme();
  const [step, setStep] = useState(0);
  useEffect(() => {
    trialOffer();
  }, []);
  const { width } = useWindowDimensions();
  const next = () => (step < PAGES.length - 1 ? setStep(step + 1) : onDone());
  const p = PAGES[step];
  const w = width - space.l * 2;
  const visual = p.show === 'list' ? <ListShow theme={theme} /> : p.show === 'count' ? <CountShow theme={theme} /> : <SheetShow width={Math.min(w, 300)} />;
  return <Page key={step} theme={theme} title={p.title} line={p.line} visual={visual} dots={{ count: PAGES.length, active: step }} button="Continue" onPress={next} />;
}

/** A few of the sample items, as on the stock list. */
function ListShow({ theme }: { theme: Theme }) {
  const loc = useData().locale.tag;
  const rows = useMemo(() => {
    const { items } = sampleItems(Date.now(), () => Math.random().toString(36).slice(2));
    const low = lowItems(items).slice(0, 2);
    const rest = items.filter((i) => !isLow(i)).slice(0, 2);
    return [...low, ...rest];
  }, []);
  return (
    <Bin theme={theme} style={{ alignSelf: 'stretch' }}>
      {rows.map((i, n) => (
        <View key={i.id} style={[styles.showRow, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.rule }]} accessible accessibilityLabel={`${i.name}, ${qtyWithUnit(i.qty, i.unit, loc)}${isLow(i) ? ', low' : ''}`}>
          <View style={{ flex: 1 }}>
            <Text style={[type.strong, { color: theme.ink }]} numberOfLines={1}>
              {i.name}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              {isLow(i) ? <LowTag theme={theme} small /> : null}
              <Text style={[type.small, { color: theme.inkSoft }]}>{i.location}</Text>
            </View>
          </View>
          <Text style={[type.figure, { color: theme.ink }]}>{formatQty(i.qty, loc)}</Text>
        </View>
      ))}
    </Bin>
  );
}

/** Two count lines: one that matches, one that is short. */
function CountShow({ theme }: { theme: Theme }) {
  const line = (name: string, onHand: number, counted: number) => {
    const d = counted - onHand;
    return (
      <View key={name} style={[styles.countRow, { backgroundColor: theme.card, borderColor: d !== 0 ? theme.ink : theme.edge, borderWidth: d !== 0 ? 2 : 1 }]}>
        <View style={{ flex: 1 }}>
          <Text style={[type.strong, { color: theme.ink }]}>{name}</Text>
          <Text style={[type.small, { color: theme.inkSoft }]}>On hand {onHand}</Text>
        </View>
        <View style={[styles.field, { borderColor: theme.edge, backgroundColor: theme.bg }]}>
          <Text style={[type.figure, { color: theme.ink }]}>{counted}</Text>
        </View>
        {d === 0 ? (
          <View style={[styles.badge, { borderColor: theme.edge }]}>
            <Icon name="check" size={18} color={theme.ink} weight={2.6} />
          </View>
        ) : (
          <View style={[styles.badge, { backgroundColor: theme.solid, borderColor: theme.solid }]}>
            <Text style={[type.strong, { color: theme.onSolid, fontSize: 17 }]}>{`−${-d}`}</Text>
          </View>
        )}
      </View>
    );
  };
  return (
    <View style={{ alignSelf: 'stretch', gap: space.s }} accessible accessibilityLabel="A count: Lids, 280 on hand, 280 counted. Receipt rolls, 12 on hand, 10 counted, 2 short.">
      {line('Lids 12 oz', 280, 280)}
      {line('Receipt rolls', 12, 10)}
      <View style={[styles.applyMock, { backgroundColor: theme.accent }]}>
        <Icon name="check" size={22} color={theme.onAccent} weight={2.6} />
        <Text style={[type.button, { color: theme.onAccent }]}>Apply count</Text>
      </View>
    </View>
  );
}

/** The real stock sheet, from the sample items. */
function SheetShow({ width }: { width: number }) {
  const data = useData();
  const [page, setPage] = useState<SheetPage | null>(null);
  useEffect(() => {
    let live = true;
    const { items } = sampleItems(Date.now(), () => Math.random().toString(36).slice(2));
    pageKit()
      .then((kit) => {
        const pages = sheetPages(kit, { kind: 'stock', business: 'Your business', items: [...items].sort((a, b) => a.name.localeCompare(b.name)), showValue: true, currency: data.currency, locale: data.locale.tag, paper: data.paper, now: Date.now() });
        if (live) setPage(pages[0]);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!page) return <View style={{ width, height: width * 1.3, backgroundColor: '#FFFFFF' }} />;
  return <PageView page={page} width={width} label="A sample stock sheet with a business name at the top" />;
}

/** The trial and reminder screens. Calls onDone right away when no trial is on offer. */
/** The trial and reminder screens; onDone gets the plan whose trial was offered, or null when there was none. */
export function TrialSteps({ onDone }: { onDone: (trialPlan: PlanType | null) => void }) {
  const theme = useTheme();
  const [offer, setOffer] = useState<TrialOffer | null | undefined>(undefined);
  const [step, setStep] = useState<'trial' | 'remind'>('trial');
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    let live = true;
    trialOffer().then((o) => {
      if (!live) return;
      if (o) setOffer(o);
      else onDone(null);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!offer) {
    return (
      <View style={[styles.container, { justifyContent: 'center' }]}>
        <ActivityIndicator color={theme.inkSoft} />
      </View>
    );
  }

  if (step === 'trial') {
    return (
      <Page
        theme={theme}
        title={`Try Pro free for ${offer.length}.`}
        line={`Then ${offer.then}. Cancel in Settings any time before it ends.`}
        button="Try it free"
        onPress={() => setStep('remind')}
        noPayment
        visual={
          <Bin theme={theme} style={{ alignSelf: 'stretch' }}>
            <TrialRow theme={theme} first icon="check" label="Today" sub="Unlimited items, every count, PDF and CSV, value totals and Face ID lock." />
            <TrialRow theme={theme} icon="pin" label="The day before it ends" sub="One reminder, so nothing surprises you." />
            <TrialRow theme={theme} icon="star" label={`After ${offer.length}`} sub={`${offer.then[0].toUpperCase()}${offer.then.slice(1)}. Cancel before then and pay nothing.`} />
          </Bin>
        }
      />
    );
  }

  return (
    <Page
      theme={theme}
      title="You get a reminder the day before it ends."
      line="Allow notifications for this one reminder. Inventory sends nothing else."
      button="Continue"
      waiting={waiting}
      onPress={async () => {
        setWaiting(true);
        await requestReminderPermission();
        setWaiting(false);
        onDone(offer.plan);
      }}
    />
  );
}

function TrialRow({ theme, first = false, icon, label, sub }: { theme: Theme; first?: boolean; icon: 'check' | 'pin' | 'star'; label: string; sub: string }) {
  return (
    <View style={[styles.trialRow, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.rule }]}>
      <Icon name={icon} size={24} color={theme.ink} weight={2.2} />
      <View style={{ flex: 1 }}>
        <Text style={[type.strong, { color: theme.ink }]}>{label}</Text>
        <Text style={[type.small, { color: theme.inkSoft }]}>{sub}</Text>
      </View>
    </View>
  );
}

/** One idea per screen: what it looks like, one large line, one line under it, the dots and the button. */
function Page({
  theme,
  title,
  line,
  dots,
  button,
  onPress,
  waiting = false,
  noPayment = false,
  visual,
  secondary,
}: {
  theme: Theme;
  title: string;
  line?: string;
  visual?: React.ReactNode;
  dots?: { count: number; active: number };
  button: string;
  onPress: () => void;
  waiting?: boolean;
  noPayment?: boolean;
  secondary?: { label: string; onPress: () => void };
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, space.l) }]}>
      {visual ? <View style={styles.visual}>{visual}</View> : null}
      <View style={visual ? styles.wordsUnder : styles.words}>
        <Text style={[type.title, { color: theme.ink }]} accessibilityRole="header">
          {title}
        </Text>
        {line ? <Text style={[type.body, styles.line, { color: theme.inkSoft }]}>{line}</Text> : null}
      </View>
      {dots && (
        <View style={styles.dots} accessible accessibilityLabel={`Page ${dots.active + 1} of ${dots.count}`}>
          {Array.from({ length: dots.count }, (_, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: i === dots.active ? theme.ink : theme.rule }, i === dots.active && styles.dotOn]} />
          ))}
        </View>
      )}
      <View style={styles.footer}>
        <Go theme={theme} label={button} onPress={onPress} work={waiting ? 'busy' : 'idle'} />
        {noPayment && (
          <View style={styles.noPaymentRow}>
            <Icon name="check" size={18} color={theme.ink} weight={2.6} />
            <Text style={[type.strong, { color: theme.ink }]}>No payment now</Text>
          </View>
        )}
        {secondary ? <Plain theme={theme} label={secondary.label} onPress={secondary.onPress} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  words: { flex: 1, justifyContent: 'center', paddingHorizontal: space.xl },
  visual: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.l, paddingTop: space.l },
  wordsUnder: { paddingHorizontal: space.xl, paddingTop: space.l, paddingBottom: space.l },
  line: { marginTop: space.m },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space.s, marginBottom: space.l },
  dot: { width: space.s, height: space.s, borderRadius: space.xs },
  dotOn: { width: space.xl },
  footer: { paddingHorizontal: space.l, gap: space.s, paddingTop: space.s },
  noPaymentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s },
  showRow: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 64, paddingHorizontal: space.l, paddingVertical: space.s },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: space.m, borderRadius: radius.card, padding: space.m },
  field: { width: 84, height: 52, borderWidth: 1.5, borderRadius: radius.small, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 48, minHeight: 32, borderRadius: radius.small, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.s },
  trialRow: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 64, paddingHorizontal: space.l, paddingVertical: space.m },
  applyMock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, minHeight: 60, borderRadius: radius.key, marginTop: space.s },
});
