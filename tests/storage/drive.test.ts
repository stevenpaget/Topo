import { findOrCreateFolder, createJsonFile, DriveError } from '../../src/storage/drive';

type Call = { url: string; init: RequestInit };
let calls: Call[];
let responses: Array<{ status: number; body: unknown }>;

beforeEach(() => {
  calls = [];
  responses = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    const r = responses.shift() ?? { status: 200, body: {} };
    return new Response(r.status === 204 ? null : JSON.stringify(r.body), { status: r.status });
  }));
});
afterEach(() => vi.unstubAllGlobals());

function authHeader(c: Call): string | null {
  return new Headers(c.init.headers).get('Authorization');
}

test('findOrCreateFolder returns existing id', async () => {
  responses.push({ status: 200, body: { files: [{ id: 'f1' }] } });
  expect(await findOrCreateFolder('tok', 'Topo')).toBe('f1');
  expect(calls).toHaveLength(1);
  expect(calls[0].init.method ?? 'GET').toBe('GET');
  expect(decodeURIComponent(calls[0].url)).toContain("name='Topo'");
});

test('findOrCreateFolder creates when missing', async () => {
  responses.push({ status: 200, body: { files: [] } }, { status: 200, body: { id: 'f2' } });
  expect(await findOrCreateFolder('tok', 'backups', 'f1')).toBe('f2');
  expect(decodeURIComponent(calls[0].url)).toContain("'f1' in parents");
  expect(calls[1].init.method).toBe('POST');
  const body = JSON.parse(String(calls[1].init.body));
  expect(body.mimeType).toBe('application/vnd.google-apps.folder');
  expect(body.parents).toEqual(['f1']);
});

test('createJsonFile sends multipart with name and parent', async () => {
  responses.push({ status: 200, body: { id: 'x', name: 'Topo – sign-in test.json', version: '1', modifiedTime: 't' } });
  const meta = await createJsonFile('tok', 'f1', 'Topo – sign-in test.json', { ok: true });
  expect(calls[0].url).toContain('uploadType=multipart');
  const body = String(calls[0].init.body);
  expect(body).toContain('"name":"Topo – sign-in test.json"');
  expect(body).toContain('"parents":["f1"]');
  expect(body).toContain('{"ok":true}');
  expect(meta).toEqual({ id: 'x', name: 'Topo – sign-in test.json', version: '1', modifiedTime: 't' });
});

test('non-2xx throws DriveError with status', async () => {
  responses.push({ status: 403, body: { error: { message: 'nope' } } });
  const err = await findOrCreateFolder('tok', 'Topo').catch((e) => e);
  expect(err).toBeInstanceOf(DriveError);
  expect(err.status).toBe(403);
});

test('every request carries the bearer token', async () => {
  responses.push({ status: 200, body: { files: [] } }, { status: 200, body: { id: 'f2' } });
  await findOrCreateFolder('tok', 'Topo');
  expect(calls.map(authHeader)).toEqual(['Bearer tok', 'Bearer tok']);
});

import { listJsonFiles, getFileMeta, readJson, updateJson, deleteFile } from '../../src/storage/drive';

test('listJsonFiles queries the folder and returns metadata', async () => {
  responses.push({ status: 200, body: { files: [{ id: 'a', name: 'Topo – 2027-28.json', version: '3', modifiedTime: 't' }] } });
  const files = await listJsonFiles('tok', 'f1');
  expect(files[0].id).toBe('a');
  expect(decodeURIComponent(calls[0].url)).toContain("'f1' in parents");
  expect(decodeURIComponent(calls[0].url)).toContain('trashed=false');
});

test('getFileMeta requests version', async () => {
  responses.push({ status: 200, body: { id: 'a', name: 'n', version: '7', modifiedTime: 't' } });
  expect((await getFileMeta('tok', 'a')).version).toBe('7');
  expect(calls[0].url).toContain('/files/a?fields=');
});

test('readJson uses alt=media', async () => {
  responses.push({ status: 200, body: { hello: 1 } });
  expect(await readJson('tok', 'a')).toEqual({ hello: 1 });
  expect(calls[0].url).toContain('/files/a?alt=media');
});

test('updateJson uses PATCH to the upload URL', async () => {
  responses.push({ status: 200, body: { id: 'a', name: 'n', version: '8', modifiedTime: 't' } });
  const meta = await updateJson('tok', 'a', { x: 1 });
  expect(calls[0].init.method).toBe('PATCH');
  expect(calls[0].url).toContain('/upload/drive/v3/files/a?uploadType=media');
  expect(calls[0].init.body).toBe('{"x":1}');
  expect(meta.version).toBe('8');
});

test('deleteFile sends DELETE', async () => {
  responses.push({ status: 204, body: null });
  await deleteFile('tok', 'a');
  expect(calls[0].init.method).toBe('DELETE');
});
