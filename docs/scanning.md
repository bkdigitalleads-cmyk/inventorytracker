# Barcode scanning: what is proven, what needs a phone

Checked Dec 9, 2026, on Expo SDK 57.0.12, React Native 0.86.3, expo-camera 57.0.6. Codes: EAN-13, UPC-A, Code 128 and QR.

## Short answer

- The camera module on this Expo version reads all four on iOS: expo-camera 57.0.6 maps each of them to an iOS `AVMetadataObject.ObjectType` that `AVCaptureMetadataOutput` reads on every iPhone this Expo version supports. Nothing extra is installed or written in Swift.
- Everything after the camera hands over a code is checked here by `npm test`: the hand-over exactly as iOS does it, the check digit, matching a scanned code to an item, and every case of the screen's flow.
- What only a phone can show: that the camera actually sees and reads a printed code, how fast, in what light, focus and zoom, the permission prompt, and the light (torch). That is on the TestFlight checklist in NOTES.md.
- Build 2 (section 2b): the camera opens at about 2x with a 1x and 2x switch, a tap focuses again, codes are read anywhere in the picture, and a hint shows after 4 seconds with no read.
- When camera access is refused, the Scan screen turns into a typed-code screen (same results), and nothing else in the app needs the camera.

## 1. The module reads all four (from its source)

`src/screens/Scanner.tsx` renders `CameraView` with `barcodeScannerSettings={{ barcodeTypes: ['ean13', 'upc_a', 'code128', 'qr'] }}` (`SCAN_TYPES` in `src/barcode.ts`) and `onBarcodeScanned`.

In `node_modules/expo-camera` (57.0.6):

- `ios/Current/BarcodeRecord.swift`, `toMetadataObjectType()`: `qr` maps to `.qr`, `ean13` to `.ean13`, `code128` to `.code128`, and `upc_a` to `.ean13`. iOS has no separate UPC-A type: AVFoundation reads a UPC-A as an EAN-13 with a leading 0.
- `ios/Current/BarcodeScanner.swift`, `maybeStartBarcodeScanning()`: the requested types are filtered against `metadataOutput.availableMetadataObjectTypes` and set as `metadataObjectTypes`. `.ean13`, `.code128` and `.qr` have been in that list on every iPhone camera since iOS 7.
- `ios/Current/BarcodeScannerUtils.swift`, `avMetadataCodeObjectToDictionary`: the result's `type` is the expo name and `data` is `stringValue`; for an `.ean13` whose value starts with 0, the 0 is dropped ("iOS converts upc_a to ean13 and appends a leading 0"). So a UPC-A arrives as `{ type: 'ean13', data: '036000291452' }` (12 digits), and so does an EAN-13 that starts with 0.

The app is written for that hand-over: `readScan` in `src/barcode.ts` treats a 12-digit `ean13` as the UPC-A it is, checks the GS1 check digit of retail codes (a misread is ignored and the camera keeps looking), and `codeKey` stores and matches every retail code as 13 digits, so the same pack scanned, typed as UPC-A, or typed as EAN-13 finds the same item.

## 2. A real sheet of the four codes

`store/scan-test/` holds one PNG per code, made by `make.mjs` with bwip-js 4.11.4 and read back with an independent decoder (zxing-wasm 3.1.8):

| Code | Encoded | Decoded back |
|---|---|---|
| EAN-13 | 4006381333931 | EAN13:4006381333931 |
| UPC-A | 036000291452 | EAN13:0036000291452 |
| Code 128 | SKU-00417 | Code128:SKU-00417 |
| QR | BIN-A3-0042 | QRCode:BIN-A3-0042 |

To run it again: copy `make.mjs` into an empty scratch folder with a `package.json` of `{ "type": "module" }`, `npm install bwip-js@4.11.4 zxing-wasm@3.1.8` there (neither is an app dependency), and run `node make.mjs`; it writes the four PNGs and prints what it reads back.

The decoder also reports the UPC-A as an EAN-13 with a leading 0, as iOS does. Re-run on Dec 9: the four files it writes are byte for byte the committed ones. Four of the bundled sample items carry these codes, so on TestFlight, with the sample items added, pointing the phone at this sheet on a screen or on paper finds Gel pens, Spearmint gum, Paper cups and Receipt rolls.

## 2b. Build 2: focus, zoom and where a code is read (Dec 13, 2026)

Brian on build 1: "it would take a while and i couldn't focus the camera like i can on most pictures by tapping on the subject". His screenshot shows the code held close and blurred. The docs site (docs.expo.dev) cannot be reached from the build machine, so this was read from the installed expo-camera 57.0.6 itself: its type docs (`build/Camera.types.d.ts`) and its iOS source (`ios/`).

