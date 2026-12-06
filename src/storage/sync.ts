import { APP_FOLDER, BACKUP_FOLDER, MAX_BACKUPS, backupFileName, yearFileName } from '../config';
import { migrate as defaultMigrate } from '../model/migrate';
import type { Plan } from '../model/types';
import type { CacheEntry } from './cache';
import { DriveError, type DriveFileMeta } from './drive';
import { AuthError } from './googleAuth';

export type SyncStatus = 'saved' | 'saving' | 'unsaved-retrying' | 'conflict' | 'error';

export interface SyncDeps {
  drive: {
    findOrCreateFolder(token: string, name: string, parentId?: string): Promise<string>;
    createJsonFile(token: string, folderId: string, name: string, data: unknown): Promise<DriveFileMeta>;
    listJsonFiles(token: string, folderId: string): Promise<DriveFileMeta[]>;
    getFileMeta(token: string, fileId: string): Promise<DriveFileMeta>;
    readJson(token: string, fileId: string): Promise<unknown>;
    updateJson(token: string, fileId: string, data: unknown): Promise<DriveFileMeta>;
    deleteFile(token: string, fileId: string): Promise<void>;
  };
  auth: { getToken(opts?: { interactive?: boolean }): Promise<string>; invalidateToken(): void };
  cache: { cachePut(e: CacheEntry): Promise<void>; cacheGet(yearLabel: string): Promise<CacheEntry | undefined> };
  now: () => Date;
  migrate?: typeof defaultMigrate;
}

export const SAVE_DEBOUNCE_MS = 1500;
const RETRY_MS = [2000, 4000, 8000];
const RETRY_LATER_MS = 30_000;
const YEAR_FILE = /^Topo – (\d{4}-\d{2})\.json$/;

class AuthExpired extends Error {}

