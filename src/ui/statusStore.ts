import { useSyncExternalStore } from 'react';
import type { SyncStatus } from '../storage/sync';

export type StatusSnapshot = { status: SyncStatus; detail?: string };

export function createStatusStore() {
  let snap: StatusSnapshot = { status: 'saved' };
  const listeners = new Set<() => void>();
  return {
    get: () => snap,
    set: (status: SyncStatus, detail?: string) => {
      snap = { status, detail };
      listeners.forEach((l) => l());
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

export type StatusStore = ReturnType<typeof createStatusStore>;

export function useStatus(store: StatusStore): StatusSnapshot {
  return useSyncExternalStore(store.subscribe, store.get);
}
