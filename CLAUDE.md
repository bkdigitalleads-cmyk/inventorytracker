@AGENTS.md

# Inventory (inventorytracker)

App #22 in Brian's iOS app portfolio (seller bkdigitalleads-cmyk). Expo SDK 57, React Native 0.86, TypeScript, expo-camera (barcode scanning and item photos), expo-image-picker and expo-image-manipulator (item photos, kept small, on the phone only), expo-local-authentication (the Face ID lock, Pro), expo-sqlite (items, movements, counts and settings), pdf-lib with @pdf-lib/fontkit (the stock sheet PDF), react-native-svg (glyphs, the PDF preview drawn from the same layout), RevenueCat, expo-notifications (local only: the trial reminder). Engine forked from Barometer (barometer main at 6e42cc7, Dec 9, 2026), which came from Cash Counter, Estimate Maker, Signature Maker, Migraine Log, Image to Text, Pumping and Odo 1.0.6. Barometer's pressure, chart, alert, altimeter and background modules and its Swift module were dropped. The upgrade screen layout follows Attend (Yearly first and preselected, then Weekly, then Lifetime; plans, Continue and the legal lines pinned under the scroll). The camera setup follows Timestamp Camera.

- App Store name: "Inventory Tracker: Management" (29; Apple refused "Inventory Tracker & Management" as taken). Subtitle "Barcode Scanner, Stock Count". Never use "Inventory Tracker - Stock" or "Inventory Tracker for Business". Home screen and in-app name: "Inventory". Category Business, secondary Productivity. Age rating 4+. Bundle ID com.bwk.inventorytracker. Expo slug and scheme: inventorytracker. Owner bkdeveloper123. GitHub: bkdigitalleads-cmyk/inventorytracker.
- eas.json `ascAppId` is 6844834962, and the website's App Store button links to that app id. The purchases exist in App Store Connect: inv_pro_yearly, inv_pro_weekly, inv_pro_lifetime.
- Set up (Dec 10, 2026, values from Cowork): app.json `extra.revenueCatApiKeyIos` is the public RevenueCat iOS SDK key (starts with `appl_`, so purchases are on; the app runs with purchases off whenever it does not), and app.json `extra.eas.projectId` is 7e69930e-1569-4234-ac7c-d190bb42cddf (Expo project bkdeveloper123/inventorytracker). RevenueCat: entitlement `pro`, offering `default` (it must stay the Current offering, as the app reads `offerings.current`) with $rc_annual (inv_pro_yearly), $rc_weekly (inv_pro_weekly) and $rc_lifetime (inv_pro_lifetime). No placeholders are left; a test looks for one across the whole repo.
- Not in the store yet. 1.0.0 build 1 is on branch claude/inventory-1.0.0 (PR, not merged, never built). Merging it to main starts the first EAS build (a paid credit): only with Brian's go.
- What it is: a stock list for a small business (a shop, a stockroom, a market stall, a workshop). Items with a quantity, a reorder level, a cost and price, a location and a photo; stock in and out with a reason; the low list; scanning a barcode to find, add or count an item, or typing the code; count mode for a shelf count with a review of the differences before they are applied; a stock sheet PDF and CSV. No account, no server.
- Guardrail, always: it is a stock list. It is not a point of sale, accounting, tax or a multi-user system, and every text that mentions those says "not". No brand names anywhere (no store chains, no spreadsheet or cloud brands). The camera is asked for only on the first tap on Scan or Take photo, and when it is refused everything else works and a code can be typed.

## Scanning (read before touching src/screens/Scanner.tsx or src/barcode.ts)

- expo-camera's CameraView with `barcodeScannerSettings` reads the four types the app asks for (src/barcode.ts `SCAN_TYPES`): EAN-13, UPC-A, Code 128 and QR. docs/scanning.md is the proof: the expo-camera source that maps the types on iOS, and a test sheet decoded off screen.
- On iOS, UPC-A arrives as `{ type: 'ean13', data: '036000291452' }` (expo-camera drops the leading 0 of an EAN-13 that starts with 0). src/barcode.ts `codeKey` makes UPC-A and its EAN-13 form the same key and `readScan` checks the GS1 check digit; a scan with a wrong check digit is ignored, not stored.
- A scan pauses 1.2 seconds before the next one is taken, so a code held in front of the camera counts once. In count mode each scan adds one.
- What needs a phone: the camera, the scan speed, focus on small codes, the torch and the permission prompt. docs/scanning.md lists them; NOTES.md has the TestFlight checklist.

## How shipping works (read before every push)

- A push to `main` that touches app.json, eas.json, package*.json, App.tsx, index.ts, src/ or assets/ starts an EAS workflow (.eas/workflows/deploy.yml) once the Expo project is connected. It builds iOS in the cloud and uploads the build to App Store Connect / TestFlight. Every such push costs a paid build credit.
- Never merge to `main` without Brian. Work on a branch and open a PR.
- Pushes that only change Markdown files (CLAUDE.md, NOTES.md, README.md, store/metadata.md), store/ or docs/ do not build.
- Version numbers are local (`appVersionSource: local`, no auto-increment). Before any push that builds: raise `ios.buildNumber` in app.json by 1, and raise `version` when it will become a new App Store release. A build number that was already used makes the upload fail.
- Before every commit: run `npx tsc --noEmit` and `npm test`, and fix every error.
- Batch the changes for one app into one push. Ask Brian before any push that builds, and say what is in it.
- Submitting for App Review, release dates, prices, the subtitle, keywords, the age rating and screenshots all happen in App Store Connect. Brian and his Cowork session handle that side. Do not try to do it from here.

