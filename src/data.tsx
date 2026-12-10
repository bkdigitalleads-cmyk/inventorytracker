/**
 * The app's data, loaded once and kept in step with the database: the
 * items, the open count, the kept counts and the settings. Every write
 * goes through src/db/repo.ts and then reloads what it touched.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getDb } from './db/native';
import * as repo from './db/repo';
import { phoneLocale, type PhoneLocale } from './locale';
import { dayKey } from './rules';
import { newId, type Item, type Movement } from './stock';
import { startLines, type Count } from './count';
import { sampleItems } from './sample';
import { deletePhoto } from './photos';
import type { SortId } from './search';
import { paperForRegion, type Paper } from './pdf/layout';

export interface Prefs {
  /** Printed at the top of every sheet. */
  business: string;
  lockOn: boolean;
  sort: SortId;
}

const PREFS_KEY = 'prefs';
const INSTALL_KEY = 'installDay';
const PDFS_KEY = 'pdfsMade';
const DEFAULT_PREFS: Prefs = { business: '', lockOn: false, sort: 'name' };

function readPrefs(raw: string | null): Prefs {
  try {
    const v = JSON.parse(raw ?? '{}');
    return {
      business: typeof v.business === 'string' ? v.business.slice(0, 80) : '',
      lockOn: v.lockOn === true,
      sort: ['name', 'qty', 'low', 'location', 'recent'].includes(v.sort) ? v.sort : 'name',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

interface Data {
  loaded: boolean;
  failed: string | null;
  items: Item[];
  /** The count in progress, if any. */
  open: Count | null;
  /** Applied counts, newest first. */
  counts: Count[];
  appliedCounts: number;
  pdfsMade: number;
  hasSamples: boolean;
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  locale: PhoneLocale;
  currency: string;
  paper: Paper;
  installDay: string | null;
  refresh: () => Promise<void>;
  saveItem: (i: Item) => Promise<Item>;
  deleteItem: (id: string) => Promise<void>;
  move: (opts: { itemId: string; dir: 'in' | 'out'; amount: number | null; t: number; reason: string }) => Promise<repo.StockMove>;
  history: (id: string) => Promise<Movement[]>;
  findByCode: (code: string) => Promise<Item[]>;
  startCount: (location: string) => Promise<Count>;
  setCounted: (itemId: string, counted: number | null) => void;
  applyCount: () => Promise<{ changed: number; checked: number } | null>;
  discardCount: () => Promise<void>;
  notePdf: () => Promise<void>;
  addSample: () => Promise<void>;
  removeSamples: () => Promise<number>;
  clearAll: () => Promise<void>;
  /** Test builds: adds plain made-up items until there are `n`. */
  fillTo: (n: number) => Promise<number>;
  /** Test builds: the free PDF can be made again. */
  resetPdfs: () => Promise<void>;
}

const Ctx = createContext<Data | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState<Count | null>(null);
  const [counts, setCounts] = useState<Count[]>([]);
  const [pdfsMade, setPdfs] = useState(0);
  const [hasSamples, setHasSamples] = useState(false);
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  const [installDay, setInstallDay] = useState<string | null>(null);
  const locale = useMemo(phoneLocale, []);
  const openRef = useRef<Count | null>(null);
  openRef.current = open;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    const db = await getDb();
    const [list, all, made, samples] = await Promise.all([repo.listItems(db), repo.listCounts(db), repo.kvGet(db, PDFS_KEY), repo.hasSamples(db)]);
    setItems(list);
    setOpen(all.find((c) => c.appliedAt == null) ?? null);
    setCounts(all.filter((c) => c.appliedAt != null));
    setPdfs(Number(made ?? '0') || 0);
    setHasSamples(samples);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const db = await getDb();
        setPrefsState(readPrefs(await repo.kvGet(db, PREFS_KEY)));
        let day = await repo.kvGet(db, INSTALL_KEY);
        if (!day) {
          day = dayKey(Date.now());
          await repo.kvSet(db, INSTALL_KEY, day);
        }
        setInstallDay(day);
        await refresh();
      } catch (e: any) {
        setFailed(e?.message ?? 'unknown');
      }
      setLoaded(true);
    })();
  }, [refresh]);

  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefsState((old) => {
      const next = { ...old, ...p };
      getDb()
        .then((db) => repo.kvSet(db, PREFS_KEY, JSON.stringify(next)))
        .catch(() => {});
      return next;
    });
  }, []);

  const saveItem = useCallback(
    async (i: Item) => {
      const db = await getDb();
      const before = await repo.getItem(db, i.id);
      const saved = await repo.saveItem(db, i, Date.now());
      if (before?.photo && before.photo !== saved.photo) deletePhoto(before.photo);
      await refresh();
      return saved;
    },
    [refresh]
  );

  const deleteItem = useCallback(
    async (id: string) => {
      const db = await getDb();
      const it = await repo.getItem(db, id);
      await repo.deleteItem(db, id);
      deletePhoto(it?.photo ?? null);
      await refresh();
    },
    [refresh]
  );

  const move = useCallback(
    async (opts: { itemId: string; dir: 'in' | 'out'; amount: number | null; t: number; reason: string }) => {
      const res = await repo.moveStock(await getDb(), { ...opts, now: Date.now() });
      if (res.ok) await refresh();
      return res;
    },
    [refresh]
  );

  const history = useCallback(async (id: string) => repo.history(await getDb(), id), []);
  const findByCode = useCallback(async (code: string) => repo.findByCode(await getDb(), code), []);

  const startCount = useCallback(
    async (location: string) => {
      const db = await getDb();
      const existing = await repo.openCount(db);
      if (existing) return existing;
      const c: Count = { id: newId(), location: location.trim(), startedAt: Date.now(), appliedAt: null, lines: startLines(await repo.listItems(db), location) };
      await repo.saveCount(db, c);
      setOpen(c);
      return c;
    },
    []
  );

  /** Typing a number writes it at once on screen and to the database a moment later. */
  const setCounted = useCallback((itemId: string, counted: number | null) => {
    const c = openRef.current;
    if (!c) return;
    const next: Count = { ...c, lines: c.lines.map((l) => (l.itemId === itemId ? { ...l, counted } : l)) };
    openRef.current = next;
    setOpen(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      getDb()
        .then((db) => repo.saveCount(db, next))
        .catch(() => {});
    }, 250);
  }, []);

  const applyCount = useCallback(async () => {
    const c = openRef.current;
    if (!c) return null;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const db = await getDb();
    await repo.saveCount(db, c);
    const res = await repo.applyCount(db, c.id, Date.now());
    await refresh();
    return res;
  }, [refresh]);

  const discardCount = useCallback(async () => {
    const c = openRef.current;
    if (!c) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    await repo.discardCount(await getDb(), c.id);
    await refresh();
  }, [refresh]);

  const notePdf = useCallback(async () => {
    setPdfs(await repo.kvBump(await getDb(), PDFS_KEY));
  }, []);

  const addSample = useCallback(async () => {
    const { items: list, moves } = sampleItems(Date.now(), newId);
    await repo.addItemsWithMoves(await getDb(), list, moves);
    await refresh();
  }, [refresh]);

  const removeSamples = useCallback(async () => {
    const n = await repo.removeSamples(await getDb());
    await refresh();
    return n;
  }, [refresh]);

  const clearAll = useCallback(async () => {
    const db = await getDb();
    for (const i of await repo.listItems(db)) deletePhoto(i.photo);
    await repo.clearStock(db);
    await repo.kvDelete(db, PDFS_KEY);
    await refresh();
  }, [refresh]);

  const fillTo = useCallback(
    async (n: number) => {
      const db = await getDb();
      const have = await repo.countItems(db);
      const now = Date.now();
      const list: Item[] = [];
      const moves: Movement[] = [];
      for (let k = have; k < n; k++) {
        const id = newId();
        const qty = 5 + ((k * 7) % 40);
        list.push({ id, name: `Test item ${k + 1}`, qty, unit: 'each', photo: null, code: null, location: 'Shelf', category: 'Test', cost: null, price: null, reorderAt: null, notes: '', sample: true, createdAt: now - k, updatedAt: now - k });
        moves.push({ id: newId(), itemId: id, t: now - k, delta: qty, kind: 'start', reason: '', after: qty, countId: null, createdAt: now - k });
      }
      if (list.length) await repo.addItemsWithMoves(db, list, moves);
      await refresh();
      return list.length;
    },
    [refresh]
  );

  const resetPdfs = useCallback(async () => {
    await repo.kvDelete(await getDb(), PDFS_KEY);
    setPdfs(0);
  }, []);

  const value = useMemo<Data>(
    () => ({
      loaded,
      failed,
      items,
      open,
      counts,
      appliedCounts: counts.length,
      pdfsMade,
      hasSamples,
      prefs,
      setPrefs,
      locale,
      currency: locale.currency ?? 'USD',
      paper: paperForRegion(locale.region),
      installDay,
      refresh,
      saveItem,
      deleteItem,
      move,
      history,
      findByCode,
      startCount,
      setCounted,
      applyCount,
      discardCount,
      notePdf,
      addSample,
      removeSamples,
      clearAll,
      fillTo,
      resetPdfs,
    }),
    [loaded, failed, items, open, counts, pdfsMade, hasSamples, prefs, setPrefs, locale, installDay, refresh, saveItem, deleteItem, move, history, findByCode, startCount, setCounted, applyCount, discardCount, notePdf, addSample, removeSamples, clearAll, fillTo, resetPdfs]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData(): Data {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
