import { useCallback, useEffect, useMemo, useState, type ComponentType } from 'react';
import { GOOGLE_CLIENT_ID } from '../config';
import type { Plan } from '../model/types';
import { cacheGet, cachePut } from '../storage/cache';
import * as drive from '../storage/drive';
import { AuthError, getToken, hasSession, initAuth, invalidateToken, refreshOnGesture, signOut } from '../storage/googleAuth';
import { createMemoryDrive } from '../storage/memoryDrive';
import { createSync } from '../storage/sync';
import ImportYearDialog from './ImportYearDialog';
import NewYearDialog from './NewYearDialog';
import { PlanProvider } from './PlanContext';
import SignIn from './SignIn';
import { createStatusStore, useStatus, type StatusStore } from './statusStore';
import YearPicker from './YearPicker';
import YearScreen from './YearScreen';

export type Sync = ReturnType<typeof createSync>;

type Screen = { kind: 'signin' } | { kind: 'picker' } | { kind: 'new' | 'import'; sources: { yearLabel: string; fileId: string }[] } | { kind: 'year'; plan: Plan };

const STATUS_TEXT = {
  saved: 'All changes saved',
  saving: 'Saving…',
  'unsaved-retrying': 'Not saved — retrying',
} as const;

function Header({
  yearLabel,
  store,
  onResolve,
  onSignIn,
  onYears,
  onSignOut,
}: {
  yearLabel?: string;
  store: StatusStore;
  onResolve: (c: 'reload' | 'keep-mine') => void;
  onSignIn: () => void;
  onYears?: () => void;
  onSignOut?: () => void;
}) {
  const { status, detail } = useStatus(store);
  return (
    <header className="app-header">
      <h1>Topo</h1>
      {yearLabel && (
        <button type="button" className="year-label" onClick={onYears} title="Switch year">
          {yearLabel}
        </button>
      )}
      {yearLabel && (
        <div className={`status status-${status}`} aria-live="polite">
          {status in STATUS_TEXT && <span>{STATUS_TEXT[status as keyof typeof STATUS_TEXT]}</span>}
          {status === 'conflict' && (
            <>
              <span>Changed elsewhere — choose:</span>
              <button type="button" onClick={() => onResolve('reload')}>Reload</button>
              <button type="button" onClick={() => onResolve('keep-mine')}>Keep mine</button>
            </>
          )}
          {status === 'error' && (
            <>
              <span>{detail ?? 'Could not save'}</span>
              <button type="button" onClick={onSignIn}>Sign in again</button>
            </>
          )}
        </div>
      )}
      {onSignOut && (
        <button type="button" className="log-out" onClick={onSignOut}>
          Log out
        </button>
      )}
    </header>
  );
}

