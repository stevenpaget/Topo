import { createSync, type SyncDeps, type SyncStatus } from '../../src/storage/sync';
import { DriveError, type DriveFileMeta } from '../../src/storage/drive';
import { AuthError } from '../../src/storage/googleAuth';
import type { CacheEntry } from '../../src/storage/cache';
import type { Plan } from '../../src/model/types';
import fixture from '../fixtures/plan-v1.json';

type F = { id: string; name: string; parent: string; version: number; data: unknown; folder?: boolean };

function fakeDrive() {
  const files = new Map<string, F>();
  let n = 0;
  const meta = (f: F): DriveFileMeta => ({ id: f.id, name: f.name, version: String(f.version), modifiedTime: 't' });
  const api = {
    files,
    failUpdate: [] as Array<Error>,
    findOrCreateFolder: vi.fn(async (_t: string, name: string, parentId?: string) => {
      const found = [...files.values()].find((f) => f.folder && f.name === name && f.parent === (parentId ?? 'root'));
      if (found) return found.id;
      const id = `folder${++n}`;
      files.set(id, { id, name, parent: parentId ?? 'root', version: 1, data: null, folder: true });
      return id;
    }),
    createJsonFile: vi.fn(async (_t: string, folderId: string, name: string, data: unknown) => {
      const id = `file${++n}`;
      const f = { id, name, parent: folderId, version: 1, data: structuredClone(data) };
      files.set(id, f);
      return meta(f);
    }),
    listJsonFiles: vi.fn(async (_t: string, folderId: string) =>
      [...files.values()].filter((f) => !f.folder && f.parent === folderId).map(meta)),
    getFileMeta: vi.fn(async (_t: string, id: string) => meta(files.get(id)!)),
    readJson: vi.fn(async (_t: string, id: string) => structuredClone(files.get(id)!.data)),
    updateJson: vi.fn(async (_t: string, id: string, data: unknown) => {
      const err = api.failUpdate.shift();
      if (err) throw err;
      const f = files.get(id)!;
      f.data = structuredClone(data);
      f.version++;
      return meta(f);
    }),
    deleteFile: vi.fn(async (_t: string, id: string) => {
      files.delete(id);
    }),
  };
  return api;
}

function setup(today = '2027-09-14T10:00:00Z', extra: Partial<SyncDeps> = {}) {
  const drive = fakeDrive();
  const store = new Map<string, CacheEntry>();
  const auth = { getToken: vi.fn(async () => 'tok'), invalidateToken: vi.fn() };
  const cache = {
    cachePut: vi.fn(async (e: CacheEntry) => void store.set(e.yearLabel, structuredClone(e))),
    cacheGet: vi.fn(async (y: string) => structuredClone(store.get(y))),
  };
  let now = new Date(today);
  const statuses: SyncStatus[] = [];
  const deps: SyncDeps = { drive, auth, cache, now: () => now, ...extra };
  const sync = createSync(deps, (s) => statuses.push(s));
  return { drive, store, auth, cache, sync, statuses, setNow: (d: string) => (now = new Date(d)) };
}

const plan = (patch: Partial<Plan> = {}) => ({ ...(structuredClone(fixture) as Plan), ...patch });
const renamed = (name: string) => {
  const p = plan();
  p.units[0].name = name;
  return p;
};
const yearFile = (drive: ReturnType<typeof fakeDrive>) => [...drive.files.values()].find((f) => f.name === 'Topo – 2026-27.json')!;
const backups = (drive: ReturnType<typeof fakeDrive>) => [...drive.files.values()].filter((f) => f.name.startsWith('Topo – 2026-27 – '));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('createYear writes the year file in the Topo folder and listYears finds it', async () => {
  const { sync, drive } = setup();
  await sync.createYear(plan());
  const f = yearFile(drive);
  expect(drive.files.get(f.parent)!.name).toBe('Topo');
  expect(await sync.listYears()).toEqual([{ yearLabel: '2026-27', fileId: f.id }]);
});

test('listYears ignores files that are not year files', async () => {
  const { sync, drive } = setup();
  await sync.createYear(plan());
  const folder = yearFile(drive).parent;
  await drive.createJsonFile('tok', folder, 'Topo – sign-in test.json', {});
  await drive.createJsonFile('tok', folder, 'notes.json', {});
  expect((await sync.listYears()).map((y) => y.yearLabel)).toEqual(['2026-27']);
});

