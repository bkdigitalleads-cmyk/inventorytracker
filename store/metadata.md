# Inventory, App Store metadata (1.0.0)

Everything here is pasted into App Store Connect by Brian and Cowork. No em dashes anywhere, no brand names, no "Unlock", "Premium", "Seamless", "Effortless", "Welcome", "Let's" or exclamation marks. No claim of point of sale, accounting, tax, or more than one user or device: the app is one person's stock list on one iPhone.

App record: bundle id com.bwk.inventorytracker, SKU inventorytracker, ASC app id 6844834962 (eas.json `ascAppId`, from App Store Connect, Dec 9, 2026). The RevenueCat public iOS key (app.json `extra.revenueCatApiKeyIos`, starts with `appl_`) and the Expo project id (app.json `extra.eas.projectId`, project bkdeveloper123/inventorytracker) are in, from Cowork, Dec 10, 2026.

## Name (29/30)
Inventory Tracker: Management

Apple refused "Inventory Tracker & Management" as taken and accepted this one (Dec 9, 2026). Not "Inventory Tracker - Stock" or "Inventory Tracker for Business": both are already on the store. Home screen name and in-app name (app.json `name`): Inventory.

## Subtitle (28/30)
Barcode Scanner, Stock Count

## Keywords, English (U.S.) (100/100)
business,small,shop,manager,list,item,product,supplies,retail,qr,sku,reorder,stocktake,warehouse,low

Rule: no word from the name or the subtitle (inventory, tracker, management, barcode, scanner, stock, count), no repeats, no brand names. Changed from the starting list: "app" is out (Apple already matches it, so it was a wasted 4 bytes), "store" and "stockroom" moved to other listings, and sku, reorder, stocktake and warehouse came in. With the name and subtitle Apple can form: inventory tracker, inventory management, inventory manager, inventory app, inventory list, inventory scanner, barcode inventory, barcode scanner, stock count, stock list, stocktake, small business inventory, shop inventory, product inventory, supplies inventory, retail inventory, warehouse inventory, low stock, reorder, sku, qr scanner, item tracker.

The name follows Brian's keyword numbers (US searches a day): inventory about 650 (popularity 45), inventory tracker 590 (39), inventory management 250 (29), inventory scanner 180, barcode inventory 140, stock count 34. Inventory tracker and inventory management are the two strongest phrases after inventory itself, so both are in the name; stock count is weak, so it sits in the subtitle.

