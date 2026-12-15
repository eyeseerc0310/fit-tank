/* IndexedDB storage. Every record lives on the device only. */
import { openDB, type IDBPDatabase } from 'idb';

export const STORES = ['workouts', 'sessions', 'projects', 'exercises', 'foodlog', 'foods', 'meals', 'body', 'photos'] as const;
export type StoreName = (typeof STORES)[number] | 'kv';

let dbp: Promise<IDBPDatabase> | null = null;
function db(): Promise<IDBPDatabase> {
  dbp ??= openDB('fittank', 1, {
    upgrade(d) {
      d.createObjectStore('kv');
      for (const s of STORES) d.createObjectStore(s, { keyPath: 'id' });
    },
  });
  return dbp;
}

export async function getAll<T>(store: StoreName): Promise<T[]> { return (await db()).getAll(store) as Promise<T[]>; }
export async function put<T extends { id: string }>(store: StoreName, value: T): Promise<void> { await (await db()).put(store, structuredClone(value)); }
export async function del(store: StoreName, id: string): Promise<void> { await (await db()).delete(store, id); }
export async function kvGet<T>(key: string): Promise<T | undefined> { return (await db()).get('kv', key) as Promise<T | undefined>; }
export async function kvSet(key: string, value: unknown): Promise<void> {
  const d = await db();
  if (value === undefined || value === null) await d.delete('kv', key);
  else await d.put('kv', structuredClone(value), key);
}

/** Everything, for backups */
export async function dumpAll(): Promise<Record<string, unknown>> {
  const d = await db();
  const out: Record<string, unknown> = {};
  for (const s of STORES) out[s] = await d.getAll(s);
  const kv: Record<string, unknown> = {};
  let cur = await d.transaction('kv').store.openCursor();
  while (cur) { kv[String(cur.key)] = cur.value; cur = await cur.continue(); }
  out.kv = kv;
  return out;
}
export async function restoreAll(data: Record<string, unknown>): Promise<void> {
  const d = await db();
  const tx = d.transaction(['kv', ...STORES], 'readwrite');
  for (const s of STORES) {
    const store = tx.objectStore(s);
    await store.clear();
    for (const r of (data[s] as { id: string }[] | undefined) ?? []) await store.put(r);
  }
  const kv = tx.objectStore('kv');
  await kv.clear();
  for (const [k, v] of Object.entries((data.kv as Record<string, unknown>) ?? {})) await kv.put(v, k);
  await tx.done;
}
export async function wipe(): Promise<void> {
  const d = await db();
  const tx = d.transaction(['kv', ...STORES], 'readwrite');
  for (const s of ['kv', ...STORES]) await tx.objectStore(s).clear();
  await tx.done;
}