## Rules

- Brian handles every credential and sign-in. Never type, paste, print or store passwords, tokens or API keys (the RevenueCat key in app.json is the public SDK key and belongs there once Cowork sends it). If git push asks for credentials, stop and tell Brian.
- No spending (paid services, EAS builds beyond what Brian approved) without Brian saying go.
- Never change the RevenueCat entitlement id `pro`, the offering `default`, the product ids (inv_pro_yearly, inv_pro_weekly, inv_pro_lifetime), the packages ($rc_annual, $rc_weekly, $rc_lifetime) or the logic in src/purchases.ts (a copy of the engine's, with the foreground Pro re-check in state.tsx) without Brian asking. Paying users must never lose Pro. Prices and trial text on screen always come from StoreKit through RevenueCat.
- Free forever (src/gates.ts holds the rules, with checks): up to 25 items, stock in and out, the low list, scanning, search, the first count and the first PDF. Pro: unlimited items, every count after the first, every PDF after the first and all CSV, value totals, and the Face ID lock. The upgrade screen opens on adding item 26, on a second count, on a second PDF or any CSV, on the value, on the Face ID lock, and from Settings. Both upgrade screens put Yearly first, then Weekly, then Lifetime, and preselect Yearly, with one exception: right after the onboarding trial screen, the upgrade screen preselects the plan whose trial it offered (Yearly in the store as set on Dec 9, with 7 days free on Yearly and 3 on Weekly, Brian's pick A; Weekly when only Weekly has a trial, state B, which the code still handles), so Continue starts the trial just offered (src/offer.ts `trialPlanOf` and `preselect`, with checks for both store states). Never delete what someone made: items over 25 stay and can be edited and counted.
- Quantities are whole numbers or decimals kept as numbers; money is kept in cents (src/money.ts). The stock math is in src/stock.ts, counts in src/count.ts, codes in src/barcode.ts, search in src/search.ts, the CSV in src/csv.ts, the PDF layout in src/pdf/layout.ts, all unit-tested. Do not do this math anywhere else.
- A count never changes stock until the review's Apply count. Applying writes one movement of kind `count` per changed item, so the item history shows it.
- The database only ever gains migrations (src/db/schema.ts `MIGRATIONS`). Never edit or reorder a shipped migration; add a new one. Old rows must still read.
- Do not change the app name, subtitle, keywords or the rating-prompt triggers (after the first applied count, once off the count screen; after the first export; a later-day launch with ten or more items; never while counting; at most one per launch, each once ever) without asking.
- Keep changes small. Fix what the task needs and tidy only the files you already touch. List anything else you notice in NOTES.md under "Noticed, not changed" instead of fixing it. No broad refactors, dependency upgrades or Expo SDK upgrades unless Brian asks.
- Copy voice: plain, short. No "Unlock", "Premium", "Seamless", "Effortless", "Welcome", "Let's", exclamation marks or em dashes in any user-facing text (app, notifications, PDFs, store text, website), in commits or pull requests. Examples: "Add your first item to start counting.", "3 items are at or under their reorder level.", "Saved as PDF." Support email bkdigitalleads@gmail.com only.
- Design (docs/design/NOTES.md) uses the theme's tokens, never ad hoc values. The accent (label orange) is on the main button, the scan key and the scan line, and plus and minus only. Glyphs are drawn in src/ui/Icon.tsx. No icon pack.
- Fonts: only SIL OFL fonts, each with its licence in assets/fonts. Atkinson Next Tab is Atkinson Hyperlegible Next with its tabular figures made the default by store/fonts.py (source in store/fonts-src).
- plugins/withoutPushEntitlement.js stays last in app.json plugins. After touching plugins, check `npx expo config --type introspect` still shows `ios.entitlements` as `{}`, only NSCameraUsageDescription and NSFaceIDUsageDescription as usage strings, and no UIBackgroundModes.
- Items, photos and counts stay on the device unless the person shares a PDF or a CSV. Never add analytics, a server, sync or a network call.

## Logging (so Brian's Cowork session can follow along)

- With every commit, add an entry at the top of NOTES.md in the same commit: date, version/build, what changed and why, and how it was checked.

## Testing

- Type check: `npx tsc --noEmit`. Unit checks: `npm test`. Bundle check: `npx expo export --platform ios`. Config: `npx expo config --type introspect`.
- Pure logic has no React or native imports (it imports with a `.ts` extension so Node runs it directly), so `npm test` checks exactly what the app runs. tests/data.test.mjs runs the real SQL and migrations on node:sqlite.
- Icon: `node store/icon.js options` redraws docs/design/icon-options.png (three options: shelf, crate, tag). `node store/icon.js` writes the shipped icon files from `CHOSEN`, which is 'shelf' (Brian's pick, Dec 9, 2026); change it only when Brian picks again. Both use the preinstalled Playwright and Chromium.
- Scan test sheet: store/scan-test/make.mjs draws the four test codes and reads them back; it needs bwip-js and zxing-wasm, which are not app dependencies, so run it in a scratch folder (docs/scanning.md says how).
- Simulator (needs Xcode): Expo Go does not work (RevenueCat needs a development build). The simulator has no camera, so the Scan screen shows the typed-code field.
- Real-device check: TestFlight build from the EAS workflow, on Brian's iPhone. NOTES.md has the TestFlight checklist.
