# Inventory

A stock list for a small business on iPhone: items with quantities, reorder levels, cost, location and a photo; stock in and out with a reason; the low list; scan a barcode (EAN-13, UPC-A, Code 128, QR) or type the code to find, add or count an item; count mode with a review of the differences before they are applied; a stock sheet as PDF and CSV. No account, no server.

Expo SDK 57, React Native, TypeScript. See CLAUDE.md for how it is built and shipped, docs/scanning.md for the barcode scanning proof, NOTES.md for the change log and the TestFlight checklist, docs/design/NOTES.md for the design, and store/metadata.md for the App Store listing.

    npm install
    npx tsc --noEmit
    npm test
    npx expo export --platform ios
