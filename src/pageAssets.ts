/**
 * The PDF sheets' font bytes from the app bundle (expo-asset), loaded
 * once, and what is built on them: the measurer, the pages, and the
 * finished PDF.
 */
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import type { FontKey, Page, SheetInput } from './pdf/layout';
import { layoutSheet } from './pdf/layout';
import { FontBytes, makeMeasure } from './pdf/fonts';
import type { Measure } from './pdf/layout';
import { writePdf } from './pdf/pdf';

const MODULES: Record<FontKey, number> = {
  regular: require('../assets/fonts/AtkinsonNextTab-Regular.ttf'),
  bold: require('../assets/fonts/AtkinsonNextTab-Bold.ttf'),
  code: require('../assets/fonts/AtkinsonNextCode-Regular.ttf'),
};

export interface PageKit {
  bytes: FontBytes;
  measure: Measure;
}

let loading: Promise<PageKit> | null = null;

async function load(): Promise<PageKit> {
  const bytes = {} as FontBytes;
  for (const k of Object.keys(MODULES) as FontKey[]) {
    const asset = Asset.fromModule(MODULES[k]);
    await asset.downloadAsync();
    bytes[k] = await new File(asset.localUri ?? asset.uri).bytes();
  }
  return { bytes, measure: makeMeasure(bytes) };
}

/** Fonts for laying out and writing the PDF sheets, loaded on first use. */
export function pageKit(): Promise<PageKit> {
  if (!loading) {
    loading = load().catch((e) => {
      loading = null;
      throw e;
    });
  }
  return loading;
}

export function sheetPages(kit: PageKit, input: SheetInput): Page[] {
  return layoutSheet(kit.measure, input);
}

export function sheetPdf(kit: PageKit, pages: Page[], title: string, business: string): Promise<Uint8Array> {
  return writePdf(pages, kit.bytes, { title, subject: title, creator: business.trim() });
}