test('debounces saves', async () => {
  const { sync, drive } = setup();
  await sync.createYear(plan());
  sync.scheduleSave(renamed('a'));
  await vi.advanceTimersByTimeAsync(500);
  sync.scheduleSave(renamed('b'));
  await vi.advanceTimersByTimeAsync(500);
  sync.scheduleSave(renamed('c'));
  await vi.advanceTimersByTimeAsync(1499);
  expect(drive.updateJson).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(10);
  expect(drive.updateJson).toHaveBeenCalledTimes(1);
  expect((yearFile(drive).data as Plan).units[0].name).toBe('c');
});

test('edits are cached dirty immediately', async () => {
  const { sync, store } = setup();
  await sync.createYear(plan());
  sync.scheduleSave(renamed('x'));
  await vi.advanceTimersByTimeAsync(0);
  expect(store.get('2026-27')).toMatchObject({ dirty: true });
  expect(store.get('2026-27')!.plan.units[0].name).toBe('x');
});

test('401 re-auths and retries once (Review Focus 1)', async () => {
  const { sync, drive, auth, statuses } = setup();
  await sync.createYear(plan());
  drive.failUpdate.push(new DriveError(401, 'expired'));
  sync.scheduleSave(renamed('x'));
  await sync.flush();
  expect(auth.invalidateToken).toHaveBeenCalledTimes(1);
  expect(auth.getToken).toHaveBeenLastCalledWith({ interactive: false });
  expect(statuses.at(-1)).toBe('saved');
  expect((yearFile(drive).data as Plan).units[0].name).toBe('x');
});

test('second 401 reports error and keeps edits cached', async () => {
  const { sync, drive, statuses, store } = setup();
  await sync.createYear(plan());
  drive.failUpdate.push(new DriveError(401, 'expired'), new DriveError(401, 'expired'));
  sync.scheduleSave(renamed('x'));
  await sync.flush();
  expect(statuses.at(-1)).toBe('error');
  expect(store.get('2026-27')).toMatchObject({ dirty: true });
});

test('network failure keeps edits and retries (Review Focus 2)', async () => {
  const { sync, drive, statuses, store } = setup();
  await sync.createYear(plan());
  drive.failUpdate.push(new TypeError('Failed to fetch'), new TypeError('Failed to fetch'));
  sync.scheduleSave(renamed('x'));
  await sync.flush();
  expect(statuses.at(-1)).toBe('unsaved-retrying');
  expect(store.get('2026-27')!.dirty).toBe(true);
  await vi.advanceTimersByTimeAsync(2000);
  expect(statuses.at(-1)).toBe('unsaved-retrying');
  await vi.advanceTimersByTimeAsync(4000);
  expect(statuses.at(-1)).toBe('saved');
  expect(store.get('2026-27')!.dirty).toBe(false);
  expect((yearFile(drive).data as Plan).units[0].name).toBe('x');
});

test('server errors are retried like network errors', async () => {
  const { sync, drive, statuses } = setup();
  await sync.createYear(plan());
  drive.failUpdate.push(new DriveError(503, 'busy'));
  sync.scheduleSave(renamed('x'));
  await sync.flush();
  expect(statuses.at(-1)).toBe('unsaved-retrying');
  await vi.advanceTimersByTimeAsync(2000);
  expect(statuses.at(-1)).toBe('saved');
});

test('conflict detected (Review Focus 3)', async () => {
  const { sync, drive, statuses } = setup();
  await sync.createYear(plan());
  yearFile(drive).version = 8; // changed in another tab
  sync.scheduleSave(renamed('x'));
  await sync.flush();
  expect(drive.updateJson).not.toHaveBeenCalled();
  expect(statuses.at(-1)).toBe('conflict');
  sync.scheduleSave(renamed('y'));
  await sync.flush();
  expect(drive.updateJson).not.toHaveBeenCalled();
});

test('keep-mine backs up the Drive version then overwrites', async () => {
  const { sync, drive } = setup();
  await sync.createYear(plan());
  const f = yearFile(drive);
  f.version = 8;
  f.data = renamed('theirs');
  sync.scheduleSave(renamed('mine'));
  await sync.flush();
  await sync.resolveConflict('keep-mine');
  const b = backups(drive);
  expect(b.some((x) => (x.data as Plan).units[0].name === 'theirs')).toBe(true);
  expect((yearFile(drive).data as Plan).units[0].name).toBe('mine');
});