export function AppShell({
  sync,
  statusStore,
  signIn,
  yearScreen: YearScreen,
  clientId = 'configured',
  startSignedIn = false,
  signOut,
}: {
  sync: Sync;
  statusStore: StatusStore;
  signIn: () => Promise<void>;
  yearScreen: ComponentType;
  clientId?: string;
  startSignedIn?: boolean;
  signOut?: () => void;
}) {
  const [screen, setScreen] = useState<Screen>({ kind: startSignedIn ? 'picker' : 'signin' });
  const [error, setError] = useState('');
  const { status, detail } = useStatus(statusStore);
  const listYears = useCallback(() => sync.listYears(), [sync]);

  async function open(fileId: string) {
    setError('');
    try {
      setScreen({ kind: 'year', plan: await sync.openYear(fileId) });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function create(plan: Plan) {
    setError('');
    try {
      if ((await sync.listYears()).some((y) => y.yearLabel === plan.yearLabel)) {
        setError(`You already have a ${plan.yearLabel} year — open it from the list instead.`);
        return;
      }
      await sync.createYear(plan);
      setScreen({ kind: 'year', plan });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function importYear(plan: Plan) {
    setError('');
    try {
      const existing = (await sync.listYears()).find((y) => y.yearLabel === plan.yearLabel);
      if (!existing) {
        await sync.createYear(plan);
      } else {
        const next = plan.outcomes.length ? plan : { ...plan, outcomes: (await sync.readYear(existing.fileId)).outcomes };
        await sync.replaceYear(existing.fileId, next);
        plan = next;
      }
      setScreen({ kind: 'year', plan });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function resolve(choice: 'reload' | 'keep-mine') {
    setError('');
    try {
      const reloaded = await sync.resolveConflict(choice);
      if (reloaded) setScreen({ kind: 'year', plan: reloaded });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function newYear(kind: 'new' | 'import') {
    let sources: { yearLabel: string; fileId: string }[] = [];
    try {
      sources = await sync.listYears();
    } catch {
      /* offer defaults only */
    }
    setScreen({ kind, sources });
  }

  async function reSignIn() {
    try {
      await signIn();
      await sync.flush();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="app">
      <Header
        yearLabel={screen.kind === 'year' ? screen.plan.yearLabel : undefined}
        store={statusStore}
        onResolve={resolve}
        onSignIn={reSignIn}
        onYears={() => setScreen({ kind: 'picker' })}
        onSignOut={
          signOut && screen.kind !== 'signin'
            ? async () => {
                await sync.flush().catch(() => undefined);
                signOut();
                setScreen({ kind: 'signin' });
              }
            : undefined
        }
      />
      {error && <p className="error" role="alert">{error}</p>}
      {screen.kind === 'signin' && (
        <SignIn
          clientId={clientId}
          onSignIn={async () => {
            await signIn();
            setScreen({ kind: 'picker' });
          }}
        />
      )}
      {screen.kind === 'picker' && <YearPicker listYears={listYears} onOpen={open} onNew={() => void newYear('new')} onImport={() => void newYear('import')} />}
      {screen.kind === 'import' && (
        <ImportYearDialog
          onCreate={importYear}
          existing={screen.sources.map((y) => y.yearLabel)}
          onCancel={() => setScreen({ kind: 'picker' })}
          sources={screen.sources.map((y) => ({ yearLabel: y.yearLabel, load: () => sync.readYear(y.fileId) }))}
        />
      )}
      {screen.kind === 'new' && (
        <NewYearDialog
          onCreate={create}
          onCancel={() => setScreen({ kind: 'picker' })}
          sources={screen.sources.map((y) => ({ yearLabel: y.yearLabel, load: () => sync.readYear(y.fileId) }))}
        />
      )}
      {screen.kind === 'year' && (
        <PlanProvider initialPlan={screen.plan} sync={sync} status={status} statusDetail={detail}>
          <YearScreen />
        </PlanProvider>
      )}
    </div>
  );
}


export default function App() {
  const e2e = import.meta.env.MODE === 'test-e2e';
  const { store, sync } = useMemo(() => {
    const store = createStatusStore();
    const deps = e2e
      ? { drive: createMemoryDrive(), auth: { getToken: async () => 'e2e', invalidateToken: () => {} } }
      : { drive, auth: { getToken, invalidateToken } };
    const sync = createSync({ ...deps, cache: { cachePut, cacheGet }, now: () => new Date() }, store.set);
    if (GOOGLE_CLIENT_ID && !e2e) initAuth(GOOGLE_CLIENT_ID);
    return { store, sync };
  }, [e2e]);

  useEffect(() => {
    if (e2e) return;
    // Renew the hourly Google token on the teacher's next click, then send anything waiting.
    const onGesture = () => {
      const p = refreshOnGesture();
      if (p) void p.then(() => sync.flush()).catch(() => undefined);
    };
    document.addEventListener('pointerdown', onGesture, true);
    document.addEventListener('keydown', onGesture, true);
    return () => {
      document.removeEventListener('pointerdown', onGesture, true);
      document.removeEventListener('keydown', onGesture, true);
    };
  }, [e2e, sync]);

  const signIn = useCallback(async () => {
    if (e2e) return;
    try {
      await getToken({ interactive: true });
    } catch (e) {
      if (e instanceof AuthError) throw new Error(`${e.code}: ${e.message}`);
      throw e;
    }
  }, [e2e]);

  return (
    <AppShell
      sync={sync}
      statusStore={store}
      signIn={signIn}
      yearScreen={YearScreen}
      clientId={e2e ? 'e2e' : GOOGLE_CLIENT_ID}
      startSignedIn={!e2e && hasSession()}
      signOut={e2e ? undefined : signOut}
    />
  );
}