- **Why it blurred.** With no lens picked, expo-camera uses the iPhone's main (wide) camera at 1x. That camera cannot focus closer than its minimum focus distance (on recent Pro iPhones about 20 cm, 8 inches), so a code held closer stays soft however long it waits. Apple's own advice for code scanning is to zoom in so the code fills the picture from farther back. The scanner now opens at about 2x.
- **Zoom.** `zoom` is 0 to 1, and iOS gets `maxZoom ^ zoom` (`CameraSessionManager.swift` `updateZoom`), where maxZoom is the camera format's own maximum. JavaScript cannot read it, and it differs between iPhones (16 to about 190), so exact 2x cannot be set. `src/scanCamera.ts` uses 0.15: 1.5x at a maximum of 16, 2.1x at 123.75, 2.2x at 190. A 1x and 2x switch sits on the picture. The 2x is zoom into the main camera's picture, not a switch to another lens (expo-camera picks the main camera), which is what scanning wants: the main camera focuses closest.
- **Focus.** `autofocus` is 'off' by default, which expo-camera maps to iOS continuous autofocus (`CameraEnums.swift`): iOS keeps focusing on its own. That was already so in build 1 and stays. 'on' maps to iOS "focus once, then lock".
- **Tap to focus.** expo-camera 57 has no way to set a focus point (no `focusPointOfInterest` anywhere in its source). Adding one would mean changing its Swift code, which cannot be compiled or tried here. So a tap on the picture asks iOS to focus again (autofocus 'on' for one second, then back to continuous), and a ring shows where the tap was. iOS focuses on the middle of the picture, not on the tapped point. In practice the code is in the middle; if a code at the edge stays soft, moving it to the middle helps.
- **Where a code is read.** expo-camera sets no `rectOfInterest` on its `AVCaptureMetadataOutput`, so iOS reads a code anywhere in the picture, in build 1 too. The small frame in the middle suggested otherwise; the corners now mark the whole picture, and the line under it says "Point the camera at a barcode or QR code. Tap the picture to focus."
- **No read for 4 seconds.** One line on the picture: "Hold it a little farther away, or tap to focus." It goes away on the next read, a tap or a zoom change, and comes back after 4 more seconds.
- **The iOS system scanner, weighed and not used.** expo-camera also offers `CameraView.launchScanner()`, which shows Apple's VisionKit scanner (`DataScannerViewController`, iOS 16 and later, on iPhones with an A12 chip or later). It focuses and zooms well and has pinch to zoom. It was not used because: it covers the whole screen with Apple's own screen, so the typed-code field, Light, count mode's "each scan adds one" and the app's own pause after a read are gone while it is up; expo-camera sends every update of a code it sees (`didUpdate`), not one read, so a held code would arrive many times; it has no close button of its own (the sheet is swiped down); and it is presented as an iOS modal, the same kind of presentation that left the upgrade screen stuck in build 1. It stays a fallback to try if build 2's camera still struggles on Brian's iPhone.
- **What only a phone can show (build 2):** whether about 2x is right on Brian's iPhone (how far back he holds it, whether 1x reads better for large codes), whether a tap visibly refocuses, how quickly the hint appears and whether a code then reads, and the scan speed. None of this can be proven without the phone. The TestFlight checklist in NOTES.md lists it.

## 3. Checked here by `npm test`

- `tests/logic.test.mjs`, the scan tests: each code as iOS hands it over (`iosScan` builds the exact `{ type, data }` from section 1) is read by `readScan` and matched to the item that carries the printed code; a UPC-A typed with 12 digits, the same code as EAN-13 with 13, and the 12 digits from the camera all match one another; a wrong check digit, a short code and letters in a retail type are refused; `SCAN_TYPES` is exactly the four.
- `tests/data.test.mjs`: `findByCode` on a real SQLite database (node:sqlite) finds an item by any form of its code, and two items with one code are both returned.
- The design renders run the real app (react-native-web) with a stand-in camera that hands over `{ type: 'ean13', data: '4006381333931' }`, as iOS would: the Found sheet in `docs/design/after/06-scan-found-*.png` is the app's own result.

## 4. Needs a phone (TestFlight)

- The camera picture, focus and reading a printed code: the four on the sheet, and two real packs. Build 2: about 2x at the start, the 1x and 2x switch, a tap refocusing, the 4-second hint (section 2b).
- Speed and distance; reading under shop lighting; the Light button (torch).
- The first-tap permission prompt with the app's text ("Inventory uses the camera only to read barcodes and take item photos. Nothing leaves your iPhone."), and the Settings path after a no.
- A code read once per hold (the screen pauses after a read until the result is closed; in a count it listens again after 1.2 seconds).

The iOS Simulator has no camera, so the simulator shows the typed-code screen; that is expected.

## 5. When camera access is refused

- iOS asks once, the first time Scan is tapped (never at launch or in onboarding).
- After a no, the Scan screen says "The camera is off for Inventory." with a field for the number under the barcode or the SKU and a Find button (Use this code when editing an item, Count it in a count). The result is the same as a scan: found, which one, or add an item with this code. A button opens the iPhone's Settings to turn the camera on.
- If the camera fails to start (`onMountError`), the same typed-code screen shows.
- Nothing else needs the camera: the list, stock in and out, the low list, counts (type or tap plus and minus), search, sheets and Settings all work. Item photos can be chosen from the library (the system picker, no permission), or left out.
