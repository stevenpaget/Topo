import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppShell } from '../../src/ui/App';
import { createStatusStore } from '../../src/ui/statusStore';
import { usePlan } from '../../src/ui/PlanContext';
import type { Plan } from '../../src/model/types';
import fixture from '../fixtures/plan-v1.json';

const plan = () => structuredClone(fixture) as Plan;

function fakeSync() {
  return {
    listYears: vi.fn(async () => [{ yearLabel: '2026-27', fileId: 'f1' }]),
    createYear: vi.fn(async () => {}),
    openYear: vi.fn(async () => plan()),
    readYear: vi.fn(async () => plan()),
    replaceYear: vi.fn(async () => {}),
    scheduleSave: vi.fn(),
    flush: vi.fn(async () => {}),
    resolveConflict: vi.fn(async (): Promise<Plan | void> => ({ ...plan(), id: 'reloaded' })),
  };
}

function Probe() {
  const { plan, dispatch } = usePlan();
  return (
    <button type="button" onClick={() => dispatch({ type: 'unit/update', id: 'u-ratios', patch: { name: 'Proportions' } })}>
      probe:{plan.id}:{plan.units[0].name}
    </button>
  );
}

async function openYear(sync = fakeSync(), store = createStatusStore()) {
  render(<AppShell sync={sync} statusStore={store} signIn={async () => {}} yearScreen={() => <Probe />} />);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Open 2026-27' }));
  await screen.findByText(/probe:/);
  return { sync, store };
}

test('sign in, pick a year, see the year screen with header', async () => {
  const { sync } = await openYear();
  expect(sync.openYear).toHaveBeenCalledWith('f1');
  expect(screen.getByText('2026-27')).toBeInTheDocument();
  expect(screen.getByText('All changes saved')).toBeInTheDocument();
});

test('dispatch updates the plan and schedules a save', async () => {
  const { sync } = await openYear();
  await userEvent.click(screen.getByText(/probe:/));
  expect(screen.getByText('probe:plan-1:Proportions')).toBeInTheDocument();
  expect(sync.scheduleSave).toHaveBeenCalledTimes(1);
  expect(sync.scheduleSave.mock.calls[0][0].units[0].name).toBe('Proportions');
});

test('status messages', async () => {
  const { store } = await openYear();
  act(() => store.set('saving'));
  expect(screen.getByText('Saving…')).toBeInTheDocument();
  act(() => store.set('unsaved-retrying'));
  expect(screen.getByText('Not saved — retrying')).toBeInTheDocument();
  act(() => store.set('error', 'Sign in again'));
  expect(screen.getByText('Sign in again', { selector: 'span' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sign in again' })).toBeInTheDocument();
});

test('conflict offers reload and keep mine', async () => {
  const { store, sync } = await openYear();
  act(() => store.set('conflict'));
  expect(screen.getByText('Changed elsewhere — choose:')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
  expect(sync.resolveConflict).toHaveBeenCalledWith('reload');
  expect(await screen.findByText(/probe:reloaded/)).toBeInTheDocument();
});

test('new year creates and opens it', async () => {
  const sync = fakeSync();
  sync.listYears.mockResolvedValue([]);
  render(<AppShell sync={sync} statusStore={createStatusStore()} signIn={async () => {}} yearScreen={() => <Probe />} />);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  await userEvent.click(await screen.findByRole('button', { name: 'New year' }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});

test('sign-in failure shows the error', async () => {
  const sync = fakeSync();
  render(<AppShell sync={sync} statusStore={createStatusStore()} signIn={async () => { throw new Error('admin_policy_enforced: Blocked'); }} yearScreen={() => <Probe />} />);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  expect(await screen.findByText(/admin_policy_enforced/)).toBeInTheDocument();
});

test('creating a year that already exists is refused (review #4)', async () => {
  const sync = fakeSync();
  render(<AppShell sync={sync} statusStore={createStatusStore()} signIn={async () => {}} yearScreen={() => <Probe />} />);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  await userEvent.click(await screen.findByRole('button', { name: 'New year' }));
  fireEvent.change(screen.getByLabelText('First Monday'), { target: { value: '2026-08-31' } });
  fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2027-06-30' } });
  await userEvent.click(screen.getByRole('button', { name: 'Create year' }));
  expect(await screen.findByText(/already have a 2026-27 year/)).toBeInTheDocument();
  expect(sync.createYear).not.toHaveBeenCalled();
});

test('a failed conflict resolution shows the error (review #5)', async () => {
  const sync = fakeSync();
  sync.resolveConflict.mockRejectedValueOnce(new Error('Failed to fetch'));
  const store = createStatusStore();
  await openYear(sync, store);
  act(() => store.set('conflict'));
  await userEvent.click(screen.getByRole('button', { name: 'Keep mine' }));
  expect(await screen.findByText(/Failed to fetch/)).toBeInTheDocument();
});

test('starts at the year list when already signed in', async () => {
  render(<AppShell sync={fakeSync()} statusStore={createStatusStore()} signIn={async () => {}} yearScreen={() => <Probe />} startSignedIn />);
  expect(await screen.findByRole('button', { name: 'Open 2026-27' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Sign in with Google' })).toBeNull();
});

test('Log out returns to the sign-in screen', async () => {
  const signOut = vi.fn();
  render(<AppShell sync={fakeSync()} statusStore={createStatusStore()} signIn={async () => {}} signOut={signOut} yearScreen={() => <Probe />} startSignedIn />);
  await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));
  expect(signOut).toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeTruthy();
});

test('Import year opens the import screen from the year list', async () => {
  render(<AppShell sync={fakeSync()} statusStore={createStatusStore()} signIn={async () => {}} yearScreen={() => <Probe />} startSignedIn />);
  await userEvent.click(await screen.findByRole('button', { name: 'Import year' }));
  expect(await screen.findByLabelText('Year text')).toBeInTheDocument();
});

test('importing a year that exists replaces it, keeping its outcomes', async () => {
  const sync = fakeSync();
  (sync as any).replaceYear = vi.fn(async () => {});
  render(<AppShell sync={sync} statusStore={createStatusStore()} signIn={async () => {}} yearScreen={() => <Probe />} startSignedIn />);
  await userEvent.click(await screen.findByRole('button', { name: 'Import year' }));
  fireEvent.change(await screen.findByLabelText('Year text'), { target: { value: 'First Monday: 2026-08-31\nLast day: 2027-06-24\n\n## Science\nStructures · wk 1–4\n' } });
  await userEvent.click(screen.getByRole('button', { name: 'Replace 2026-27' }));
  const [fileId, replaced] = (sync as any).replaceYear.mock.calls[0];
  expect(fileId).toBe('f1');
  expect(replaced.units.map((u: any) => u.name)).toEqual(['Structures']);
  expect(replaced.outcomes).toEqual(plan().outcomes);
  expect(sync.createYear).not.toHaveBeenCalled();
  expect(await screen.findByText(/probe:/)).toBeInTheDocument();
});
