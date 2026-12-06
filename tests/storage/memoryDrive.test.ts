import { createMemoryDrive } from '../../src/storage/memoryDrive';

beforeEach(() => localStorage.clear());

test('folders, files and versions persist across instances', async () => {
  const a = createMemoryDrive();
  const folder = await a.findOrCreateFolder('t', 'Topo');
  expect(await a.findOrCreateFolder('t', 'Topo')).toBe(folder);
  const f = await a.createJsonFile('t', folder, 'Topo – 2027-28.json', { x: 1 });
  expect(f.version).toBe('1');
  const u = await a.updateJson('t', f.id, { x: 2 });
  expect(u.version).toBe('2');
  const b = createMemoryDrive();
  expect(await b.readJson('t', f.id)).toEqual({ x: 2 });
  expect((await b.listJsonFiles('t', folder)).map((x) => x.name)).toEqual(['Topo – 2027-28.json']);
  await b.deleteFile('t', f.id);
  expect(await b.listJsonFiles('t', folder)).toEqual([]);
});
