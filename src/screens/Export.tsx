import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTheme, space, type } from '../theme';
import { useData } from '../data';
import { useApp } from '../state';
import { canExportCsv, canExportPdf, canSeeValue } from '../gates';
import { countTitle, diffs } from '../count';
import { lowItems } from '../stock';
import { sortItems } from '../search';
import { countCsv, lowCsv, stockCsv } from '../csv';
import { sheetFileParts, type Page, type SheetInput, type SheetKind } from '../pdf/layout';
import { pageKit, sheetPages, sheetPdf } from '../pageAssets';
import { printPdf, safeFileName, shareFileAt, writeCsvFile, writePdfFile } from '../exporting';
import { maybeRequestReview } from '../reviews';
import PageView from '../ui/PageView';
import { Bar, Choice, Entry, Go, Hint, Plain, type Work } from '../ui/Shelf';
import { savedHaptic } from '../ui/motion';

export type ExportWhat = { kind: 'stock' } | { kind: 'low' } | { kind: 'count'; id: string };

/**
 * One place to get a sheet out: the stock list, the low stock list or a
 * kept count, as a PDF (shared or printed) or a CSV. The business name
 * goes at the top of the PDF; nothing of ours is on it.
 */
export default function Export({ what, onBack }: { what: ExportWhat; onBack: () => void }) {
  const theme = useTheme();
  const data = useData();
  const { isPro, askPro, say } = useApp();
  const { width } = useWindowDimensions();
  const loc = data.locale.tag;
  const [kind, setKind] = useState<SheetKind>(what.kind);
  const [business, setBusiness] = useState(data.prefs.business);
  const [pages, setPages] = useState<Page[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pdfWork, setPdfWork] = useState<Work>('idle');
  const [printWork, setPrintWork] = useState<Work>('idle');
  const [csvWork, setCsvWork] = useState<Work>('idle');
  // A PDF made on this screen can be shared and printed without counting twice.
  const madeHere = useRef(false);
  const count = what.kind === 'count' ? data.counts.find((c) => c.id === what.id) ?? null : null;

  const input = useMemo<SheetInput>(() => {
    const now = Date.now();
    const base = { business, showValue: canSeeValue(isPro), currency: data.currency, locale: loc, paper: data.paper, now };
    if (kind === 'count' && count) return { ...base, kind, count: { title: countTitle(count.location), at: count.appliedAt ?? count.startedAt, diffs: diffs(count.lines, new Map(), true) } };
    if (kind === 'low') return { ...base, kind, items: lowItems(data.items) };
    return { ...base, kind: 'stock', items: sortItems(data.items, 'name') };
  }, [kind, business, isPro, data.items, data.currency, data.paper, loc, count]);

  useEffect(() => {
    let live = true;
    pageKit()
      .then((kit) => live && setPages(sheetPages(kit, input)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [input]);

  const title = kind === 'count' && count ? countTitle(count.location) : kind === 'low' ? 'Low stock' : 'Stock list';
  const keepName = () => {
    if (business.trim() !== data.prefs.business) data.setPrefs({ business: business.trim() });
  };
  const pdfWhy = pages ? null : failed ? 'The sheet could not be made. Close this screen and try again.' : 'Making the sheet.';
  const pdfAllowed = madeHere.current || canExportPdf(isPro, data.pdfsMade);

  const makePdf = async (): Promise<string> => {
    const kit = await pageKit();
    const bytes = await sheetPdf(kit, pages ?? sheetPages(kit, input), title, business);
    const uri = writePdfFile(safeFileName(sheetFileParts(title, input.now), 'pdf'), bytes);
    if (!madeHere.current) {
      madeHere.current = true;
      await data.notePdf();
    }
    return uri;
  };

  const withPdf = async (set: (w: Work) => void, use: (uri: string) => Promise<void>, done: string | null) => {
    keepName();
    if (!pdfAllowed && !(await askPro('pdf'))) return;
    set('busy');
    try {
      const uri = await makePdf();
      await use(uri);
      savedHaptic();
      set('done');
      if (done) say(done);
      setTimeout(() => set('idle'), 1600);
      maybeRequestReview('firstExport');
    } catch {
      set('idle');
      say('The PDF could not be made. Try again.');
    }
  };

  const shareCsv = async () => {
    keepName();
    if (!canExportCsv(isPro) && !(await askPro('csv'))) return;
    setCsvWork('busy');
    try {
      const csv = kind === 'count' && count ? countCsv(diffs(count.lines, new Map(), true)) : kind === 'low' ? lowCsv(data.items) : stockCsv(sortItems(data.items, 'name'));
      const uri = writeCsvFile(safeFileName(sheetFileParts(title, Date.now()), 'csv'), csv);
      await shareFileAt(uri, 'csv', title);
      savedHaptic();
      setCsvWork('done');
      say('Saved as CSV.');
      setTimeout(() => setCsvWork('idle'), 1600);
      maybeRequestReview('firstExport');
    } catch {
      setCsvWork('idle');
      say('The CSV could not be made. Try again.');
    }
  };

  const pageWidth = Math.min(width - space.l * 2, 520);
  const free = !isPro && !madeHere.current;
  const pdfNote = free ? (data.pdfsMade === 0 ? 'Your first PDF is free. After that, PDF and CSV come with Pro.' : 'PDF and CSV come with Pro.') : null;

  return (
    <View style={{ flex: 1 }}>
      <Bar theme={theme} onBack={onBack} title="Share" />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {what.kind !== 'count' ? (
          <Choice
            theme={theme}
            label="Sheet"
            value={kind}
            onChange={(k) => {
              setPages(null);
              setKind(k);
            }}
            options={[
              { id: 'stock', label: 'Stock list' },
              { id: 'low', label: 'Low stock' },
            ]}
          />
        ) : null}
        <Entry theme={theme} label="Business name, at the top of the sheet" value={business} onChangeText={setBusiness} onEndEditing={keepName} placeholder="Your business" maxLength={80} autoCapitalize="words" returnKeyType="done" />
        <View style={{ alignItems: 'center', gap: space.s }}>
          {pages ? (
            <>
              <PageView page={pages[0]} width={pageWidth} label={`${title}, first page`} />
              {pages.length > 1 ? <Hint theme={theme}>{`${pages.length} pages`}</Hint> : null}
            </>
          ) : (
            <View style={{ width: pageWidth, height: pageWidth * 1.3, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.edge }} />
          )}
        </View>
        {!canSeeValue(isPro) ? <Hint theme={theme}>Value at cost is left off. It comes with Pro.</Hint> : null}
      </ScrollView>
      <View style={[styles.foot, { borderTopColor: theme.edge, backgroundColor: theme.bg }]}>
        {pdfNote ? <Text style={[type.small, { color: theme.inkSoft, textAlign: 'center' }]}>{pdfNote}</Text> : null}
        <Go theme={theme} label="Share PDF" icon="share" work={pdfWork} why={pdfWhy} onPress={() => withPdf(setPdfWork, (uri) => shareFileAt(uri, 'pdf', title), 'Saved as PDF.')} />
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Plain theme={theme} style={{ flex: 1 }} label="Print" icon="sheet" work={printWork} why={pdfWhy} onPress={() => withPdf(setPrintWork, printPdf, null)} />
          <Plain theme={theme} style={{ flex: 1 }} label="Share CSV" icon="share" work={csvWork} onPress={shareCsv} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.l, paddingTop: space.s, gap: space.l, paddingBottom: space.xl },
  foot: { borderTopWidth: 1, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.m, gap: space.s },
});
