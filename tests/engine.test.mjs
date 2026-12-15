// Checks for the engine, the config, the copy and review-safety rules, the
// gates wired to the upgrade screen, the store text, the site and the design files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const O = await import('../src/offer.ts');
const S = await import('../src/stock.ts');
const G = await import('../src/gates.ts');

const ROOT = new URL('..', import.meta.url).pathname;
const read = (f) => readFileSync(`${ROOT}${f}`, 'utf8');

function walk(dir, ext) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = `${dir}/${f}`;
    if (f === 'node_modules' || f === '.git') return [];
    return statSync(p).isDirectory() ? walk(p, ext) : ext.some((e) => p.endsWith(e)) ? [p] : [];
  });
}

/** The rule lines that quote the banned words or the names not to use, so they are not counted as using them. */
const RULES = /^(Everything here is pasted|Apple refused|- Copy voice).*$/gm;

/** Every string a person can see: app source, store text and the website. */
function visibleSources() {
  return [...walk(`${ROOT}src`, ['.ts', '.tsx']), `${ROOT}App.tsx`, `${ROOT}index.ts`, `${ROOT}store/metadata.md`, ...walk(`${ROOT}docs`, ['.html'])];
}

/** Quoted text in code; all of Markdown and HTML. */
function strings(f) {
  const s = readFileSync(f, 'utf8');
  return f.endsWith('.md') || f.endsWith('.html') ? [s.replace(RULES, '')] : s.match(/'[^'\n]*'|"[^"\n]*"|`[^`]*`|>[^<>{}\n]+</g) ?? [];
}

// ---------- engine ----------

test('plans: Yearly first and preselected on both upgrade screens, then Weekly, then Lifetime; the disclosure comes from StoreKit prices', () => {
  assert.deepEqual(O.planOrder(true), ['ANNUAL', 'WEEKLY', 'LIFETIME']);
  assert.deepEqual(O.planOrder(false), ['ANNUAL', 'WEEKLY', 'LIFETIME']);
  assert.equal(O.preselect(['LIFETIME', 'WEEKLY', 'ANNUAL'], false), 'ANNUAL');
  assert.equal(O.preselect(['LIFETIME', 'WEEKLY'], true), 'WEEKLY');
  // After the trial screen, the onboarding upgrade screen opens on the plan whose trial was offered.
  const intro = read('src/screens/Intro.tsx');
  assert.match(intro, /trialPlanOf\(\{ ANNUAL: canTry\(annual\), WEEKLY: canTry\(weekly\) \}\)/);
  assert.match(intro, /onDone\(offer\.plan\)/);
  assert.match(intro, /else onDone\(null\)/);
  const app = read('App.tsx');
  assert.match(app, /setTrialPlan\(plan\);\s*openOnboardingPaywall\(\);/);
  assert.match(app, /<PaywallModal privacyUrl=\{PRIVACY_URL\} onboarding trialPlan=\{trialPlan\} \/>/);
  assert.match(read('src/screens/Paywall.tsx'), /preselect\(pkgs\.map\(\(p\) => p\.packageType\), onboarding, trialPlan\)/);
  const d = O.disclosureText({ yearly: '$29.99', yearlyTrial: '7 days free' });
  assert.match(d, /Yearly \$29\.99\/year .*7 days free/);
  assert.match(O.disclosureText({}), /weekly or yearly auto-renewing subscription, or a one-time lifetime purchase/);
  const pw = read('src/screens/Paywall.tsx');
  assert.match(pw, /priceString/);
  assert.doesNotMatch(pw, /\$\d/, 'no price typed into the upgrade screen');
});