export function createSync(deps: SyncDeps, onStatus: (s: SyncStatus, detail?: string) => void) {
  const { drive, auth, cache } = deps;
  const migrate = deps.migrate ?? defaultMigrate;

  let folderId: string | null = null;
  let backupFolderId: string | null = null;
  let current: { yearLabel: string; fileId: string; baseVersion: string } | null = null;
  let pending: Plan | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let retryCount = 0;
  let inConflict = false;
  let saving: Promise<void> | null = null;

  const status = (s: SyncStatus, detail?: string) => onStatus(s, detail);

  async function withAuth<T>(fn: (token: string) => Promise<T>): Promise<T> {
    try {
      return await fn(await auth.getToken());
    } catch (e) {
      if (!(e instanceof DriveError && e.status === 401)) throw e;
      auth.invalidateToken();
      try {
        return await fn(await auth.getToken({ interactive: false }));
      } catch (e2) {
        if (e2 instanceof DriveError && e2.status === 401) throw new AuthExpired('Sign in again');
        throw e2;
      }
    }
  }

  async function folder(token: string): Promise<string> {
    folderId ??= await drive.findOrCreateFolder(token, APP_FOLDER);
    return folderId;
  }

  async function backupFolder(token: string): Promise<string> {
    backupFolderId ??= await drive.findOrCreateFolder(token, BACKUP_FOLDER, await folder(token));
    return backupFolderId;
  }

  function localDay(): string {
    const d = deps.now();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /** Write `data` (or, if omitted, the year file's current Drive content) as today's backup. */
  async function writeBackup(token: string, yearLabel: string, data: unknown | (() => Promise<unknown>), force: boolean): Promise<void> {
    const dir = await backupFolder(token);
    const name = backupFileName(yearLabel, localDay());
    const prefix = `Topo – ${yearLabel} – `;
    const existing = (await drive.listJsonFiles(token, dir)).filter((f) => f.name.startsWith(prefix));
    if (!force && existing.some((f) => f.name === name)) return;
    await drive.createJsonFile(token, dir, name, typeof data === 'function' ? await (data as () => Promise<unknown>)() : data);
    const all = (await drive.listJsonFiles(token, dir))
      .filter((f) => f.name.startsWith(prefix))
      .sort((a, b) => b.name.localeCompare(a.name));
    for (const old of all.slice(MAX_BACKUPS)) await drive.deleteFile(token, old.id);
  }

  async function putCache(plan: Plan, dirty: boolean): Promise<void> {
    await cache.cachePut({
      yearLabel: plan.yearLabel,
      fileId: current?.fileId ?? null,
      plan,
      dirty,
      baseVersion: current?.baseVersion ?? null,
    });
  }

  function scheduleRetry(): void {
    const delay = RETRY_MS[retryCount] ?? RETRY_LATER_MS;
    retryCount++;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void runSave(), delay);
  }

  async function doSave(): Promise<void> {
    if (!current || !pending || inConflict) return;
    const plan = pending;
    const cur = current;
    status('saving');
    try {
      await withAuth(async (token) => {
        const meta = await drive.getFileMeta(token, cur.fileId);
        if (meta.version !== cur.baseVersion) {
          inConflict = true;
          return;
        }
        // Daily backup of the file as it was before today's first save. A failed backup never blocks the save.
        try {
          await writeBackup(token, plan.yearLabel, () => drive.readJson(token, cur.fileId), false);
        } catch (err) {
          console.warn('Topo: daily backup failed', err);
        }
        const saved = await drive.updateJson(token, cur.fileId, plan);
        cur.baseVersion = saved.version;
      });
      if (inConflict) {
        status('conflict', 'Changed elsewhere');
        return;
      }
      retryCount = 0;
      if (pending === plan) {
        pending = null;
        await putCache(plan, false);
        status('saved');
      }
    } catch (e) {
      if (e instanceof AuthExpired || e instanceof AuthError) {
        // Edits stay pending and cached; keep trying quietly until the teacher signs in again.
        status('error', 'Sign in again');
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => void runSave(), RETRY_LATER_MS);
        return;
      }
      if (e instanceof TypeError || (e instanceof DriveError && e.status >= 500) || (e instanceof DriveError && e.status === 429)) {
        status('unsaved-retrying');
        scheduleRetry();
        return;
      }
      status('error', e instanceof Error ? e.message : String(e));
    }
  }

  async function runSave(): Promise<void> {
    timer = null;
    while (saving) await saving;
    saving = doSave().finally(() => {
      saving = null;
    });
    await saving;
  }

  async function listYears(): Promise<{ yearLabel: string; fileId: string }[]> {
    return withAuth(async (token) => {
      const files = await drive.listJsonFiles(token, await folder(token));
      return files
        .map((f) => ({ m: YEAR_FILE.exec(f.name), id: f.id }))
        .filter((x) => x.m)
        .map((x) => ({ yearLabel: x.m![1], fileId: x.id }))
        .sort((a, b) => b.yearLabel.localeCompare(a.yearLabel));
    });
  }

  async function createYear(plan: Plan): Promise<void> {
    const meta = await withAuth(async (token) => drive.createJsonFile(token, await folder(token), yearFileName(plan.yearLabel), plan));
    current = { yearLabel: plan.yearLabel, fileId: meta.id, baseVersion: meta.version };
    inConflict = false;
    await putCache(plan, false);
    status('saved');
  }

  /** Overwrite an existing year file with an imported plan, after a forced backup of what was there. */
  async function replaceYear(fileId: string, plan: Plan): Promise<void> {
    const meta = await withAuth(async (token) => {
      await writeBackup(token, plan.yearLabel, () => drive.readJson(token, fileId), true);
      return drive.updateJson(token, fileId, plan);
    });
    if (timer) clearTimeout(timer);
    timer = null;
    pending = null;
    retryCount = 0;
    inConflict = false;
    current = { yearLabel: plan.yearLabel, fileId, baseVersion: meta.version };
    await putCache(plan, false);
    status('saved');
  }

  /** Read a year file without opening it (used to copy classes and outcomes into a new year). */
  async function readYear(fileId: string): Promise<Plan> {
    return migrate(await withAuth((token) => drive.readJson(token, fileId))).plan;
  }

  async function openYear(fileId: string): Promise<Plan> {
    const { meta, raw } = await withAuth(async (token) => ({
      meta: await drive.getFileMeta(token, fileId),
      raw: await drive.readJson(token, fileId),
    }));
    const { plan, migrated } = migrate(raw);
    current = { yearLabel: plan.yearLabel, fileId, baseVersion: meta.version };
    inConflict = false;
    pending = null;
    retryCount = 0;
    const cached = await cache.cacheGet(plan.yearLabel);
    if (cached?.dirty && cached.fileId === fileId) {
      if (cached.baseVersion === meta.version) {
        scheduleSave(cached.plan);
        return cached.plan;
      }
      // Unsaved local edits, but Drive changed since: never discard silently — let the teacher choose.
      pending = cached.plan;
      inConflict = true;
      status('conflict', 'Changed elsewhere');
      return cached.plan;
    }
    if (migrated) {
      await withAuth((token) => writeBackup(token, plan.yearLabel, raw, true));
      pending = plan;
      await runSave();
    } else {
      await putCache(plan, false);
    }
    status('saved');
    return plan;
  }

  function scheduleSave(plan: Plan): void {
    pending = plan;
    void putCache(plan, true);
    if (inConflict) return;
    status('saving');
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void runSave(), SAVE_DEBOUNCE_MS);
  }

  async function flush(): Promise<void> {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    await runSave();
  }

  async function resolveConflict(choice: 'reload' | 'keep-mine'): Promise<Plan | void> {
    if (!current) return;
    const cur = current;
    if (choice === 'reload') {
      const { meta, raw } = await withAuth(async (token) => ({
        meta: await drive.getFileMeta(token, cur.fileId),
        raw: await drive.readJson(token, cur.fileId),
      }));
      const { plan } = migrate(raw);
      if (timer) clearTimeout(timer);
      timer = null;
      inConflict = false;
      pending = null;
      cur.baseVersion = meta.version;
      await putCache(plan, false);
      status('saved');
      return plan;
    }
    await withAuth(async (token) => {
      const theirs = await drive.readJson(token, cur.fileId);
      await writeBackup(token, cur.yearLabel, theirs, true);
      cur.baseVersion = (await drive.getFileMeta(token, cur.fileId)).version;
    });
    inConflict = false;
    await runSave();
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      if (pending && !inConflict) void runSave();
    });
  }

  return { listYears, createYear, replaceYear, readYear, openYear, scheduleSave, flush, resolveConflict };
}