## Extra listings indexed for US search
Apple also reads these nine localizations for searches in the US store. Each holds its own English name, subtitle and keyword field, and the English description and promotional text (the app's own text is in English). Phrases form only inside one listing, so each listing leads with a different angle: a counter, shops, stocktake, reorder levels, parts and equipment, scanning, a stockroom, stock control, and sheets.

| Listing | Name | Subtitle | Keywords |
|---|---|---|---|
| Spanish (Mexico) | Stock Counter: Inventory List (29/30) | Scan, Count, Reorder Supplies (29/30) | tracker,management,barcode,scanner,business,small,shop,store,warehouse,sku,qr,item,product,retail (97/100) |
| Arabic | Inventory Manager for Shops (27/30) | Barcode, SKU & Stock Levels (27/30) | tracker,management,scanner,count,small,business,store,warehouse,stocktake,qr,item,product,supplies (98/100) |
| French | Stocktake: Shelf Count Sheet (28/30) | Inventory Counts in Minutes (27/30) | tracker,management,barcode,scanner,stock,business,small,shop,warehouse,sku,qr,audit,pdf,csv,list (96/100) |
| Korean | Stock Tracker: Inventory Log (28/30) | Reorder Levels, Low Items (25/30) | management,barcode,scanner,count,business,small,shop,store,warehouse,sku,qr,supplies,parts,retail (97/100) |
| Portuguese (Brazil) | Parts & Supplies Inventory (26/30) | Equipment, Tools, Stockroom (27/30) | tracker,management,barcode,scanner,stock,count,business,small,shop,asset,sku,qr,item,list,warehouse (99/100) |
| Russian | Inventory Scanner: SKU & QR (27/30) | Scan Barcodes, Find Any Item (28/30) | tracker,management,barcode,stock,count,business,small,shop,store,warehouse,product,supplies,list,upc (100/100) |
| Vietnamese | Stockroom: Supplies Tracker (27/30) | Count, Restock, Share as PDF (28/30) | inventory,management,barcode,scanner,stock,business,small,shop,office,church,club,pantry,csv,list (97/100) |
| Chinese (Simplified) | Inventory App: Stock Control (28/30) | Small Business Item Tracker (27/30) | management,barcode,scanner,count,shop,store,warehouse,sku,qr,supplies,product,retail,low,list (93/100) |
| Chinese (Traditional) | Product Inventory Counter (25/30) | Stock Sheets as PDF or CSV (26/30) | tracker,management,barcode,scanner,count,business,small,shop,store,warehouse,sku,qr,supplies,item (97/100) |

Every name and subtitle is at most 30 characters, every keyword field at most 100 bytes with no spaces, no listing repeats a word across its name, subtitle and keywords, and none uses the two names already taken (`npm test` checks all ten listings). Every phrase describes the app as it is: nothing says alerts, point of sale, accounting, sync, team or cloud.

## Promotional text (165/170)
Know what you have and what is running low. Count the shelves, fix every number in one step, and hand over a clean stock sheet. No account, nothing leaves the phone.

## Description
See what you have, know what is running low, and count the shelves in minutes. Inventory is a stock list for a small business: a shop, a market stall, a food truck, a salon, a club or church storeroom.

WHAT YOU GET
• See what you have: every item, how many, where it lives, and what it cost
• Know what is running low: set a reorder level and the item lands on the low stock list, with how many to order
• Count the shelves and fix the numbers in one step: walk a room, type or scan what is there, see each difference, apply them all at once
• Scan a barcode to find anything: EAN, UPC, Code 128 and QR, or type the code
• Hand over a stock sheet: a clean PDF with your business name at the top, or a spreadsheet (CSV)
• Nothing leaves the phone: no account, no cloud, works offline

YOUR ITEMS
• Name, quantity and unit, a photo, a barcode or SKU, a place, a category, cost, price, a reorder level and notes
• Big plus and minus keys, made for one hand at arm's length
• Search by name, code or place, and sort by name, quantity, low first, place or recently changed

STOCK IN AND OUT
• Add what came in and take out what was sold, used, damaged or lost, with the day and a reason if you like
• Every change is kept in the item's history

COUNTS
• Count one place or everything
• The app shows what it expects next to what you count, and marks each difference
• Apply sets every counted item at once and keeps the count as a dated record you can share later

SCANNING
• Scan to find an item, to stock it in or out, or to add it with its code
• In a count, each scan adds one
• No camera? Type the number under the barcode and everything works the same

STOCK SHEETS
• The stock list, the low stock list or any count, as PDF or CSV
• Your business name at the top and nothing else of ours on the page

PRIVATE
• No account, no sign-in, no cloud, no sync
• Items, counts and photos stay on your iPhone
• The camera is used only to read barcodes and take item photos

Inventory keeps a list of what you have. It is not a point of sale, accounting or tax tool, and it is made for one person on one iPhone.

INVENTORY PRO
Free forever: up to 25 items, stock in and out, the low stock list, scanning, search, your first count and your first PDF. Pro adds unlimited items, every count after the first, PDF after the first and every CSV, the value of your stock at cost, and Face ID lock: yearly, weekly, or lifetime with one payment. New subscribers may get a free trial; the App Store shows it before you pay.

Terms of Use (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Privacy Policy: https://bkdigitalleads-cmyk.github.io/inventorytracker/privacy.html

## What's New (1.0.0)
First version. Your stock list with the low items at the top, stock in and out, barcode scanning, counts that fix every number in one step, and stock sheets as PDF or CSV.

## Category
Primary: Business. Secondary: Productivity.

## Age rating
4+. Every content question is None.

## App Privacy (nutrition label)
Purchases (Purchase History), used for App Functionality, not linked to the user's identity, not used for tracking. RevenueCat keeps the purchase history under an anonymous app user id to confirm Pro. Nothing else is collected: items, movements, counts, settings and photos stay on the device (SQLite and the app's documents folder). No account, no analytics, no network calls of the app's own. The privacy page says exactly this.

Permissions: camera (asked the first time Scan is tapped, or Take photo on an item; text: "Inventory uses the camera only to read barcodes and take item photos. Nothing leaves your iPhone."); Face ID (only when the person turns on Face ID lock, a Pro feature); notifications (only on the onboarding reminder screen, when a free trial is on offer, for the one reminder before it ends). No location, microphone, contacts, photo library access (Choose photo uses the system picker, which needs no permission) or background modes.

## Pricing and RevenueCat
- Subscription group "Inventory Pro".
- `inv_pro_yearly`: auto-renewing yearly. RevenueCat package `$rc_annual`. Listed first on both upgrade screens and preselected, except on the onboarding one right after a trial screen that offered the Weekly trial (then Weekly is preselected).
- `inv_pro_weekly`: auto-renewing weekly. RevenueCat package `$rc_weekly`.
- `inv_pro_lifetime`: non-consumable, one time. RevenueCat package `$rc_lifetime`.
- RevenueCat: entitlement `pro` (attach all three products), offering `default` with the three packages.
- Prices and any free trial are set in App Store Connect (the products exist, Dec 9, 2026). The app shows only what StoreKit returns through RevenueCat. As set (Dec 9, 2026): Yearly $39.99 with 7 days free, Weekly $6.99 with 3 days free, Lifetime $79.99. Brian picked store state A (7 days free on Yearly too; App Store Connect is being set that way). The renders use these prices; the trial screen and both upgrade screens are also kept in state B (no trial on Yearly) as `-B-yearly-no-trial` in docs/design/after. When only Weekly has a trial, the trial screen offers it and the upgrade screen after it opens on Weekly, so Continue starts that trial; the in-app upgrade screen always opens on Yearly.

## App Review contact and support
- Support URL: https://bkdigitalleads-cmyk.github.io/inventorytracker/support.html
- Marketing URL: https://bkdigitalleads-cmyk.github.io/inventorytracker/
- Privacy Policy URL: https://bkdigitalleads-cmyk.github.io/inventorytracker/privacy.html
- Contact email: bkdigitalleads@gmail.com. Settings in the app has "Email support", which opens Mail with the subject "Inventory support".

## App Review note (paste into ASC, Notes)
Inventory is a stock list for a small business on one iPhone: items with quantities, stock in and out with a history, a low stock list, counts that apply every difference in one step, barcode scanning, and stock sheets as PDF or CSV. There is no account, sign-in, server or sync, and the app makes no network calls of its own (RevenueCat confirms purchases). Everything is stored in SQLite and the app's documents folder on the device and leaves it only when the user shares or prints a PDF or CSV.

Free: up to 25 items, stock in and out, the low stock list, scanning, search, the first count and the first PDF. Pro: unlimited items, every count after the first, PDF after the first and all CSV, the value at cost, and Face ID lock. The upgrade screen opens on adding item 26, on a second PDF or any CSV, on starting a second count, on the value at cost, on Face ID lock, and from Settings (Inventory Pro). Restore purchases is on every upgrade screen and in Settings. Every upgrade screen has a close button (X, top right); on the one after onboarding it appears after 3 seconds, and closing it shows a short sheet ("Inventory is free to use.") with Add your first item and Try it with sample items.

How to test without typing: after onboarding, close the upgrade screen and tap Try it with sample items (also in Settings, Sample items). Ten made-up items appear, three of them at or under their reorder level. Then: Stock tab, tap Coffee beans, Stock in, Add 10; the history shows it. Low tab shows the three low items. Count tab, Start a count, Everything, type numbers, Review, Apply count; the count is kept under Counts kept. Stock tab, share icon, Share PDF (the first PDF is free; a second opens the upgrade screen). Scan: the orange key in the tab bar asks for the camera; if it is refused, the same screen lets you type a code (try 4006381333931, the sample gel pens), and everything else in the app works without the camera. Sample items leave in one step: Settings, Remove the sample items.

Why each permission: the camera reads barcodes and takes item photos, nothing else; Face ID only when the user turns on Face ID lock; notifications only for one reminder the day before a free trial ends, asked on the onboarding reminder screen.

This app is a separate product from our home inventory app. It is built for a business stockroom, with its own data model and features that app does not have: reorder levels and the low stock list, stock in and out with reasons and a history, counts with differences applied in one step, cost and value at cost, barcode lookup, and business stock sheets as PDF and CSV. It shares no code paths for data, no screens and no listing text with it.

## Screenshots (6.9 inch at 1320x2868 and 6.3 inch at 1206x2622, six each)
Ready to upload: store/screenshots (its README lists every file with its size and md5). PNG, RGB, no alpha. A caption at the top in large white type on the label orange, the app screen under it with rounded corners, no device frames, no emoji, the sample items only (made-up stock). The screens are the app on main, in light mode; numbers, money and dates have the plain zero, and only codes keep the slashed zero. Caption 1 carries the main keyword.
1. "Inventory Tracker": the stock list with the totals (10 items, 605 units, $270.80 at cost) and the 3 low items at the top (6.9-1-inventory-tracker.png, 6.3-1-inventory-tracker.png)
2. "Count the Shelves in Minutes": count mode with two differences marked (6.9-2-count.png, 6.3-2-count.png)
3. "Scan to Find Anything": the scanner with a box label in the frame and the Found sheet (6.9-3-scan.png, 6.3-3-scan.png)
4. "See What Is Running Low": the low stock list with how many to order (6.9-4-low.png, 6.3-4-low.png)
5. "Hand Over a Clean Stock Sheet": the share screen with the PDF stock list and the business name at the top (6.9-5-sheet.png, 6.3-5-sheet.png)
6. "Every Change, Kept": an item's details and its history, each line with what was on hand after it (6.9-6-history.png, 6.3-6-history.png)

Purchase review screenshot (1179x2556, store/screenshots/review-upgrade-screen.png): the in-app upgrade screen with the real prices, Yearly $39.99 a year with 7 days free, Weekly $6.99 a week with 3 days free, Lifetime $79.99 once. The same file goes on all three purchases (inv_pro_yearly, inv_pro_weekly, inv_pro_lifetime) under Review Information.
