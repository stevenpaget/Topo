/**
 * Browser-only stand-in for Google Drive, persisted in localStorage.
 * Used only by `vite build --mode test-e2e` for automated acceptance checks.
 */
import type { DriveFileMeta } from './drive';

type F = { id: string; name: string; parent: string; version: number; data: unknown; folder: boolean };
const KEY = 'topo:e2e-drive';

export function createMemoryDrive() {
  const load = (): Record<string, F> => JSON.parse(localStorage.getItem(KEY) ?? '{}');
  const save = (files: Record<string, F>) => localStorage.setItem(KEY, JSON.stringify(files));
  const meta = (f: F): DriveFileMeta => ({ id: f.id, name: f.name, version: String(f.version), modifiedTime: new Date().toISOString() });
  const newId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

  return {
    async findOrCreateFolder(_t: string, name: string, parentId?: string) {
      const files = load();
      const found = Object.values(files).find((f) => f.folder && f.name === name && f.parent === (parentId ?? 'root'));
      if (found) return found.id;
      const id = newId();
      files[id] = { id, name, parent: parentId ?? 'root', version: 1, data: null, folder: true };
      save(files);
      return id;
    },
    async createJsonFile(_t: string, folderId: string, name: string, data: unknown) {
      const files = load();
      const id = newId();
      files[id] = { id, name, parent: folderId, version: 1, data, folder: false };
      save(files);
      return meta(files[id]);
    },
    async listJsonFiles(_t: string, folderId: string) {
      return Object.values(load())
        .filter((f) => !f.folder && f.parent === folderId)
        .map(meta);
    },
    async getFileMeta(_t: string, id: string) {
      return meta(load()[id]);
    },
    async readJson(_t: string, id: string) {
      return load()[id].data;
    },
    async updateJson(_t: string, id: string, data: unknown) {
      const files = load();
      files[id].data = data;
      files[id].version++;
      save(files);
      return meta(files[id]);
    },
    async deleteFile(_t: string, id: string) {
      const files = load();
      delete files[id];
      save(files);
    },
  };
}
