import { DRIVE_SCOPE } from '../config';

const GIS_SRC = 'https://accounts.google.com/gsi/client';
/** Keeps the short-lived access token across page reloads (it expires within an hour; scope is drive.file only). */
const STORE_KEY = 'topo:auth';

export class AuthError extends Error {
  constructor(public code: string, message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

type TokenResponse = { access_token?: string; expires_in?: number; error?: string; error_description?: string };
type TokenClient = { requestAccessToken: (o: { prompt?: string }) => void };

let clientId = '';
let client: TokenClient | null = null;
let scriptPromise: Promise<void> | null = null;
let token: string | null = null;
let expiresAt = 0;
let consented = false;
let inflight: Promise<string> | null = null;
let settle: { resolve: (t: string) => void; reject: (e: Error) => void } | null = null;

function google(): any {
  return (window as any).google;
}

function loadScript(): Promise<void> {
  if (google()?.accounts?.oauth2) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = GIS_SRC;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new AuthError('script_load_failed', 'Could not load Google sign-in'));
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

function saveSession(): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ token, expiresAt, consented }));
  } catch {
    /* storage unavailable: sign-in just won't survive a reload */
  }
}

function restoreSession(): void {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
    if (!s) return;
    consented = !!s.consented;
    if (typeof s.token === 'string' && typeof s.expiresAt === 'number') {
      token = s.token;
      expiresAt = s.expiresAt;
    }
  } catch {
    /* ignore a damaged entry */
  }
}

/** True when a stored token is still usable, so the app can skip the sign-in screen. */
export function hasSession(): boolean {
  return !!token && Date.now() < expiresAt - 60_000;
}

export function initAuth(id: string): void {
  clientId = id;
  restoreSession();
  void loadScript().catch(() => undefined);
}

function getClient(): TokenClient {
  if (client) return client;
  client = google().accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: DRIVE_SCOPE,
    callback: (r: TokenResponse) => {
      const s = settle;
      settle = null;
      if (!s) return;
      if (r.error || !r.access_token) {
        s.reject(new AuthError(r.error ?? 'no_token', r.error_description ?? r.error ?? 'Sign-in failed'));
        return;
      }
      token = r.access_token;
      expiresAt = Date.now() + (r.expires_in ?? 3600) * 1000;
      consented = true;
      saveSession();
      s.resolve(token);
    },
    error_callback: (e: { type?: string; message?: string }) => {
      const s = settle;
      settle = null;
      s?.reject(new AuthError(e.type ?? 'unknown', e.message ?? `Sign-in was not completed (${e.type ?? 'unknown'})`));
    },
  }) as TokenClient;
  return client;
}

function request(prompt: string): Promise<string> {
  if (inflight) return inflight;
  if (!clientId) return Promise.reject(new AuthError('no_client_id', 'Google client ID not configured'));
  inflight = (async () => {
    await loadScript();
    return new Promise<string>((resolve, reject) => {
      settle = { resolve, reject };
      getClient().requestAccessToken({ prompt });
    });
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

export async function getToken(opts: { interactive?: boolean } = {}): Promise<string> {
  if (token && hasSession()) return token;
  return request(consented || !opts.interactive ? '' : 'consent');
}

const REFRESH_WINDOW_MS = 5 * 60_000;

/**
 * Call from a click or key press. Google only lets a browser-only app renew its hourly token
 * during a user gesture, so near (or after) expiry the next click renews it without asking.
 * Returns null when nothing needed doing.
 */
export function refreshOnGesture(): Promise<string> | null {
  if (!consented || inflight) return null;
  if (token && Date.now() < expiresAt - REFRESH_WINDOW_MS) return null;
  return request('');
}

/** Forget the sign-in on this browser and revoke Topo's access token. */
export function signOut(): void {
  const old = token;
  token = null;
  expiresAt = 0;
  consented = false;
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    /* ignore */
  }
  const revoke = google()?.accounts?.oauth2?.revoke;
  if (old && revoke) revoke(old, () => undefined);
}

export function invalidateToken(): void {
  token = null;
  expiresAt = 0;
  saveSession();
}

export function _resetAuthForTests(): void {
  clientId = '';
  client = null;
  scriptPromise = null;
  token = null;
  expiresAt = 0;
  consented = false;
  inflight = null;
  settle = null;
}
