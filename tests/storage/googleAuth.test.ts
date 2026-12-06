import { initAuth, getToken, invalidateToken, hasSession, refreshOnGesture, signOut, AuthError, _resetAuthForTests } from '../../src/storage/googleAuth';

type Cfg = { callback: (r: any) => void; error_callback?: (e: any) => void };
let cfg: Cfg;
let requests: Array<{ prompt?: string }>;
let reply: (cfg: Cfg) => void;

beforeEach(() => {
  localStorage.clear();
  _resetAuthForTests();
  requests = [];
  reply = (c) => c.callback({ access_token: 'tok1', expires_in: 3600 });
  (window as any).google = {
    accounts: {
      oauth2: {
        initTokenClient: (c: Cfg) => {
          cfg = c;
          return {
            requestAccessToken: (o: { prompt?: string }) => {
              requests.push(o);
              reply(cfg);
            },
          };
        },
      },
    },
  };
  initAuth('client-123');
});

test('first request asks for consent and returns the token', async () => {
  expect(await getToken({ interactive: true })).toBe('tok1');
  expect(requests[0].prompt).toBe('consent');
});

test('cached token is reused until near expiry', async () => {
  await getToken({ interactive: true });
  await getToken();
  expect(requests).toHaveLength(1);
});

test('invalidateToken forces a silent re-request', async () => {
  await getToken({ interactive: true });
  invalidateToken();
  reply = (c) => c.callback({ access_token: 'tok2', expires_in: 3600 });
  expect(await getToken()).toBe('tok2');
  expect(requests[1].prompt).toBe('');
});

test('errors from Google become AuthError with code', async () => {
  reply = (c) => c.callback({ error: 'admin_policy_enforced', error_description: 'Blocked by admin' });
  const err = await getToken({ interactive: true }).catch((e) => e);
  expect(err).toBeInstanceOf(AuthError);
  expect(err.code).toBe('admin_policy_enforced');
  expect(err.message).toBe('Blocked by admin');
});

test('popup closed becomes AuthError', async () => {
  reply = (c) => c.error_callback?.({ type: 'popup_closed' });
  const err = await getToken({ interactive: true }).catch((e) => e);
  expect(err).toBeInstanceOf(AuthError);
  expect(err.code).toBe('popup_closed');
});

test('a token survives a page reload until it expires', async () => {
  await getToken({ interactive: true });
  _resetAuthForTests(); // simulates a reload: memory gone, browser storage kept
  initAuth('client-123');
  expect(hasSession()).toBe(true);
  expect(await getToken()).toBe('tok1');
  expect(requests).toHaveLength(1);
});

test('an expired stored token is not used', async () => {
  reply = (c) => c.callback({ access_token: 'tok1', expires_in: 30 });
  await getToken({ interactive: true });
  _resetAuthForTests();
  initAuth('client-123');
  expect(hasSession()).toBe(false);
});

test('invalidateToken forgets the stored token', async () => {
  await getToken({ interactive: true });
  invalidateToken();
  _resetAuthForTests();
  initAuth('client-123');
  expect(hasSession()).toBe(false);
});

test('a click near expiry quietly fetches a fresh token', async () => {
  reply = (c) => c.callback({ access_token: 'tok1', expires_in: 200 }); // under 5 minutes left
  await getToken({ interactive: true });
  reply = (c) => c.callback({ access_token: 'tok2', expires_in: 3600 });
  await refreshOnGesture();
  expect(requests[1].prompt).toBe('');
  expect(await getToken()).toBe('tok2');
});

test('a click does nothing while the token is fresh or before first sign-in', async () => {
  expect(refreshOnGesture()).toBeNull();
  await getToken({ interactive: true });
  expect(refreshOnGesture()).toBeNull();
  expect(requests).toHaveLength(1);
});

test('signOut revokes and forgets the sign-in', async () => {
  const revoke = vi.fn();
  (window as any).google.accounts.oauth2.revoke = revoke;
  await getToken({ interactive: true });
  signOut();
  expect(revoke).toHaveBeenCalledWith('tok1', expect.any(Function));
  _resetAuthForTests();
  initAuth('client-123');
  expect(hasSession()).toBe(false);
  expect(refreshOnGesture()).toBeNull();
});
