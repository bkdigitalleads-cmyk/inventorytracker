/**
 * The database layout and its migrations (items, their movements, counts
 * with their lines as JSON, and key/value settings). Pure (no native imports), so
 * `npm test` runs the same migrations on Node's SQLite.
 *
 * Rules: MIGRATIONS only ever grows. A shipped migration is never edited
 * or reordered; a change is a new entry at the end. PRAGMA user_version
 * holds how many have run.
 */

export type Param = string | number | null;

/** The little the app needs from a database: expo-sqlite in the app, node:sqlite in the tests. */
export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: Param[]): Promise<void>;
  all<T>(sql: string, params?: Param[]): Promise<T[]>;
  get<T>(sql: string, params?: Param[]): Promise<T | null>;
  /** Runs fn inside one transaction: all of it lands, or none of it. */
  tx(fn: () => Promise<void>): Promise<void>;
}

export const MIGRATIONS: string[] = [
  // 1: 1.0.0
  `
  CREATE TABLE kv (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  CREATE TABLE items (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    qty REAL NOT NULL DEFAULT 0,
    unit TEXT NOT NULL DEFAULT 'each',
    photo TEXT,
    code TEXT,
    code_key TEXT,
    location TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    cost INTEGER,
    price INTEGER,
    reorder_at REAL,
    notes TEXT NOT NULL DEFAULT '',
    sample INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX items_code_key ON items (code_key);
  CREATE TABLE movements (
    id TEXT PRIMARY KEY NOT NULL,
    item_id TEXT NOT NULL,
    t INTEGER NOT NULL,
    delta REAL NOT NULL,
    kind TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    after REAL NOT NULL,
    count_id TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX movements_item ON movements (item_id, t);
  CREATE TABLE counts (
    id TEXT PRIMARY KEY NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    started_at INTEGER NOT NULL,
    applied_at INTEGER,
    lines TEXT NOT NULL DEFAULT '[]'
  );
  `,
  // 2: 1.0.0 build 2. History is now in the order of each move's date
  // (src/stock.ts historyByTime). Build 1 let a stock in or out be dated
  // before the day its item was added; such a move now moves to just after
  // the item was added, so "Started with" stays the first line and every
  // balance reads right. Nothing else changes.
  `
  UPDATE movements
  SET t = (SELECT i.created_at FROM items i WHERE i.id = movements.item_id) + 1
  WHERE kind IN ('in', 'out')
    AND t < (SELECT i.created_at FROM items i WHERE i.id = movements.item_id);
  `,
];

/** Runs every migration this database has not had yet, each in its own transaction. Returns the version it ends at. */
export async function migrate(db: Db): Promise<number> {
  const row = await db.get<{ user_version: number }>('PRAGMA user_version');
  let v = Number(row?.user_version ?? 0);
  if (v > MIGRATIONS.length) throw new Error(`This database is from a newer version of the app (${v}).`);
  while (v < MIGRATIONS.length) {
    const sql = MIGRATIONS[v];
    const next = v + 1;
    await db.tx(async () => {
      await db.exec(sql);
      await db.exec(`PRAGMA user_version = ${next}`);
    });
    v = next;
  }
  return v;
}