test('purchases.ts is the engine copy (purchases off until the real key is in); the foreground Pro re-check never takes Pro away on an error', () => {
  const p = read('src/purchases.ts');
  assert.match(p, /export const ENTITLEMENT_ID = 'pro';/);
  assert.match(p, /!apiKey\.startsWith\('appl_'\)/);
  assert.match(p, /offerings\.current/);
  const st = read('src/state.tsx');
  assert.match(st, /checkPro\(\)\.then\(\(v\) => \{\s*if \(v !== null\) setStorePro\(v\);/);
  assert.match(st, /onProChange\(/);
});

test('the hidden test menu: seven taps on the version line, test builds only; act as free, sample items, items up to 25, PDF counter, clear, onboarding', () => {
  const s = read('src/screens/Settings.tsx');
  assert.match(s, /testBuild && taps >= 7/);
  assert.match(s, /if \(!testBuild\) return;/);
  for (const l of ['Act as a free user', 'Add ten sample items', 'Add test items up to', 'Make the free PDF free again', 'Clear every item and count', 'Show onboarding again']) assert.ok(s.includes(l), l);
  assert.match(read('src/state.tsx'), /const testBuild = __DEV__ \|\| sandbox;/);
});

test('the upgrade screen opens on item 26, a second PDF or any CSV, a second count, the value, Face ID lock, and from Settings; restore and the legal lines on every one', () => {
  assert.match(read('App.tsx'), /if \(!canAddItem\(isPro, data\.items\.length\) && !\(await askPro\('items'\)\)\) return;/);
  assert.match(read('src/screens/Counts.tsx'), /if \(!canStartCount\(isPro, data\.appliedCounts\) && !\(await askPro\('count'\)\)\) return;/);
  const ex = read('src/screens/Export.tsx');
  assert.match(ex, /if \(!pdfAllowed && !\(await askPro\('pdf'\)\)\) return;/);
  assert.match(ex, /if \(!canExportCsv\(isPro\) && !\(await askPro\('csv'\)\)\) return;/);
  assert.match(read('src/screens/StockList.tsx'), /askPro\('value'\)/);
  const set = read('src/screens/Settings.tsx');
  assert.match(set, /askPro\('lock'\)/);
  assert.match(set, /askPro\('pro'\)/);
  assert.match(set, /Restore purchases/);
  const pw = read('src/screens/Paywall.tsx');
  for (const r of ['items', 'count', 'pdf', 'csv', 'value', 'lock', 'pro']) assert.match(pw, new RegExp(`\\b${r}: \\{ title:`), r);
  for (const s of ['Restore purchases', 'Terms of Use (EULA)', 'Privacy Policy', 'ONBOARDING_CLOSE_DELAY_MS = 3000', 'label="Continue"']) assert.ok(pw.includes(s), s);
  // The plans, Continue and the legal lines sit after the ScrollView: pinned, always on screen.
  const scrollEnd = pw.indexOf('</ScrollView>');
  assert.ok(scrollEnd > 0 && pw.indexOf('packages.map(') > scrollEnd && pw.indexOf('label="Continue"') > scrollEnd && pw.lastIndexOf('Restore purchases') > scrollEnd);
  assert.doesNotMatch(pw, /label="Subscribe/);
  // Continue and the export buttons show working and done.
  assert.match(pw, /work=\{work\}/);
  for (const w of ['pdfWork', 'printWork', 'csvWork']) assert.match(ex, new RegExp(`work=\\{${w}\\}`));
});

test('build 2: a locked tap always shows the upgrade screen, even after one that never appeared; it always closes; Pro answers at once', async () => {
  const P = await import('../src/proGate.ts');
  let pro = false;
  const shown = [];
  const gate = P.createProGate({ isPro: () => pro, show: (r) => shown.push(r) });
  // Build 1 on Brian's phone: the first ask's screen never appeared, so nobody closed it.
  const stuck = gate.ask('items');
  assert.equal(gate.open, 'items');
  // The next locked tap (Start a count) still shows the screen, with its own reason, and the stuck tap gets its answer.
  const second = gate.ask('count');
  assert.equal(gate.open, 'count');
  assert.deepEqual(shown, ['items', 'count']);
  assert.equal(await stuck, false);
  // Every reason shows, in turn.
  for (const r of ['pdf', 'csv', 'value', 'lock', 'pro']) {
    gate.ask(r);
    assert.equal(gate.open, r);
  }
  assert.equal(await second, false);
  // Closing answers the tap that opened it, after a purchase has had its tick to set Pro.
  const last = gate.ask('lock');
  pro = true;
  gate.closed();
  assert.equal(gate.open, null);
  assert.equal(shown.at(-1), null);
  assert.equal(await last, true);
  // With Pro, no screen.
  const n = shown.length;
  assert.equal(await gate.ask('csv'), true);
  assert.equal(shown.length, n);
  // A store that never answers ends in the fallback; one that throws too.
  assert.equal(await P.withTimeout(new Promise(() => {}), 20, null), null);
  assert.equal(await P.withTimeout(Promise.reject(new Error('x')), 1000, 'none'), 'none');
  assert.equal(await P.withTimeout(Promise.resolve('plans'), 1000, null), 'plans');
});

test('build 2: the upgrade screen is a cover drawn in the app (no iOS modal to refuse it), mounted last and outside the padded views, and it never waits on the store forever', () => {
  const pw = read('src/screens/Paywall.tsx');
  assert.doesNotMatch(pw, /<Modal\b/);
  assert.doesNotMatch(pw, /\bModal\b.*from 'react-native'/);
  assert.match(pw, /StyleSheet\.absoluteFill, styles\.cover/);
  assert.match(pw, /accessibilityViewIsModal=\{visible\}/);
  assert.match(pw, /withTimeout\(getOffering\(\), STORE_WAIT_MS, null\)/);
  assert.match(pw, /label="Try again"/);
  const st = read('src/state.tsx');
  assert.match(st, /createProGate<PaywallReason>/);
  assert.match(st, /askPro = useCallback\(\(reason: PaywallReason\) => gate\.ask\(reason\)/);
  const app = read('App.tsx');
  // Both branches: the cover is the last child of the outer view, after the padded one.
  assert.match(app, /<\/View>\s*<PaywallModal privacyUrl=\{PRIVACY_URL\} onboarding trialPlan=\{trialPlan\} \/>\s*<\/View>\s*\);/);
  assert.match(app, /<\/View>\s*\{\/\*[^*]*\*\/\}\s*<PaywallModal privacyUrl=\{PRIVACY_URL\} \/>\s*<\/View>\s*\);/);
  assert.equal((app.match(/<PaywallModal /g) ?? []).length, 2);
  // The Face ID cover is drawn after the app, so it stays above the upgrade screen.
  assert.match(app, /<LockGate>\s*<Shell \/>\s*<\/LockGate>/);
  // Every gate site, and nothing between a locked tap and askPro.
  const sites = [
    ['App.tsx', "askPro('items')"],
    ['App.tsx', "askPro('pro')"],
    ['src/screens/Counts.tsx', "askPro('count')"],
    ['src/screens/Export.tsx', "askPro('pdf')"],
    ['src/screens/Export.tsx', "askPro('csv')"],
    ['src/screens/StockList.tsx', "onPress={() => askPro('value')}"],
    ['src/screens/ItemScreen.tsx', "onPress={() => askPro('value')}"],
    ['src/screens/Settings.tsx', "askPro('lock')"],
    ['src/screens/Settings.tsx', "onPress={() => askPro('pro')}"],
  ];
  for (const [f, s] of sites) assert.ok(read(f).includes(s), `${f}: ${s}`);
});

test('the free plan: 25 items, the first count, the first PDF; value, CSV and lock with Pro', () => {
  assert.equal(G.FREE_ITEMS, 25);
  assert.equal(G.canAddItem(false, 24), true);
  assert.equal(G.canAddItem(false, 25), false);
  assert.equal(G.canStartCount(false, 0), true);
  assert.equal(G.canStartCount(false, 1), false);
  assert.equal(G.canExportPdf(false, 0), true);
  assert.equal(G.canExportPdf(false, 1), false);
  assert.equal(G.canExportCsv(false), false);
  for (const f of [G.canAddItem(true, 9999), G.canStartCount(true, 50), G.canExportPdf(true, 50), G.canExportCsv(true), G.canSeeValue(true), G.canLock(true)]) assert.equal(f, true);
});

test('rating: after the first applied count (off screen), the first export, or a later-day launch with ten items; never mid-count', () => {
  const app = read('App.tsx');
  assert.match(app, /setCountingGuard\(\(\) => stackRef\.current\.some\(\(o\) => o\.name === 'count'\)\)/);
  assert.match(app, /maybeRequestReview\('firstCount'\)/);
  assert.match(app, /maybeRequestReview\('tenItems'\)/);
  assert.match(read('src/screens/Export.tsx'), /maybeRequestReview\('firstExport'\)/);
  assert.match(read('src/reviews.ts'), /if \(!counting\(\)\) StoreReview\.requestReview\(\)/);
});

test('the camera is asked for only on the first tap on Scan; refused, the Scan screen takes a typed code', () => {
  const sc = read('src/screens/Scanner.tsx');
  assert.match(sc, /requestPerm\(\)/);
  assert.match(sc, /The camera is off for Inventory\./);
  assert.match(sc, /onMountError=\{\(\) => setMountError\(true\)\}/);
  assert.match(sc, /barcodeScannerSettings=\{\{ barcodeTypes: \[\.\.\.SCAN_TYPES\] \}\}/);
  for (const f of ['App.tsx', 'src/screens/Intro.tsx', 'src/state.tsx', 'src/data.tsx']) assert.doesNotMatch(read(f), /CameraPermissions|requestCamera/, f);
  const proof = read('docs/scanning.md');
  for (const s of ['EAN-13', 'UPC-A', 'Code 128', 'QR', 'Needs a phone (TestFlight)', 'When camera access is refused']) assert.ok(proof.includes(s), s);
  for (const f of ['ean13', 'upca', 'code128', 'qr']) assert.ok(existsSync(`${ROOT}store/scan-test/${f}.png`), f);
});

test('build 2 scanner: opens at about 2x with a 1x and 2x switch, iOS keeps focusing, a tap focuses again with a ring, codes read anywhere, a hint after 4 seconds', async () => {
  const C = await import('../src/scanCamera.ts');
  assert.equal(C.START_ZOOM, '2x');
  assert.equal(C.ZOOM['1x'], 0);
  // About 2x on the zoom maximums iPhones report (16 to about 190): never under 1.5x, never over 2.5x.
  for (const max of [16, 32, 64, 123.75, 135, 190]) {
    const f = C.zoomFactor(C.ZOOM['2x'], max);
    assert.ok(f >= 1.5 && f <= 2.5, `${max}: ${f}`);
  }
  assert.equal(C.SLOW_HINT, 'Hold it a little farther away, or tap to focus.');
  assert.equal(C.SLOW_HINT_MS, 4000);
  const sc = read('src/screens/Scanner.tsx');
  assert.match(sc, /zoom=\{ZOOM\[zoom\]\}/);
  // 'off' is iOS continuous autofocus (expo-camera CameraEnums.swift); 'on' only for a moment after a tap.
  assert.match(sc, /autofocus=\{focusOnce \? 'on' : 'off'\}/);
  assert.match(sc, /setTimeout\(\(\) => setFocusOnce\(false\), REFOCUS_MS\)/);
  assert.match(sc, /<Pressable style=\{StyleSheet\.absoluteFill\} onPress=\{refocus\}/);
  assert.match(sc, /<FocusRing /);
  assert.match(sc, /\{SLOW_HINT\}/);
  assert.match(sc, /\['1x', '2x'\]/);
  // No small target: the corners mark the whole picture.
  assert.doesNotMatch(sc, /aim: \{ width: 270/);
  assert.doesNotMatch(sc, /inside the frame/);
  // Not the full-screen system scanner (docs/scanning.md section 2b says why).
  assert.doesNotMatch(sc, /launchScanner/);
  // expo-camera sets no region of interest, so iOS reads the whole picture.
  const swift = readFileSync(`${ROOT}node_modules/expo-camera/ios/Current/CameraSessionManager.swift`, 'utf8');
  assert.match(swift, /pow\(device\.activeFormat\.videoMaxZoomFactor \/ minZoom, delegate\.zoom\)/);
  for (const f of walk(`${ROOT}node_modules/expo-camera/ios`, ['.swift'])) assert.doesNotMatch(readFileSync(f, 'utf8'), /rectOfInterest|focusPointOfInterest/, f);
  assert.match(read('docs/scanning.md'), /## 2b\. Build 2/);
});

test('build 2 screens: the amount centered in its box at every size, the focused field above the keyboard, the note under the header, days from when the item was added', () => {
  const mv = read('src/screens/MoveSheet.tsx');
  // No giant line height on the field (it cut the top off the 7); a fixed box iOS centers in, a size that shrinks for long numbers, no Dynamic Type growth.
  assert.doesNotMatch(mv, /type\.giant, styles\.amount/);
  assert.match(mv, /amount: \{[^}]*height: 96[^}]*\}/);
  assert.doesNotMatch(mv.match(/amount: \{[^}]*\}/)[0], /lineHeight/);
  assert.match(mv, /maxFontSizeMultiplier=\{1\}/);
  assert.match(mv, /fontSize: amountSize\(text\)/);
  assert.match(mv, /return n <= 4 \? 72 : n === 5 \? 60 : n === 6 \? 50 : 42;/);
  // The days offered start on the day the item was added (or its last count), and a refusal is said, never a silent tap.
  assert.match(mv, /moveDays\(now, earliest\)/);
  assert.match(mv, /earliestMoveTime\(item\.createdAt, moves\)/);
  assert.match(mv, /setRefused\(res\.why\)/);
  // Build 3: the short day row says why, under the choices.
  assert.match(mv, /moveDaysNote\(Date\.now\(\), item\.createdAt, moves\)/);
  assert.match(mv, /\{daysNote \? <Hint/);
  assert.match(read('src/screens/ItemScreen.tsx'), /moves=\{moves\}/);
  // New item and Edit item: one screen, a FormScroll, no KeyboardAvoidingView.
  const ed = read('src/screens/EditItem.tsx');
  assert.match(ed, /<FormScroll contentContainerStyle=\{styles\.scroll\}>/);
  assert.doesNotMatch(ed, /KeyboardAvoidingView|<ScrollView/);
  const kit = read('src/ui/Shelf.tsx');
  assert.match(kit, /automaticallyAdjustKeyboardInsets/);
  for (const e of ['keyboardDidShow', 'keyboardDidChangeFrame', 'keyboardDidHide']) assert.ok(kit.includes(`'${e}'`), e);
  assert.match(kit, /const over = fieldTop \+ h \+ ABOVE_KEYBOARD - top;/);
  assert.match(kit, /reveal\?\.\(\);\s*rest\.onFocus\?\.\(e\);/);
  // The note after a move sits under the bar with the back arrow.
  assert.match(kit, /top: top \+ BAR_HEIGHT \+ space\.s/);
  assert.match(kit, /minHeight: BAR_HEIGHT/);
});

// ---------- config ----------

const CAMERA_TEXT = 'Inventory uses the camera only to read barcodes and take item photos. Nothing leaves your iPhone.';

test('app.json: identity, iPhone only, the camera and Face ID texts only, push entitlement plugin last, no background modes', () => {
  const app = JSON.parse(read('app.json')).expo;
  assert.equal(app.name, 'Inventory');
  assert.equal(app.slug, 'inventorytracker');
  assert.equal(app.ios.bundleIdentifier, 'com.bwk.inventorytracker');
  assert.equal(app.version, '1.0.0');
  assert.equal(app.ios.buildNumber, '3', 'build 3: one more than build 2');
  assert.equal(app.owner, 'bkdeveloper123');
  assert.equal(app.ios.supportsTablet, false);
  assert.equal(app.ios.infoPlist.LSApplicationCategoryType, 'public.app-category.business');
  assert.equal(JSON.parse(read('package.json')).version, app.version);
  assert.equal(app.plugins[app.plugins.length - 1], './plugins/withoutPushEntitlement');
  const opt = (name) => app.plugins.find((p) => Array.isArray(p) && p[0] === name)[1];
  assert.equal(opt('expo-camera').cameraPermission, CAMERA_TEXT);
  assert.equal(opt('expo-camera').microphonePermission, false);
  assert.equal(opt('expo-image-picker').cameraPermission, CAMERA_TEXT);
  assert.equal(opt('expo-image-picker').photosPermission, false);
  assert.match(opt('expo-local-authentication').faceIDPermission, /lock the app/);
  assert.equal(app.ios.infoPlist.UIBackgroundModes, undefined);
  assert.ok(!/expo-location|background-task|task-manager|Location/i.test(JSON.stringify(app)));
  assert.ok(!existsSync(`${ROOT}modules`), 'no local native module');
  const eas = JSON.parse(read('eas.json'));
  assert.equal(eas.cli.appVersionSource, 'local');
  assert.equal(eas.build.production.autoIncrement, false);
  assert.equal(eas.submit.production.ios.ascAppId, '6844834962');
  assert.match(read('docs/index.html'), /href="https:\/\/apps\.apple\.com\/app\/id6844834962"/);
  const deploy = read('.eas/workflows/deploy.yml');
  for (const p of ['app.json', 'src/**', 'assets/**']) assert.ok(deploy.includes(`'${p}'`));
});

test('setup values from Cowork are in app.json; no placeholder is left anywhere in the repo', () => {
  const app = JSON.parse(read('app.json')).expo;
  assert.equal(app.extra.revenueCatApiKeyIos, 'appl_tKpXVeMymAGlhuCErgNwlGubTRn');
  assert.match(app.extra.revenueCatApiKeyIos, /^appl_[A-Za-z0-9]+$/, 'the public iOS SDK key, so purchases turn on');
  assert.equal(app.extra.eas.projectId, '7e69930e-1569-4234-ac7c-d190bb42cddf');
  assert.equal(app.owner, 'bkdeveloper123');
  assert.equal(app.slug, 'inventorytracker');
  // The marker is built here so this file does not carry it.
  const mark = new RegExp(['TODO', 'COWORK'].join('_'));
  const files = walk(ROOT.replace(/\/$/, ''), ['.ts', '.tsx', '.js', '.cjs', '.mjs', '.json', '.md', '.html', '.css', '.xml', '.txt', '.yml', '.yaml', '.py']);
  assert.ok(files.length > 50, `${files.length} text files looked at`);
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), mark, f);
});

test('RevenueCat as set up: entitlement pro, the Current offering (default), and the three packages by type', () => {
  const p = read('src/purchases.ts');
  assert.match(p, /export const ENTITLEMENT_ID = 'pro';/);
  assert.match(p, /info\.entitlements\.active\[ENTITLEMENT_ID\]/);
  assert.match(p, /return offerings\.current \?\? null;/);
  assert.equal(O.planTypeOf('ANNUAL'), 'ANNUAL');
  assert.equal(O.planTypeOf('WEEKLY'), 'WEEKLY');
  assert.equal(O.planTypeOf('LIFETIME'), 'LIFETIME');
  assert.equal(O.planTypeOf('MONTHLY'), null, 'no other package is shown');
  assert.match(read('src/screens/Paywall.tsx'), /planTypeOf\(p\.packageType\) != null/);
  assert.match(read('src/screens/Intro.tsx'), /off\?\.annual[\s\S]*off\?\.weekly/);
  const m = read('store/metadata.md');
  for (const [pkg, product] of [['$rc_annual', 'inv_pro_yearly'], ['$rc_weekly', 'inv_pro_weekly'], ['$rc_lifetime', 'inv_pro_lifetime']])
    assert.match(m, new RegExp(`\`${product}\`[^\n]*\`\\${pkg}\``), `${product} is ${pkg}`);
});

test('products: ids, packages, entitlement and offering as briefed', () => {
  const m = read('store/metadata.md');
  for (const s of ['inv_pro_yearly', 'inv_pro_weekly', 'inv_pro_lifetime', '$rc_annual', '$rc_weekly', '$rc_lifetime', 'entitlement `pro`', 'offering `default`']) assert.ok(m.includes(s), s);
});

test("no network calls of the app's own: no fetch, XMLHttpRequest or WebSocket in the app source; no analytics", () => {
  for (const f of [...walk(`${ROOT}src`, ['.ts', '.tsx']), `${ROOT}App.tsx`]) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /\bfetch\(|XMLHttpRequest|WebSocket|analytics|firebase|amplitude|mixpanel|sentry/i, f);
  }
  const pkg = JSON.parse(read('package.json'));
  for (const d of Object.keys(pkg.dependencies)) assert.doesNotMatch(d, /analytics|firebase|sentry|amplitude|mixpanel|background-task|task-manager|expo-location/);
});

