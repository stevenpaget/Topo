import { get, set } from 'idb-keyval';
import type { Plan } from '../model/types';

export type CacheEntry = {
  yearLabel: string;
  fileId: string | null;
  plan: Plan;
  dirty: boolean;
  baseVersion: string | null;
};

const key = (yearLabel: string) => `topo:year:${yearLabel}`;

export async function cachePut(entry: CacheEntry): Promise<void> {
  await set(key(entry.yearLabel), entry);
}

export async function cacheGet(yearLabel: string): Promise<CacheEntry | undefined> {
  return get<CacheEntry>(key(yearLabel));
}
