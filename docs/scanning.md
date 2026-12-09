# Barcode scanning: what is proven, what needs a phone

Checked Dec 9, 2026, on Expo SDK 57.0.12, React Native 0.86.3, expo-camera 57.0.6. Codes: EAN-13, UPC-A, Code 128 and QR.

## Short answer

- The camera module on this Expo version reads all four on iOS: expo-camera 57.0.6 maps each of them to an iOS `AVMetadataObject.ObjectType` that `AVCaptureMetadataOutput` reads on every iPhone this Expo version supports. Nothing extra is installed or written in Swift.
- Everything after the camera hands over a code is checked here by `npm test`: the hand-over exactly as iOS does it, the check digit, matching a scanned code to an item, and every case of the screen's flow.
- What only a phone can show: that the camera actually sees and reads a printed code, how fast, in what light, the permission prompt, and the light (torch). That is on the TestFlight checklist in NOTES.md.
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

## 3. Checked here by `npm test`

- `tests/logic.test.mjs`, the scan tests: each code as iOS hands it over (`iosScan` builds the exact `{ type, data }` from section 1) is read by `readScan` and matched to the item that carries the printed code; a UPC-A typed with 12 digits, the same code as EAN-13 with 13, and the 12 digits from the camera all match one another; a wrong check digit, a short code and letters in a retail type are refused; `SCAN_TYPES` is exactly the four.
- `tests/data.test.mjs`: `findByCode` on a real SQLite database (node:sqlite) finds an item by any form of its code, and two items with one code are both returned.
- The design renders run the real app (react-native-web) with a stand-in camera that hands over `{ type: 'ean13', data: '4006381333931' }`, as iOS would: the Found sheet in `docs/design/after/06-scan-found-*.png` is the app's own result.

## 4. Needs a phone (TestFlight)

- The camera picture, focus and reading a printed code: the four on the sheet, and two real packs.
- Speed and distance; reading under shop lighting; the Light button (torch).
- The first-tap permission prompt with the app's text ("Inventory uses the camera only to read barcodes and take item photos. Nothing leaves your iPhone."), and the Settings path after a no.
- A code read once per hold (the screen pauses after a read until the result is closed; in a count it listens again after 1.2 seconds).

The iOS Simulator has no camera, so the simulator shows the typed-code screen; that is expected.

## 5. When camera access is refused

- iOS asks once, the first time Scan is tapped (never at launch or in onboarding).
- After a no, the Scan screen says "The camera is off for Inventory." with a field for the number under the barcode or the SKU and a Find button (Use this code when editing an item, Count it in a count). The result is the same as a scan: found, which one, or add an item with this code. A button opens the iPhone's Settings to turn the camera on.
- If the camera fails to start (`onMountError`), the same typed-code screen shows.
- Nothing else needs the camera: the list, stock in and out, the low list, counts (type or tap plus and minus), search, sheets and Settings all work. Item photos can be chosen from the library (the system picker, no permission), or left out.
