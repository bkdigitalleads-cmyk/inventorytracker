# Inventory, design notes (1.0.0)

## The idea: the shelf label

A working tool for a stockroom, read at arm's length, often with one hand and a box in the other, sometimes in a dim back room. It looks like a printed shelf label: black ink on plain stock paper, big figures, big plus and minus, nothing decorative.

- **Paper and ink.** Light: paper #F4F4F1, cards #FFFFFF, ink #0E0F10. Dark (follows the system): #0C0D0E, cards #17191B, ink #F2F2EF. Every token is in src/theme.ts; screens use only tokens.
- **One accent, label orange** (#C2410C light, #FF7A3D dark with near-black letters). It means "do this" and is used only on the main button of a screen (Go), the scan key (tab bar and count mode), the scan line in the camera view, and the plus and minus keys. Nothing else is orange.
- **Low is a black tag, not a colour.** LOW is solid ink with paper letters (inverted in dark), so it reads in any light, for colour-blind eyes, and in print. Picked choices are solid ink too.
- **Type.** Atkinson Next Tab: Atkinson Hyperlegible Next (SIL OFL, licence in assets/fonts), made to tell look-alike letters and digits apart (0 and O, 1 and l, 5 and S, 8 and B), with tabular figures made the default by store/fonts.py so columns of quantities line up. Build 2: its zero is plain (a slashed zero read as another character in the big numbers); barcodes and SKU codes keep the slashed zero in Atkinson Next Code, the same face, where telling 0 from O matters. The scale is larger than usual: giant 72 for the quantity on an item, title 30, figure 26 for numbers in rows, body 18, small 15. The same font is on the PDF sheets.
- **Touch.** Every control is at least 48 points; the main button and the plus and minus keys are 60 to 76. The tab bar puts Scan in the middle, where a thumb rests.
- **Disabled says why.** A button that can not be used looks off and, when tapped, says why in the notice line ("Type an amount above 0.", "Only 4 box on hand.", "Count at least one item first."). Sheets show the same line, above the dimmed screen.
- **Working and done.** Go and Plain show a spinner while working and a check mark when done: Continue on the upgrade screen, Share PDF, Print, Share CSV, Apply count, Save item, Add and Take out.
- **Motion is quiet.** Sheets fade. A light tick on plus, minus and picks, a firmer one on a scan, a success tap on a save.

Nothing here is Barometer's or the home inventory app's: no fog background, no teal, no dial, no Archivo, no rounded pill buttons, no room or box data model, and the wording is new. The kit has its own names (src/ui/Shelf.tsx): Press, Go, Plain, Key, Bump, Bin, Line, Flip, LowTag, Head, Hint, Label, Entry, Choice, Bar, Toast, Sheet; plus Tabs, Icon (drawn in src/ui/Icon.tsx, no icon pack) and PageView.

## Screens

- **Stock** (tab): totals (items, units, value at cost with Pro), the low bar ("3 items are at or under their reorder level."), search and sort, then rows with the quantity large on the right and LOW over it. Empty: "Add your first item to start counting." with Add item and Try it with sample items.
- **Item**: the name, code and place, the giant quantity between minus and plus, Stock out and Stock in, details, and the history, newest first ("+10 Received", "−40 Used", "Count −2").
- **Stock in and out**: a sheet with the item, the amount between minus and plus, "6 bag on hand now, 16 bag after.", the day (today or the last six days), a reason if you like, and Add 10 or Take out 40.
- **Scan**: the camera with a frame, Light and Type it; the result sheet (Found, Which one?, Not on your list). Camera off: a typed-code screen that works the same.
- **Count**: progress ("5 of 10 counted, 2 differences."), To count, All and Differences, a row per item with what is on hand, the counted field between minus and plus, Same, and the difference as a black tag; Review lists only the differences and Apply count sets them in one step; the kept count reads like a receipt.
- **Low**: the low items emptiest first, "150 of 200", "Order 51+", and Share the low stock list.
- **Share**: the sheet (stock list or low stock), the business name, the first page as it prints, Share PDF, Print and Share CSV.
- **Upgrade screen** (Attendance Tracker's layout): headline and features scroll; the plans (Yearly first, then Weekly, then Lifetime; Yearly preselected, or the plan whose trial the trial screen just offered), Continue, "No payment now" and the legal lines are pinned below. The close button is top right (after 3 seconds on the onboarding one).
- **Settings**: business name, Share a stock sheet, Face ID lock, sample items, Pro and Restore, help, About with the version (seven taps open the test tools in test builds only).
- **Onboarding**: Know what you have; Count the shelves in minutes; Hand over a clean stock sheet (the real PDF page drawn from the sample items); then the trial and reminder screens when a trial is on offer; then the upgrade screen.

## Renders

`after/` holds the screens the brief asks for, 393x852 points at 2x, light and dark, from a throwaway web copy of the app (not in the repo): the real App.tsx, screens, kit and PDF layout on react-native-web, with SQLite swapped for sql.js running the real src/db/repo.ts and migrations, seeded with the ten sample items from src/sample.ts; a stand-in camera (a drawn box label with the EAN-13 from the scan test sheet, handed over as iOS does); a stubbed store with the real App Store prices ($39.99 a year with 7 days free, $6.99 a week with 3 days free, $79.99 once; on the phone they come from StoreKit) in two store states, A with 7 days free on Yearly too (Brian's pick, Dec 9; every scene not named for a state is A) and B with no trial on Yearly; a drawn status bar; the clock pinned to Tuesday, Dec 8, 2026, 9:41 AM in New York. Each scene is reached by tapping through the app as a person would. Haptics, Dynamic Type, VoiceOver, the iOS switch, the keyboard and the share and print sheets are not visible in them.

1. `01-stock-list`: the stock list on the free plan, low items first (sorted Low first), value at cost locked
2. `02-item-history`: Coffee beans, 6 bags, with plus and minus, details and the start of the history
3. `03-stock-in`: Stock in, 10 bags, "6 bags on hand now, 16 bags after."
4. `04-stock-out`: Stock out, 40 paper cups, reason Used
5. `05-scanner`: the scanner with a box label in the frame
6. `06-scan-found`: the Found sheet after the scan: Gel pens, black, 24 on hand
7. `07-count-mode`: a count of everything with two differences (Gel pens 2 short, Oat milk 1 over)
8. `08-count-review`: Review with the two differences and Apply count
9. `09-count-record`: the kept count after Apply; rows with no difference say Same
10. `10-low-stock`: the low stock list with how many to order
11. `11-pdf-sheet`: Share, with the PDF stock list and the business name at the top; the first PDF is free
12. `12-paywall-in-app`: the in-app upgrade screen opened by the locked value at cost, Yearly selected (store state A); `12-paywall-in-app-B-yearly-no-trial`: the same in store state B
13. `13-settings`: Settings on the free plan
14. `14` to `16`: the three onboarding screens; `17-trial` (store state A: Try Pro free for 7 days, then $39.99 a year): the trial screen; `18-paywall-onboarding` (A: Yearly selected): the onboarding upgrade screen after Try it free, close button showing. Brian picked A (Dec 9). The B files (`17-trial-B-yearly-no-trial`: Try Pro free for 3 days, then $6.99 a week; `18-paywall-onboarding-B-yearly-no-trial`: Weekly selected, the trial just offered) stay, as the code still handles a store with no Yearly trial.
15. `19-scanner-camera-off`: the Scan screen with camera access refused: type a code
16. `20-empty`: the empty list; `21-stock-list-pro`: the stock list with Pro (value at cost $270.80)
17. Build 2 (Dec 13): `22-scanner-hint`: the scanner at 2x after 4 seconds with no read, "Hold it a little farther away, or tap to focus."; `23-scanner-focus`: the focus ring where the picture was tapped; `24-toast-after-move`: the note after a stock out, under the header; `25-history-by-date`: 12 received dated Yesterday, in its place by date, the balances following from the one below. Every scene was re-rendered for build 2: numbers, money and dates have a plain zero, and codes keep the slashed zero.
18. Build 3 (Dec 15): `26-day-row-added-today`: Stock in on an item added today, the Day row with Today only and the line "Today only, as this item was added today."; `27-day-row-added-last-week`: an item added seven days ago, all seven days and no line.

## Icon

`icon-options.png` has three concepts, each large and at 60 px on a light and a dark wallpaper, drawn by `node store/icon.js options`: 1. Shelf (a stockroom shelf in label orange, one shelf running low), 2. Crate (an orange carton with a plus key, on ink), 3. Tag (a shelf label with a barcode, on paper). Brian picked 1. Shelf (Dec 9, 2026): `CHOSEN` in store/icon.js is 'shelf', and `node store/icon.js` wrote the app icon (1024 square, RGB, no transparency, square corners, as iOS rounds them), the splash icons, the favicon and the website icons (apple-touch-icon, and icon-512 with clear rounded corners for the page). The og-image shows two screens, not the icon, so it is unchanged.