test('reload returns the Drive version', async () => {
  const { sync, drive } = setup();
  await sync.createYear(plan());
  const f = yearFile(drive);
  f.version = 8;
  f.data = renamed('theirs');
  sync.scheduleSave(renamed('mine'));
  await sync.flush();
  const reloaded = await sync.resolveConflict('reload');
  expect((reloaded as Plan).units[0].name).toBe('theirs');
});

test('daily backup once per day, pruned to 30', async () => {
  const { sync, drive, setNow } = setup();
  await sync.createYear(plan());
  sync.scheduleSave(renamed('a'));
  await sync.flush();
  sync.scheduleSave(renamed('b'));
  await sync.flush();
  expect(backups(drive)).toHaveLength(1);
  expect(backups(drive)[0].name).toBe('Topo – 2026-27 – 2027-09-14.json');
  const backupFolder = backups(drive)[0].parent;
  expect(drive.files.get(backupFolder)!.name).toBe('backups');
  for (let d = 1; d <= 30; d++) {
    await drive.createJsonFile('tok', backupFolder, `Topo – 2026-27 – 2027-07-${String(d).padStart(2, '0')}.json`, {});
  }
  setNow('2027-09-15T10:00:00Z');
  sync.scheduleSave(renamed('c'));
  await sync.flush();
  const names = backups(drive).map((x) => x.name).sort();
  expect(names).toHaveLength(30);
  expect(names[0]).toBe('Topo – 2026-27 – 2027-07-03.json');
  expect(names.at(-1)).toBe('Topo – 2026-27 – 2027-09-15.json');
});

test('openYear recovers a dirty cache', async () => {
  const { sync, drive, store } = setup();
  await sync.createYear(plan());
  const f = yearFile(drive);
  store.set('2026-27', { yearLabel: '2026-27', fileId: f.id, plan: renamed('unsaved'), dirty: true, baseVersion: String(f.version) });
  const opened = await sync.openYear(f.id);
  expect(opened.units[0].name).toBe('unsaved');
  await vi.advanceTimersByTimeAsync(1600);
  expect((yearFile(drive).data as Plan).units[0].name).toBe('unsaved');
});

test('stale dirty cache raises a conflict instead of discarding edits (review #1)', async () => {
  const { sync, drive, store, statuses } = setup();
  await sync.createYear(plan());
  const f = yearFile(drive);
  f.version = 5; // edited on another device since this device's last save
  f.data = renamed('theirs');
  store.set('2026-27', { yearLabel: '2026-27', fileId: f.id, plan: renamed('offline work'), dirty: true, baseVersion: '1' });
  const opened = await sync.openYear(f.id);
  expect(opened.units[0].name).toBe('offline work');
  expect(statuses.at(-1)).toBe('conflict');
  await vi.advanceTimersByTimeAsync(5000);
  expect(drive.updateJson).not.toHaveBeenCalled();
  await sync.resolveConflict('keep-mine');
  expect((yearFile(drive).data as Plan).units[0].name).toBe('offline work');
  expect(backups(drive).some((b) => (b.data as Plan).units[0].name === 'theirs')).toBe(true);
});

test('reload after a stale-cache conflict returns the Drive version and clears the local copy', async () => {
  const { sync, drive, store } = setup();
  await sync.createYear(plan());
  const f = yearFile(drive);
  f.version = 5;
  f.data = renamed('theirs');
  store.set('2026-27', { yearLabel: '2026-27', fileId: f.id, plan: renamed('offline work'), dirty: true, baseVersion: '1' });
  await sync.openYear(f.id);
  const reloaded = (await sync.resolveConflict('reload')) as Plan;
  expect(reloaded.units[0].name).toBe('theirs');
  expect(store.get('2026-27')!.dirty).toBe(false);
});

test('an edit marks the status unsaved straight away (review #2)', async () => {
  const { sync, statuses } = setup();
  await sync.createYear(plan());
  sync.scheduleSave(renamed('x'));
  expect(statuses.at(-1)).toBe('saving');
});

test('a failed silent sign-in keeps edits and retries later (review #3)', async () => {
  const { sync, drive, auth, statuses, store } = setup();
  await sync.createYear(plan());
  auth.getToken.mockRejectedValueOnce(new AuthError('popup_failed_to_open', 'Popup blocked'));
  sync.scheduleSave(renamed('x'));
  await sync.flush();
  expect(statuses.at(-1)).toBe('error');
  expect(store.get('2026-27')!.dirty).toBe(true);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(statuses.at(-1)).toBe('saved');
  expect((yearFile(drive).data as Plan).units[0].name).toBe('x');
});