// ---------- copy and review safety ----------

test('copy voice: no banned words, exclamation marks or em dashes in anything a person sees', () => {
  const banned = new RegExp(`\\b(Unlock|Premium|Seamless|Effortless|${['Wel', 'come'].join('')}|Let's)\\b`);
  for (const f of visibleSources()) {
    assert.ok(!readFileSync(f, 'utf8').includes('—'), `em dash in ${f}`);
    for (const t of strings(f)) {
      assert.doesNotMatch(t, banned, `${f}: ${t}`);
      assert.doesNotMatch(t.replace(/!==?|!\w|\w!|<!|!\[|!\(/g, ''), /[A-Za-z.] *!(\s|'|"|`|<|$)/, `exclamation mark in ${f}: ${t}`);
    }
  }
});

test('review safety: no brand names; point of sale, accounting, tax and more than one user appear only as what the app is not', () => {
  const brands = /\b(Square|Shopify|QuickBooks|Xero|Excel|Google|Dropbox|iCloud|Amazon|Etsy|eBay|Clover|Sortly|Walmart|Costco|Starbucks|Coca|Pepsi|Bic|Sharpie|Numbers app)\b/;
  for (const f of visibleSources()) {
    for (const t of strings(f)) {
      assert.doesNotMatch(t, brands, `${f}: ${t.slice(0, 80)}`);
      for (const m of t.matchAll(/point of sale|\bPOS\b|accounting|\btax\b|multi-user|multiple users|your team|sync across|in the cloud/gi)) {
        const around = t.slice(Math.max(0, m.index - 120), m.index + 40).toLowerCase();
        assert.match(around, /\bnot\b|\bno\b|without|nothing/, `${f}: "${m[0]}" must be a "not": ${around}`);
      }
    }
  }
});

test('units on screen come from qtyWithUnit or unitFor (plurals); the count record says Same for no difference', () => {
  for (const f of ['src/screens/StockList.tsx', 'src/screens/Intro.tsx', 'src/screens/ItemScreen.tsx', 'src/screens/MoveSheet.tsx', 'src/screens/CountMode.tsx', 'src/screens/CountRecord.tsx', 'src/screens/ScanResult.tsx'])
    assert.doesNotMatch(read(f), />\{(item|i|one|d\.line|item\.line)\.unit\}<|\} \$\{(item|i|d\.line)\.unit\}|`\$\{item\.unit\} on hand`/, f);
  const itemScreen = read('src/screens/ItemScreen.tsx');
  assert.match(itemScreen, /\$\{money\(item\.cost\)\} \$\{perUnit\(item\.unit\)\}/);
  assert.match(itemScreen, /\$\{money\(item\.price\)\} \$\{perUnit\(item\.unit\)\}/);
  assert.doesNotMatch(itemScreen, /\)\} each`/, 'no fixed "each" after a cost or price');
  const rec = read('src/screens/CountRecord.tsx');
  assert.match(rec, /d === 0 \? \(\s*<Text style=\{\[type\.strong, \{ color: theme\.inkSoft \}\]\}>Same<\/Text>/);
  assert.doesNotMatch(rec, /: '0'\}/);
});

test('the words the brief asks for', () => {
  assert.match(read('src/screens/StockList.tsx'), /Add your first item to start counting\./);
  assert.match(read('src/screens/Export.tsx'), /'Saved as PDF\.'/);
  assert.equal(S.lowLine(3), '3 items are at or under their reorder level.');
  assert.match(read('src/reminder.ts'), /Inventory Pro renews tomorrow\./);
});

// ---------- store text ----------

const section = (m, head) => {
  const i = m.indexOf(`## ${head}`);
  return m.slice(m.indexOf('\n', i) + 1).split('\n')[0];
};
const wordsOf = (t) => t.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const TAKEN_NAMES = ['Inventory Tracker - Stock', 'Inventory Tracker for Business', 'Inventory Tracker & Management'];

test('store: the name Apple accepted, the subtitle, and keywords with no word of either', () => {
  const m = read('store/metadata.md');
  const name = section(m, 'Name');
  const sub = section(m, 'Subtitle');
  const kw = section(m, 'Keywords, English');
  assert.equal(name, 'Inventory Tracker: Management');
  assert.equal(sub, 'Barcode Scanner, Stock Count');
  assert.ok(name.length <= 30 && sub.length <= 30);
  assert.ok(Buffer.byteLength(kw) <= 100 && !/\s/.test(kw));
  const taken = new Set(wordsOf(`${name} ${sub}`));
  for (const w of kw.split(',')) assert.ok(!taken.has(w), w);
  assert.equal(new Set(kw.split(',')).size, kw.split(',').length);
  for (const [label, text] of [['Name', name], ['Subtitle', sub]]) assert.ok(m.includes(`## ${label} (${text.length}/30)`));
  assert.ok(m.includes(`(${Buffer.byteLength(kw)}/100)`));
  const promo = section(m, 'Promotional text');
  assert.ok(promo.length <= 170);
  assert.ok(m.includes(`## Promotional text (${promo.length}/170)`));
});

test('store: the ten listings, each with its own name, subtitle and keywords within the limits, no word twice in a listing, none of the taken names', () => {
  const m = read('store/metadata.md');
  const table = m.slice(m.indexOf('## Extra listings indexed for US search'), m.indexOf('## Promotional text'));
  const rows = table.split('\n').filter((l) => /^\| [A-Z]/.test(l) && !l.startsWith('| Listing')).map((r) => r.split('|').slice(1, -1).map((c) => c.trim()));
  assert.deepEqual(rows.map((r) => r[0]), ['Spanish (Mexico)', 'Arabic', 'French', 'Korean', 'Portuguese (Brazil)', 'Russian', 'Vietnamese', 'Chinese (Simplified)', 'Chinese (Traditional)']);
  const all = rows.map((r) => r.slice(1).map((c) => c.replace(/ \(\d+\/\d+\)$/, '')));
  all.push([section(m, 'Name'), section(m, 'Subtitle'), section(m, 'Keywords, English')]);
  const names = new Set();
  rows.forEach((r, i) => {
    const [name, sub, kw] = all[i];
    assert.equal(r[1], `${name} (${name.length}/30)`);
    assert.equal(r[2], `${sub} (${sub.length}/30)`);
    assert.equal(r[3], `${kw} (${Buffer.byteLength(kw)}/100)`);
  });
  for (const [name, sub, kw] of all) {
    assert.ok(name.length <= 30 && sub.length <= 30, name);
    assert.ok(Buffer.byteLength(kw) <= 100 && !/\s/.test(kw), name);
    const words = [...wordsOf(`${name} ${sub}`), ...kw.split(',')];
    assert.equal(new Set(words).size, words.length, `${name}: a word repeated in the listing`);
    assert.ok(!TAKEN_NAMES.some((t) => t.toLowerCase() === name.toLowerCase()), name);
    assert.ok(!names.has(name), `${name} used twice`);
    names.add(name);
  }
});

test('store: description leads with outcomes; Business and Productivity; privacy label Purchases only; 4+; review note; six screenshots', () => {
  const m = read('store/metadata.md');
  const desc = m.slice(m.indexOf('## Description'), m.indexOf("## What's New"));
  for (const s of ['See what you have', 'know what is running low', 'count the shelves', 'Scan a barcode to find anything', 'Hand over a stock sheet', 'Nothing leaves the phone']) assert.ok(desc.includes(s), s);
  assert.match(m, /Primary: Business\. Secondary: Productivity\./);
  assert.match(m, /Purchases \(Purchase History\), used for App Functionality, not linked to the user's identity, not used for tracking\./);
  assert.match(m, /^4\+/m);
  const review = m.slice(m.indexOf('## App Review note'), m.indexOf('## Screenshots')).toLowerCase();
  for (const s of ['free:', 'pro:', 'close button', 'no account', 'sample items', 'restore purchases', 'separate product from our home inventory app', 'different', 'type a code']) assert.ok(review.includes(s) || (s === 'different' && review.includes('its own data model')), s);
  const shots = m.slice(m.indexOf('## Screenshots')).split('\n').filter((l) => /^\d\. /.test(l));
  assert.equal(shots.length, 6);
  for (const k of ['stock list', 'count mode', 'scanner', 'low stock', 'pdf', 'history']) assert.ok(shots.some((l) => l.toLowerCase().includes(k)), k);
});

test('store screenshots: six at 1320x2868 and six at 1206x2622, the review screenshot at 1179x2556, RGB with no alpha, captions and md5s as the README and metadata say', () => {
  const D = `${ROOT}store/screenshots/`;
  const m = read('store/metadata.md');
  const readme = read('store/screenshots/README.md');
  const caps = ['Inventory Tracker', 'Count the Shelves in Minutes', 'Scan to Find Anything', 'See What Is Running Low', 'Hand Over a Clean Stock Sheet', 'Every Change, Kept'];
  const keys = ['1-inventory-tracker', '2-count', '3-scan', '4-low', '5-sheet', '6-history'];
  // The PNG header: width, height, 8 bits, colour type 2 (RGB, no alpha).
  const head = (f) => {
    const b = readFileSync(D + f);
    assert.equal(b.toString('ascii', 12, 16), 'IHDR', f);
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), depth: b[24], colour: b[25], md5: createHash('md5').update(b).digest('hex') };
  };
  const shots = m.slice(m.indexOf('## Screenshots')).split('\n').filter((l) => /^\d\. /.test(l));
  const files = [];
  for (const [tag, w, h] of [['6.9', 1320, 2868], ['6.3', 1206, 2622]]) keys.forEach((k, i) => files.push([`${tag}-${k}.png`, w, h, caps[i]]));
  files.push(['review-upgrade-screen.png', 1179, 2556, null]);
  for (const [f, w, h, cap] of files) {
    const p = head(f);
    assert.deepEqual([p.w, p.h, p.depth, p.colour], [w, h, 8, 2], f);
    const line = readme.split('\n').find((l) => l.startsWith(`| ${f} |`));
    assert.ok(line, `${f} in the README`);
    assert.ok(line.includes(`| ${w}x${h} |`) && line.includes(`| ${p.md5} |`), `${f}: size and md5 in the README`);
    if (cap) assert.ok(line.includes(`| ${cap} |`), `${f}: caption`);
  }
  assert.equal(readdirSync(D).filter((f) => f.endsWith('.png')).length, 13, 'nothing else in the folder');
  // Metadata: the six captions in order, caption 1 the main keyword, each naming its two files; the review screenshot with the real prices.
  caps.forEach((c, i) => {
    assert.ok(shots[i].startsWith(`${i + 1}. "${c}":`), c);
    assert.ok(shots[i].includes(`6.9-${keys[i]}.png`) && shots[i].includes(`6.3-${keys[i]}.png`), c);
  });
  assert.match(m, /review-upgrade-screen\.png/);
  for (const t of ['$39.99 a year with 7 days free', '$6.99 a week with 3 days free', '$79.99 once']) assert.ok(m.includes(t) && readme.includes(t), t);
  for (const t of [m, readme]) assert.doesNotMatch(t, /\u2014/);
});

// ---------- site and design ----------

test('website: landing, privacy, support with the FAQ (first question as briefed), sitemap and robots; the support email only', () => {
  for (const f of ['index.html', 'privacy.html', 'support.html', 'sitemap.xml', 'robots.txt', 'style.css', 'og-image.png', 'icon-512.png', 'apple-touch-icon.png']) assert.ok(existsSync(`${ROOT}docs/${f}`), f);
  const sup = read('docs/support.html');
  assert.match(sup, /FAQPage/);
  assert.match(sup, /"name": "How do I keep track of inventory on my iPhone\?"/);
  assert.match(sup.slice(sup.indexOf('<body>')), /^[\s\S]*?<summary>How do I keep track of inventory on my iPhone\?<\/summary>/);
  assert.ok(sup.indexOf('<summary>How do I keep track of inventory on my iPhone?') < sup.indexOf('<summary>', sup.indexOf('<summary>How do I keep track') + 10));
  assert.ok((sup.match(/<details/g) ?? []).length >= 12);
  for (const f of ['index.html', 'privacy.html', 'support.html']) {
    const html = read(`docs/${f}`);
    for (const e of html.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? []) assert.equal(e, 'bkdigitalleads@gmail.com');
    for (const img of html.match(/src="([^"]+)"/g) ?? []) assert.ok(existsSync(`${ROOT}docs/${img.slice(5, -1)}`), img);
    assert.match(html, /no account|No account/);
  }
  assert.match(read('docs/privacy.html'), /Purchases, not linked to you, not used for tracking/);
  assert.match(read('docs/privacy.html'), /only to read barcodes and take item photos/);
  assert.match(read('docs/robots.txt'), /inventorytracker\/sitemap\.xml/);
  assert.match(read('src/links.ts'), /SUPPORT_EMAIL = 'bkdigitalleads@gmail\.com'/);
});

const pngSize = (f) => {
  const b = readFileSync(f);
  return [b.readUInt32BE(16), b.readUInt32BE(20), b[25]];
};

test('design: every brief screen rendered at 393x852 points (2x), light and dark (12, 17 and 18 in store state A, with B kept beside them); three icon options, Shelf picked', () => {
  const need = ['01-stock-list', '02-item-history', '03-stock-in', '04-stock-out', '05-scanner', '06-scan-found', '07-count-mode', '08-count-review', '10-low-stock', '09-count-record', '11-pdf-sheet', '13-settings', '14-onboarding-1', '15-onboarding-2', '16-onboarding-3', '19-scanner-camera-off', '22-scanner-hint', '23-scanner-focus', '24-toast-after-move', '25-history-by-date', '26-day-row-added-today', '27-day-row-added-last-week', ...['12-paywall-in-app', '17-trial', '18-paywall-onboarding'].flatMap((n) => [n, `${n}-B-yearly-no-trial`])];
  for (const n of need)
    for (const s of ['light', 'dark']) {
      const f = `${ROOT}docs/design/after/${n}-${s}.png`;
      assert.ok(existsSync(f), f);
      assert.deepEqual(pngSize(f).slice(0, 2), [786, 1704], f);
    }
  assert.ok(existsSync(`${ROOT}docs/design/icon-options.png`));
  const icon = read('store/icon.js');
  assert.match(icon, /const CHOSEN = 'shelf';/, "Brian's pick, Dec 9");
  for (const c of ['shelf', 'crate', 'tag']) assert.match(icon, new RegExp(`\\b${c}: \\(\\) =>`));
  assert.match(read('docs/design/NOTES.md'), /Brian picked 1\. Shelf/);
  assert.ok(!readdirSync(`${ROOT}docs/design/after`).some((f) => f.includes('-A-yearly')), 'A is the main file, not a second copy');
});

/** The first pixel of a PNG: on the first row every filter predicts from zeros, so the bytes after the filter byte are the pixel. */
function firstPixel(f) {
  const b = readFileSync(f);
  const idat = [];
  for (let i = 8; i < b.length; ) {
    const len = b.readUInt32BE(i);
    if (b.toString('latin1', i + 4, i + 8) === 'IDAT') idat.push(b.subarray(i + 8, i + 8 + len));
    i += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  return [...raw.subarray(1, b[25] === 6 ? 5 : 4)];
}

test('icon: Shelf ships, 1024 square RGB with no alpha and square corners (iOS rounds them); the site logo keeps clear corners', () => {
  assert.deepEqual(pngSize(`${ROOT}assets/icon.png`), [1024, 1024, 2]);
  assert.deepEqual(firstPixel(`${ROOT}assets/icon.png`), [0xc2, 0x41, 0x0c], 'the corner is the orange tile, not a rounded corner');
  assert.deepEqual(firstPixel(`${ROOT}docs/apple-touch-icon.png`), [0xc2, 0x41, 0x0c]);
  assert.equal(pngSize(`${ROOT}docs/icon-512.png`)[2], 6);
  assert.equal(firstPixel(`${ROOT}docs/icon-512.png`)[3], 0, 'the website logo has clear rounded corners');
  const app = JSON.parse(read('app.json')).expo;
  assert.equal(app.icon, './assets/icon.png');
  assert.equal(app.android.adaptiveIcon.backgroundColor, '#C2410C');
});

test('theme: one accent, used on the main button, the scan key, the scan line and plus and minus only', () => {
  const uses = [...walk(`${ROOT}src`, ['.tsx']), `${ROOT}App.tsx`].flatMap((f) => (readFileSync(f, 'utf8').match(/theme\.accent\b/g) ?? []).map(() => f.replace(ROOT, '')));
  const allowed = new Set(['src/ui/Shelf.tsx', 'src/ui/Tabs.tsx', 'src/screens/CountMode.tsx', 'src/screens/EditItem.tsx', 'src/screens/Intro.tsx', 'src/screens/Scanner.tsx']);
  for (const f of uses) assert.ok(allowed.has(f), `theme.accent in ${f}`);
  for (const f of walk(`${ROOT}src/screens`, ['.tsx'])) assert.doesNotMatch(readFileSync(f, 'utf8'), /color: '#(?!FFFFFF)[0-9A-Fa-f]{6}'/, `ad hoc colour in ${f}`);
});

test('fonts: only SIL OFL, with the licence; digits all one width; a plain zero everywhere, the slashed zero only in the code face (build 2)', async () => {
  assert.match(read('assets/fonts/OFL-AtkinsonHyperlegibleNext.txt'), /SIL Open Font License/);
  const fonts = readdirSync(`${ROOT}assets/fonts`).filter((f) => f.endsWith('.ttf'));
  assert.deepEqual(fonts.sort(), ['AtkinsonNextCode-Regular.ttf', 'AtkinsonNextTab-Bold.ttf', 'AtkinsonNextTab-ExtraBold.ttf', 'AtkinsonNextTab-Regular.ttf', 'AtkinsonNextTab-SemiBold.ttf']);
  assert.match(read('docs/fonts/OFL-AtkinsonHyperlegibleNext.txt'), /SIL Open Font License/);
  const fontkit = (await import('@pdf-lib/fontkit')).default;
  const outlines = (font, ch) => font.layout(ch).glyphs[0].path.commands.filter((c) => c.command === 'moveTo').length;
  for (const f of fonts) {
    const font = fontkit.create(readFileSync(`${ROOT}assets/fonts/${f}`));
    const widths = new Set('0123456789'.split('').map((d) => font.layout(d).glyphs[0].advanceWidth));
    assert.equal(widths.size, 1, f);
    // The plain zero is an outline and one counter; the slashed zero's counter is cut in two.
    assert.equal(outlines(font, '0'), f.startsWith('AtkinsonNextCode') ? 3 : 2, f);
    assert.equal(font.familyName, f.startsWith('AtkinsonNextCode') ? 'Atkinson Next Code' : 'Atkinson Next Tab', f);
  }
  // The code face is used for codes only: the code line on an item, a scan result, the list row, the two code fields and the PDF.
  assert.match(read('src/theme.ts'), /\[fonts\.code\]: require\('\.\.\/assets\/fonts\/AtkinsonNextCode-Regular\.ttf'\)/);
  const uses = visibleSources().filter((f) => f.endsWith('.tsx') && readFileSync(f, 'utf8').includes('fonts.code')).map((f) => f.replace(ROOT, '')).sort();
  assert.deepEqual(uses, ['src/screens/EditItem.tsx', 'src/screens/ItemScreen.tsx', 'src/screens/ScanResult.tsx', 'src/screens/Scanner.tsx', 'src/screens/StockList.tsx', 'src/ui/PageView.tsx']);
  assert.match(read('src/screens/ItemScreen.tsx'), /<Text style=\{\{ fontFamily: fonts\.code \}\}>\{item\.code\}<\/Text>/);
  assert.match(read('src/pdf/layout.ts'), /text\(x0, y \+ 24, r\.code, 'code'/);
  assert.match(read('store/fonts.py'), /plain_zero\(f, "zero"\)/);
});
