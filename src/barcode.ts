/**
 * Barcodes and SKUs: what the scanner hands over, what a person types, and
 * how the two are matched. Pure, checked by `npm test`.
 *
 * What expo-camera 57.0.6 does on iOS (read from its Swift source, see
 * docs/scanning.md): it scans with AVFoundation's AVCaptureMetadataOutput.
 * AVFoundation has no UPC-A type of its own: a UPC-A is read as an EAN-13
 * with a leading 0, and expo-camera then drops that 0. So a UPC-A arrives
 * as type "ean13" with 12 digits, and an EAN-13 that starts with 0 arrives
 * with 12 digits too. Code 128 arrives as "code128", QR as "qr".
 *
 * A person may type the 12 digits under a UPC-A, or all 13 of an EAN-13
 * that starts with 0. Both must find the same item, so numeric retail codes
 * are compared in one form, GTIN-13 (left-padded with zeros), and every
 * other code (Code 128, QR, a typed SKU) is compared as typed, ignoring
 * case and spaces at the ends.
 */

/** The symbologies the scanner listens for (expo-camera's names). */
export const SCAN_TYPES = ['ean13', 'upc_a', 'code128', 'qr'] as const;
export type ScanType = (typeof SCAN_TYPES)[number];

/** The longest code kept. A QR can carry a lot; a shelf code is short. */
export const MAX_CODE = 120;

/** A code as stored: trimmed, inner runs of spaces made one, at most MAX_CODE characters. Empty is null. */
export function cleanCode(raw: string | null | undefined): string | null {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CODE);
  return s ? s : null;
}

/** True for 8, 12, 13 or 14 digits whose last digit is the GS1 check digit. */
export function isValidGtin(digits: string): boolean {
  if (!/^\d+$/.test(digits) || ![8, 12, 13, 14].includes(digits.length)) return false;
  const body = digits.slice(0, -1);
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    // Weights 3 and 1, starting with 3 at the digit next to the check digit.
    const d = Number(body[body.length - 1 - i]);
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10 === Number(digits[digits.length - 1]);
}

/**
 * The form two codes are compared in. Twelve or thirteen digits (UPC-A,
 * EAN-13, with or without the leading 0 iOS drops) become GTIN-13. A
 * 14-digit GTIN with a leading 0 is the same GTIN-13. Anything else is the
 * cleaned code in capitals, so "sku-12" and "SKU-12 " match.
 */
export function codeKey(raw: string | null | undefined): string | null {
  const c = cleanCode(raw);
  if (!c) return null;
  const compact = c.replace(/[\s-]/g, '');
  if (/^\d{12,13}$/.test(compact)) return compact.padStart(13, '0');
  if (/^0\d{13}$/.test(compact)) return compact.slice(1);
  return c.toUpperCase();
}

/** True when two codes are the same item's code. */
export function sameCode(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = codeKey(a);
  return ka != null && ka === codeKey(b);
}

export interface ScanResult {
  type: string;
  data: string;
}

/**
 * What a scan means for the app. Numeric retail codes are checked: a
 * misread EAN or UPC (bad check digit) is ignored, so the scanner waits
 * for a clean read instead of finding the wrong item. Code 128 and QR carry
 * their own checks inside the symbol.
 */
export function readScan(r: ScanResult): { code: string; kind: 'retail' | 'other' } | null {
  const code = cleanCode(r.data);
  if (!code) return null;
  if (r.type === 'ean13' || r.type === 'upc_a' || r.type === 'ean8' || r.type === 'org.gs1.EAN-13' || r.type === 'org.gs1.UPC-A') {
    if (!/^\d+$/.test(code)) return null;
    // iOS drops the leading 0, so 12 digits here is a UPC-A or a 0-led EAN-13: check it as 13.
    const full = code.length === 12 ? `0${code}` : code;
    if (!isValidGtin(full)) return null;
    return { code, kind: 'retail' };
  }
  return { code, kind: 'other' };
}

/** "UPC-A or EAN-13" style label for a stored code, for the item screen. */
export function codeLabel(code: string): string {
  const compact = code.replace(/[\s-]/g, '');
  if (/^\d{12}$/.test(compact) && isValidGtin(compact)) return 'UPC';
  if (/^\d{13}$/.test(compact) && isValidGtin(compact)) return 'EAN';
  if (/^\d{8}$/.test(compact) && isValidGtin(compact)) return 'EAN-8';
  return 'Code';
}