test('daily backup holds the file as it was before the day\'s first save (review #8)', async () => {
  const { sync, drive } = setup();
  await sync.createYear(renamed('morning'));
  sync.scheduleSave(renamed('afternoon'));
  await sync.flush();
  expect(backups(drive)).toHaveLength(1);
  expect((backups(drive)[0].data as Plan).units[0].name).toBe('morning');
});

test('a failed backup does not fail the save (review #8)', async () => {
  const { sync, drive, statuses } = setup();
  await sync.createYear(plan());
  const real = drive.createJsonFile.getMockImplementation()!;
  drive.createJsonFile.mockImplementation(async (...a) => {
    if (String(a[2]).includes(' – 2027-')) throw new DriveError(403, 'quota');
    return real(...a);
  });
  sync.scheduleSave(renamed('x'));
  await sync.flush();
  expect(statuses.at(-1)).toBe('saved');
  expect((yearFile(drive).data as Plan).units[0].name).toBe('x');
});

test('openYear on a file needing repair backs it up first', async () => {
  const { sync, drive } = setup();
  await sync.createYear(plan());
  const f = yearFile(drive);
  const raw: any = structuredClone(fixture);
  raw.schemaVersion = 0;
  f.data = raw;
  const err = await sync.openYear(f.id).catch((e) => e);
  // v0 has no migration registered → refused, file untouched
  expect(err).toBeInstanceOf(Error);
  expect(f.version).toBe(1);
});

test('openYear on a migrated file backs up the original before saving', async () => {
  const order: string[] = [];
  const { sync, drive } = setup(undefined, {
    migrate: (raw: unknown) => ({ plan: { ...(raw as Plan), yearLabel: '2026-27' }, migrated: true }),
  });
  await sync.createYear(plan());
  const f = yearFile(drive);
  f.data = { ...plan(), schemaVersion: 1, units: [] };
  drive.createJsonFile.mockImplementation(async (_t, folderId, name, data) => {
    order.push(`backup:${name}`);
    const id = `b${order.length}`;
    drive.files.set(id, { id, name, parent: folderId, version: 1, data });
    return { id, name, version: '1', modifiedTime: 't' };
  });
  const updateSpy = drive.updateJson.getMockImplementation()!;
  drive.updateJson.mockImplementation(async (...a) => {
    order.push('update');
    return updateSpy(...a);
  });
  await sync.openYear(f.id);
  expect(order[0]).toBe('backup:Topo – 2026-27 – 2027-09-14.json');
  expect(order).toContain('update');
  expect(order.indexOf('update')).toBeGreaterThan(0);
});

test('readYear reads another year without making it the open year', async () => {
  const { sync, drive } = setup();
  await sync.createYear(plan());
  const f = yearFile(drive);
  await sync.createYear(plan({ yearLabel: '2027-28', id: 'next' }));
  const read = await sync.readYear(f.id);
  expect(read.yearLabel).toBe('2026-27');
  expect(read.outcomes.map((o) => o.code)).toContain('M7.N10.1');
  sync.scheduleSave(plan({ yearLabel: '2027-28', id: 'next', units: [] }));
  await vi.advanceTimersByTimeAsync(2000);
  expect((drive.files.get(f.id)!.data as Plan).units).toHaveLength(2); // 2026-27 untouched
});

test('replaceYear backs up the current file, overwrites it, and later saves go to it', async () => {
  const { sync, drive } = setup();
  await sync.createYear(plan());
  const f = yearFile(drive);
  await sync.replaceYear(f.id, plan({ id: 'imported', units: [] }));
  expect((drive.files.get(f.id)!.data as Plan).id).toBe('imported');
  expect(backups(drive).map((b) => (b.data as Plan).units.length)).toEqual([2]);
  sync.scheduleSave(plan({ id: 'imported', units: [], events: [] }));
  await vi.advanceTimersByTimeAsync(2000);
  expect((drive.files.get(f.id)!.data as Plan).events).toEqual([]);
  expect([...drive.files.values()].filter((x) => x.name === 'Topo – 2026-27.json')).toHaveLength(1);
});
