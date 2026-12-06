const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const META_FIELDS = 'id,name,version,modifiedTime';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export type DriveFileMeta = { id: string; name: string; version: string; modifiedTime: string };

export class DriveError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'DriveError';
  }
}

async function request(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    let message = `Drive request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error?.message) message = body.error.message;
    } catch {
      /* body not JSON */
    }
    throw new DriveError(res.status, message);
  }
  return res;
}

function quote(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

export async function findOrCreateFolder(token: string, name: string, parentId?: string): Promise<string> {
  const clauses = [`mimeType=${quote(FOLDER_MIME)}`, `name=${quote(name)}`, 'trashed=false'];
  if (parentId) clauses.push(`${quote(parentId)} in parents`);
  const q = encodeURIComponent(clauses.join(' and '));
  const list = await (await request(token, `${API}?q=${q}&fields=files(id)`)).json();
  if (list.files?.length) return list.files[0].id;
  const created = await (
    await request(token, `${API}?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME, ...(parentId ? { parents: [parentId] } : {}) }),
    })
  ).json();
  return created.id;
}

export async function createJsonFile(token: string, folderId: string, name: string, data: unknown): Promise<DriveFileMeta> {
  const boundary = `topo-${Math.random().toString(36).slice(2)}`;
  const metadata = { name, parents: [folderId], mimeType: 'application/json' };
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(data)}\r\n` +
    `--${boundary}--`;
  const res = await request(token, `${UPLOAD}?uploadType=multipart&fields=${META_FIELDS}`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  return res.json();
}

export async function listJsonFiles(token: string, folderId: string): Promise<DriveFileMeta[]> {
  const q = encodeURIComponent(`${quote(folderId)} in parents and trashed=false and mimeType!=${quote(FOLDER_MIME)}`);
  const out: DriveFileMeta[] = [];
  let pageToken = '';
  do {
    const page = await (
      await request(token, `${API}?q=${q}&pageSize=200&fields=nextPageToken,files(${META_FIELDS})${pageToken ? `&pageToken=${pageToken}` : ''}`)
    ).json();
    out.push(...(page.files ?? []));
    pageToken = page.nextPageToken ?? '';
  } while (pageToken);
  return out;
}

export async function getFileMeta(token: string, fileId: string): Promise<DriveFileMeta> {
  return (await request(token, `${API}/${fileId}?fields=${META_FIELDS}`)).json();
}

export async function readJson(token: string, fileId: string): Promise<unknown> {
  return (await request(token, `${API}/${fileId}?alt=media`)).json();
}

export async function updateJson(token: string, fileId: string, data: unknown): Promise<DriveFileMeta> {
  const res = await request(token, `${UPLOAD}/${fileId}?uploadType=media&fields=${META_FIELDS}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return res.json();
}

export async function deleteFile(token: string, fileId: string): Promise<void> {
  await request(token, `${API}/${fileId}`, { method: 'DELETE' });
}
