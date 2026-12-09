/**
 * Storage on the phone. Items, movements, counts and settings live in
 * SQLite (src/db, one file, inventory.db); this module has the small
 * key/value helpers over it, the item photos in the app's own documents
 * folder, and the share copies of exported files (PDF and CSV) in the
 * cache folder, which are cleared at the next launch.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { getDb } from './db/native';
import * as repo from './db/repo';

function cacheDir(name: string): Directory {
  const d = new Directory(Paths.cache, name);
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

// ---------- key/value (the kv table in SQLite) ----------

export async function kvGet(key: string): Promise<string | null> {
  return repo.kvGet(await getDb(), key);
}

export async function kvSet(key: string, value: string): Promise<void> {
  await repo.kvSet(await getDb(), key, value);
}

// ---------- share copies ----------

/** A file for the share sheet or Print in the cache, under a readable name. */
export function shareFile(name: string, data: Uint8Array | string, encoding: 'utf8' | 'base64' = 'utf8'): string {
  const d = new Directory(cacheDir('share'), Date.now().toString(36));
  d.create({ intermediates: true, idempotent: true });
  const f = new File(d, name);
  f.create();
  if (typeof data === 'string') f.write(data, { encoding });
  else f.write(data);
  return f.uri;
}

/** Clears yesterday's share copies at launch. */
export function sweepCache(): void {
  try {
    const d = new Directory(Paths.cache, 'share');
    if (d.exists) d.delete();
  } catch {
    // harmless
  }
}
