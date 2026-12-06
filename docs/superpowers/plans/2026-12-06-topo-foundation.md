# Topo Foundation Implementation Plan (Plan 1 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deployed web app where the teacher signs in with Google, creates a school year, and plans it on a week-by-week timeline (units, lessons, events, theme spans) that saves to their Drive.

**Architecture:** Static single-page app (Vite + React + TypeScript) hosted on GitHub Pages. All data logic (model, scheduling, migrations) is pure TypeScript under `src/model/`, tested without a browser. Storage talks directly from the browser to Google Drive with a `drive.file` token from Google Identity Services, with an IndexedDB cache.

**Tech Stack:** Vite 6, React 18, TypeScript 5 (strict), Vitest + @testing-library/react + jsdom, idb-keyval, Google Identity Services (script tag), Drive REST v3 via `fetch`. No state library: `useReducer` + context.

**Spec:** `docs/superpowers/specs/2026-12-06-topo-design.md`

**Later plans (not this one):** Plan 2 — curriculum store, browser, global search, theme panel content, prompts, flags UI, collections. Plan 3 — importers (outcome catalogue, master schedule, Mathspace tracker, assignment paste), year rollover, CSV/XLSX export.

## Global Constraints

- British/Canadian spelling in all UI text (colour, centre, program).
- Smallest time unit is the week. No periods, no times of day.
- Only a unit/event/theme **name** is required; every other field is optional and has an empty default. Blank name saves as `Untitled unit` / `Untitled event` / `Untitled theme`.
- No workload indicators (no heavy/light/over colouring or warnings). No blocking or warning on unit–event overlap.
- Google scope is exactly `https://www.googleapis.com/auth/drive.file`. No client secret. No server.
- Drive layout: folder `Topo`; year file `Topo – <yearLabel>.json` (en dash, e.g. `Topo – 2027-28.json`); backups in `Topo/backups/` named `Topo – <yearLabel> – <YYYY-MM-DD>.json`; keep newest 30 backups per year.
- Subject colours (accent / fill / text): Math `#1D9E75 #E1F5EE #085041`; Science `#639922 #EAF3DE #27500A`; Social Studies `#BA7517 #FAEEDA #633806`; Language Arts `#7F77DD #EEEDFE #3C3489`; Peaks/Outdoor Ed/PE `#D85A30 #FAECE7 #712B13`; other `#5F5E5A #F1EFE8 #2C2C2A`.
- Theme layers render as a diagonal-stripe overlay in blue-grey, alternating `#C9D8EE` and `#E3EAF6`, at 35% opacity, so they never read as a subject colour.
- Repository is public: no real school files, names, initials or email addresses in code, fixtures or commits.
- Desktop browser is the target; must remain usable on a tablet-width screen (≥ 768 px).

## Review Focus

1. **Sign-in token expires mid-session (≈1 h).** A save that gets HTTP 401 must silently request a new token and retry once; edits are never lost. → test in Task 6.
2. **Network drops during a save.** Edits stay in IndexedDB, status shows "Not saved — retrying", and the next save succeeds without user action. → test in Task 6.
3. **Same year open in two tabs/devices.** Save must detect the Drive file changed since load and refuse to overwrite silently. → test in Task 6.
4. **A week turned into a break under existing units.** Flowing units re-lay so no unit starts on a break and lengths still count teaching weeks; pinned units stay. → test in Task 3.
5. **A unit pushed past the last week.** It is kept with `start >= weeks.length` and shown in a "Beyond June" area, never dropped. → tests in Task 3 and Task 9.

---

## File Structure

```
index.html
package.json  vite.config.ts  tsconfig.json  .gitignore
.github/workflows/ci.yml            test + build on push
.github/workflows/deploy.yml        build + deploy to GitHub Pages (main only)
src/config.ts                       GOOGLE_CLIENT_ID, SCOPE, folder/file name helpers
src/main.tsx
src/model/types.ts                  all data types
src/model/ids.ts                    newId()
src/model/defaults.ts               default subjects, themes, newPlan()
src/model/weeks.ts                  week building + teaching-week arithmetic
src/model/schedule.ts               move/resize/remove with push/close rules
src/model/actions.ts                PlanAction union + planReducer
src/model/migrate.ts                schema versioning
src/storage/googleAuth.ts           GIS token client wrapper
src/storage/drive.ts                Drive REST calls
src/storage/cache.ts                IndexedDB cache
src/storage/sync.ts                 load/save/autosave/backups/conflict
src/ui/PlanContext.tsx              reducer + sync wiring
src/ui/App.tsx  SignIn.tsx  YearPicker.tsx  NewYearDialog.tsx
src/ui/YearView.tsx  yearGeometry.ts  WeekView.tsx
src/ui/UnitPanel.tsx  EventPanel.tsx  ThemeSpanPanel.tsx  ChoicePopover.tsx
src/ui/styles.css
tests/model/*.test.ts  tests/storage/*.test.ts  tests/ui/*.test.tsx
tests/fixtures/plan-v1.json         synthetic plan (no real data)
```

---

### Task 1: Scaffold, CI, and repository clean-up gate

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.gitignore`, `src/main.tsx`, `src/ui/App.tsx`, `src/config.ts`, `.github/workflows/ci.yml`, `tests/smoke.test.tsx`

**Interfaces:**
- Produces: `src/config.ts` exports
  - `GOOGLE_CLIENT_ID: string` (read from `import.meta.env.VITE_GOOGLE_CLIENT_ID`, empty string if unset)
  - `DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'`
  - `APP_FOLDER = 'Topo'`, `BACKUP_FOLDER = 'backups'`, `MAX_BACKUPS = 30`
  - `yearFileName(yearLabel: string): string` → `Topo – ${yearLabel}.json`
  - `backupFileName(yearLabel: string, dateISO: string): string` → `Topo – ${yearLabel} – ${dateISO}.json`
- Scripts: `npm test` (vitest run), `npm run build` (tsc --noEmit && vite build), `npm run dev`.
- `vite.config.ts`: `base: '/topo/'` (GitHub Pages project path), Vitest `environment: 'jsdom'`.

- [ ] **Step 1: Write the failing test** `tests/smoke.test.tsx`

```tsx
import { render, screen } from '@testing-library/react';
import App from '../src/ui/App';
import { yearFileName, backupFileName } from '../src/config';

test('app renders title', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Topo' })).toBeInTheDocument();
});
test('file names use en dash', () => {
  expect(yearFileName('2027-28')).toBe('Topo – 2027-28.json');
  expect(backupFileName('2027-28', '2027-09-14')).toBe('Topo – 2027-28 – 2027-09-14.json');
});
```

- [ ] **Step 2: Scaffold** with `npm create vite@latest . -- --template react-ts`, add dev deps `vitest @testing-library/react @testing-library/jest-dom jsdom`, dep `idb-keyval`. Run `npm test` → FAIL (App has no heading / config missing).
- [ ] **Step 3: Implement** `App` rendering `<h1>Topo</h1>` and `src/config.ts` as above.
- [ ] **Step 4:** `npm test && npm run build` → PASS, build succeeds.
- [ ] **Step 5:** `ci.yml`: on push/PR, Node 20, `npm ci && npm test && npm run build`.
- [ ] **Step 6: Commit** `chore: scaffold Topo app with tests and CI`.

---

### Task 2: Sign-in spike and deploy — HUMAN GATE

Purpose (spec §8.1): prove the school Google account allows Topo before anything else depends on it.

**Files:**
- Create: `src/storage/googleAuth.ts`, `src/storage/drive.ts` (first two functions only), `src/ui/SignIn.tsx`, `.github/workflows/deploy.yml`, `tests/storage/drive.test.ts`
- Modify: `src/ui/App.tsx`

**Interfaces:**
- Produces `googleAuth.ts`:
  - `initAuth(clientId: string): void` — loads `https://accounts.google.com/gsi/client` once, creates a token client with `DRIVE_SCOPE`.
  - `getToken(opts?: { interactive?: boolean }): Promise<string>` — returns cached token if > 60 s from expiry; else requests one (`prompt: ''` when not interactive, `'consent'` first time). Rejects with `AuthError` if the user cancels or the domain blocks the app (surface Google's `error` / `error_description`).
  - `invalidateToken(): void`
  - `class AuthError extends Error { code: string }`
- Produces `drive.ts` (all take a `token: string` first argument and use `fetch`):
  - `findOrCreateFolder(token, name: string, parentId?: string): Promise<string>` — query `mimeType='application/vnd.google-apps.folder' and name='<name>' and trashed=false` (+ `'<parentId>' in parents`); create if absent.
  - `createJsonFile(token, folderId: string, name: string, data: unknown): Promise<DriveFileMeta>` — multipart upload to `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,version,modifiedTime`.
  - `type DriveFileMeta = { id: string; name: string; version: string; modifiedTime: string }`
  - `class DriveError extends Error { status: number }` — thrown for any non-2xx.

- [ ] **Step 1: Write failing tests** `tests/storage/drive.test.ts` with a mocked global `fetch`:
  - `findOrCreateFolder returns existing id`: list response `{ files: [{ id: 'f1' }] }` → `'f1'`, no POST made.
  - `findOrCreateFolder creates when missing`: list `{ files: [] }`, POST returns `{ id: 'f2' }` → `'f2'`; POST body has `mimeType: 'application/vnd.google-apps.folder'`.
  - `createJsonFile sends multipart with name and parent`: request body contains `"name":"Topo – sign-in test.json"` and `"parents":["f1"]`; returns parsed meta.
  - `non-2xx throws DriveError with status`: 403 → `DriveError` with `status === 403`.
  - Every request has header `Authorization: Bearer tok`.
- [ ] **Step 2:** `npx vitest run tests/storage/drive.test.ts` → FAIL.
- [ ] **Step 3: Implement** the two Drive functions and `googleAuth.ts`.
- [ ] **Step 4:** Run tests → PASS.
- [ ] **Step 5: Implement `SignIn.tsx`:** button "Sign in with Google"; on success calls `findOrCreateFolder(token, 'Topo')` then `createJsonFile(token, folderId, 'Topo – sign-in test.json', { ok: true, at: new Date().toISOString() })` and shows "Signed in. Test file created in your Drive folder ‘Topo’." On `AuthError`/`DriveError` shows the error code and description verbatim plus: "If this says the app is blocked by your organisation, your school's Google admin restricts outside apps." If `GOOGLE_CLIENT_ID` is empty, show "Google client ID not configured" instead of the button.
- [ ] **Step 6: `deploy.yml`:** on push to `main`: `npm ci && npm test && npm run build` with `VITE_GOOGLE_CLIENT_ID: ${{ vars.GOOGLE_CLIENT_ID }}`, then `actions/upload-pages-artifact` (`dist`) and `actions/deploy-pages`. Permissions `pages: write, id-token: write`.
- [ ] **Step 7: Commit** `feat: Google sign-in spike and Pages deploy workflow`; push to the session branch.
- [ ] **Step 8: HUMAN GATE — stop and hand over.** These need the teacher's explicit go-ahead or action; do not do any of them unasked:
  1. **History clean-up (agent, with permission):** the first commit on `claude/awesome-cray-cj1w6h` contains colleague initials and the school name. Create `main` as a single squashed commit of the current tree (`git checkout --orphan main && git add -A && git commit`), push `main` — **requires permission to push to `main`**. Then delete the remote session branch — **requires permission** — and continue work on a fresh branch from `main`.
  2. **Teacher:** make the repo public (GitHub → Settings → General → Change visibility); enable Pages with source "GitHub Actions" (Settings → Pages).
  3. **Teacher:** in Google Cloud Console (signed in with the school account): create project "Topo", configure the OAuth consent screen (type **Internal** if offered — this avoids verification for school users; otherwise External/testing with the teacher added as a test user), enable the Google Drive API, create an OAuth client ID (Web application) with authorised JavaScript origin `https://stevenpaget.github.io`. Give the client ID (not secret) to the agent.
  4. **Agent:** set repository variable `GOOGLE_CLIENT_ID` via `gh api -X POST repos/stevenpaget/topo/actions/variables -f name=GOOGLE_CLIENT_ID -f value=<id>`; re-run deploy.
  5. **Teacher:** open `https://stevenpaget.github.io/topo/`, sign in, confirm `Topo – sign-in test.json` appears in Drive.
  - **If sign-in is blocked:** stop the plan and report the exact error. Fallback per spec: personal Gmail (repeat step 3 on that account) or ask school IT to allow the client ID.

---

### Task 3: Data model, weeks, and teaching-week arithmetic

**Files:**
- Create: `src/model/types.ts`, `src/model/ids.ts`, `src/model/defaults.ts`, `src/model/weeks.ts`, `tests/model/weeks.test.ts`, `tests/model/defaults.test.ts`

**Interfaces:**
- Produces `types.ts` (schema version 1):

```ts
export const SCHEMA_VERSION = 1;
export interface Plan {
  schemaVersion: number; id: string; yearLabel: string;      // e.g. '2027-28'
  weeks: Week[]; subjects: Subject[]; units: Unit[];
  events: TopoEvent[]; themes: Theme[]; flags: Flag[];
}
export interface Week { mondayISO: string; label: string; isBreak: boolean; note: string }
export interface Subject { id: string; name: string; accent: string; fill: string; text: string }
export interface Link { label: string; url: string }
export interface Unit {
  id: string; name: string; subjectIds: string[];            // >1 = integrated
  start: number; length: number;                            // start = week index; length = teaching weeks (>=1)
  pinned: boolean; subheadings: string[]; notes: string; links: Link[];
  outcomeCodes: string[]; prompt: string; flagIds: string[];
  lessons: Lesson[]; themeNotes: Record<string, string>;     // key = theme id
}
export interface Lesson {
  id: string; title: string; weekOffset: number | null;      // teaching weeks from unit start; null = unscheduled
  outcomeCodes: string[]; prompt: string; notes: string; done: boolean;
}
export type EventType = 'capstone' | 'trip' | 'non-instructional' | 'school';
export interface TopoEvent {
  id: string; name: string; type: EventType; start: number; end: number; // inclusive week indices; always pinned
  datesText: string; notes: string; links: Link[]; unitIds: string[]; flagIds: string[];
}
export interface Theme {
  id: string; name: string; start: number; end: number;      // inclusive week indices; pinned
  description: string; journalPrompts: string[]; reflectionTools: string[];
  capstoneEventId: string | null; notes: string;
}
export interface Flag { id: string; label: string; colour: string }
```

- Produces `ids.ts`: `newId(): string` (`crypto.randomUUID()`).
- Produces `weeks.ts`:
  - `buildWeeks(firstMondayISO: string, lastDayISO: string): Week[]` — one week per Monday up to and including the week containing `lastDayISO`; label `"<Mon d>–<Fri d>"` in `en-CA` short month, omitting the second month when the same (`'Sep 7–11'`, `'Aug 31–Sep 4'`); `isBreak: false`, `note: ''`. Throws if first date is not a Monday.
  - `yearLabelFor(firstMondayISO: string): string` — start year and two-digit end year: `'2027-08-30'` → `'2027-28'`.
  - `isTeaching(weeks: Week[], i: number): boolean` — true for indices ≥ `weeks.length` (beyond the year counts as teaching) and for non-break weeks.
  - `snapToTeaching(weeks: Week[], i: number): number` — smallest `j >= i` with `isTeaching`.
  - `addTeachingWeeks(weeks: Week[], i: number, n: number): number` — move `n` teaching weeks from teaching week `i` (negative `n` moves back; never below the first teaching week, 0-floor).
  - `unitEnd(weeks: Week[], start: number, length: number): number` — inclusive index of the last teaching week = `addTeachingWeeks(weeks, start, length - 1)`.
  - `weekOfLesson(weeks: Week[], unit: Unit, lesson: Lesson): number | null` — `addTeachingWeeks(weeks, unit.start, lesson.weekOffset)` or null.
- Produces `defaults.ts`:
  - `defaultSubjects(): Subject[]` in this order with these colours: Math 7 (Math), Math 8 (Math), Science, Social Studies, Language Arts, PE (Peaks), Wellness (other), Peaks / Outdoor Ed (Peaks), Career Ed (other).
  - `R2_THEMES: readonly string[]` = `['Sense of Belonging','Supporting Adaptability','Positive Identity','Fostering Resourcefulness','Trust & Social Skills','Promoting Optimism & Hope','Celebrating Success']`
  - `newPlan(firstMondayISO: string, lastDayISO: string): Plan` — weeks from `buildWeeks`, default subjects, no units/events/flags, and the seven R2 themes laid end to end as 5 *teaching* weeks each from the first week (last theme truncated at the final week; themes that would start beyond the year are omitted).
  - `layThemes(weeks: Week[]): Theme[]` — the R2 layout used by `newPlan`, exported for reuse when breaks are set at creation.
  - `newUnit(partial: Partial<Unit> & { subjectIds: string[]; start: number }): Unit`, `newEvent(partial: Partial<TopoEvent> & { start: number }): TopoEvent`, `newLesson(partial?: Partial<Lesson>): Lesson` — fill every optional field with its empty default; blank/whitespace name → `'Untitled unit'` / `'Untitled event'`; unit `length` default 1, `pinned` false; event `end` default = `start`, type default `'school'`.

- [ ] **Step 1: Write failing tests** `tests/model/weeks.test.ts`:

```ts
const w = buildWeeks('2026-08-31', '2026-09-18');
expect(w.map(x => x.label)).toEqual(['Aug 31–Sep 4', 'Sep 7–11', 'Sep 14–18']);
expect(() => buildWeeks('2026-09-01', '2026-09-18')).toThrow();
expect(yearLabelFor('2027-08-30')).toBe('2027-28');

// 6 weeks, index 2 is a break
const weeks = buildWeeks('2026-08-31', '2026-10-09'); weeks[2].isBreak = true;
expect(unitEnd(weeks, 1, 3)).toBe(4);            // spec §7.2: weeks 1, 3, 4 — break week 2 not counted
expect(addTeachingWeeks(weeks, 1, 1)).toBe(3);
expect(addTeachingWeeks(weeks, 3, -1)).toBe(1);
expect(addTeachingWeeks(weeks, 0, -5)).toBe(0);
expect(snapToTeaching(weeks, 2)).toBe(3);
expect(isTeaching(weeks, 99)).toBe(true);        // beyond the year
expect(unitEnd(weeks, 5, 3)).toBe(7);            // runs past the last week (index 5)
```
  and `tests/model/defaults.test.ts`: `newPlan('2027-08-30','2028-06-30')` has `yearLabel '2027-28'`, 9 subjects in the order above, Math 7 accent `#1D9E75`, 7 themes, theme 0 `{start:0,end:4}`, theme 1 `{start:5,end:9}`; with weeks 3 marked break before laying themes (use a helper `layThemes(weeks)` exported from defaults) theme 0 ends at 5; `newUnit({subjectIds:['s'], start:0, name:'  '}).name === 'Untitled unit'`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement** the four files. Use UTC date arithmetic (`Date.UTC`) to avoid time-zone drift.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(model): plan types, defaults and teaching-week arithmetic`.

---

### Task 4: Scheduling rules

Implements spec §7.2. All functions are pure: `(plan, …) => Plan`.

**Files:**
- Create: `src/model/schedule.ts`, `tests/model/schedule.test.ts`

**Interfaces:**
- Consumes: `Plan`, `Unit` (Task 3), `addTeachingWeeks`, `unitEnd`, `snapToTeaching`.
- Produces:
  - `type ShiftMode = 'push' | 'only'` (move/resize) and `type GapMode = 'close' | 'leave'` (shorten/delete).
  - `laneUnits(plan: Plan, subjectId: string): Unit[]` — units whose `subjectIds` include it, sorted by `start` then name.
  - `affectedByShift(plan: Plan, unitId: string, newStart: number, newLength: number): string[]` — ids of flowing units that `push`/`close` would move (used by the UI to decide whether to ask). Empty array → no question needed.
  - `moveUnit(plan: Plan, unitId: string, newStart: number, mode: ShiftMode): Plan`
  - `resizeUnit(plan: Plan, unitId: string, newLength: number, mode: ShiftMode | GapMode): Plan` — lengthening takes `push|only`; shortening takes `close|leave`.
  - `removeUnit(plan: Plan, unitId: string, mode: GapMode): Plan`
  - `relayout(plan: Plan): Plan` — after week changes (break toggled): snap every flowing unit's start to a teaching week, then resolve overlaps in each lane in order (same rule as push). Pinned units untouched.

**Rules (the algorithm the tests pin):**
1. `newStart` is snapped with `snapToTeaching`. Moving a pinned unit by hand is allowed; it stays pinned. The unit the teacher moved/resized is placed exactly where asked and is never relocated by rule 4.
2. Let `delta` = change in the moved unit's **end**, in teaching weeks (positive = later). For `removeUnit`, `delta = -length`. For `push`/`close`: every flowing unit in every lane the moved unit belongs to, whose original `start` > moved unit's original `start`, shifts by `delta` teaching weeks (`addTeachingWeeks`).
3. Integrated propagation: a shifted unit that is itself integrated also shifts later flowing units in its other lanes, by the same `delta`; each unit shifts at most once per operation.
4. Then, in each affected lane in start order, resolve collisions: a flowing unit overlapping a **pinned unit** or the previous flowing unit starts at the next teaching week after it. Overlap with events is ignored.
5. `only`/`leave`: no other unit changes. Overlap is permitted.
6. Units may end up with `start >= plan.weeks.length` (beyond the year); they are never removed or clamped.

- [ ] **Step 1: Write failing tests** `tests/model/schedule.test.ts`, using a helper that builds a 12-week plan with lane `math` and lane `sci`:
  - `push moves later flowing units by the same amount`: math A(0,2) B(2,2) C(5,2); `resizeUnit(A, 3, 'push')` → B.start 3, C.start 6.
  - `only leaves others`: same, `'only'` → B.start 2, C.start 5, A.length 3.
  - `push skips a pinned unit`: A(0,2) C(2,1) P(pinned,4,2) B(6,2); `resizeUnit(A, 4, 'push')` (delta +2) → C 2→4 overlaps P(4–5) → C.start 6; B 6→8, no collision → 8. P unchanged.
  - `break weeks are skipped when pushing`: week 4 is a break; A(0,2) B(2,2); `resizeUnit(A,3,'push')` → B.start 3, `unitEnd(B)` = 5.
  - `close the gap on shorten`: A(0,3) B(3,2); `resizeUnit(A,1,'close')` → B.start 1.
  - `remove with close`: A(0,3) B(3,2); `removeUnit(A,'close')` → B.start 0; A gone.
  - `integrated unit pushes both lanes`: I(subjects math+sci, 2,2), math M(4,1), sci S(4,1); `moveUnit(I, 3, 'push')` → M.start 5, S.start 5.
  - `propagation through an integrated unit`: math A(0,2), integrated J(math+sci,2,2), sci K(4,1); `resizeUnit(A,3,'push')` → J.start 3, K.start 5.
  - `pushed past the year is kept`: 12 weeks; A(0,2) B(10,2); `resizeUnit(A,4,'push')` → B.start 12; `plan.units.length` unchanged.
  - `events never move and are ignored for collisions`: event E(3,3); push A into it → E unchanged; B may overlap E.
  - `affectedByShift`: returns `['B','C']` for the first case, `[]` when A is the last unit in its lane.
  - `relayout after a new break`: A(0,2) B(2,2); mark week 1 break; `relayout` → A end 2, B.start 3. A pinned unit P in the `sci` lane at start 1 stays at 1 even though week 1 is a break.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement** per the rules above.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(model): hybrid scheduling rules`.

---

### Task 5: Actions, reducer, and migrations

**Files:**
- Create: `src/model/actions.ts`, `src/model/migrate.ts`, `tests/model/actions.test.ts`, `tests/model/migrate.test.ts`, `tests/fixtures/plan-v1.json` (synthetic: 6 weeks, 2 subjects, 2 units, 1 event, 1 theme)

**Interfaces:**
- Consumes: Tasks 3–4.
- Produces `actions.ts`:

```ts
export type PlanAction =
  | { type: 'unit/add'; unit: Unit }
  | { type: 'unit/update'; id: string; patch: Partial<Omit<Unit, 'id' | 'start' | 'length'>> }
  | { type: 'unit/move'; id: string; start: number; mode: ShiftMode }
  | { type: 'unit/resize'; id: string; length: number; mode: ShiftMode | GapMode }
  | { type: 'unit/remove'; id: string; mode: GapMode }
  | { type: 'lesson/add'; unitId: string; lesson: Lesson }
  | { type: 'lesson/update'; unitId: string; id: string; patch: Partial<Omit<Lesson, 'id'>> }
  | { type: 'lesson/remove'; unitId: string; id: string }
  | { type: 'event/add'; event: TopoEvent } | { type: 'event/update'; id: string; patch: Partial<Omit<TopoEvent, 'id'>> } | { type: 'event/remove'; id: string }
  | { type: 'theme/add'; theme: Theme } | { type: 'theme/update'; id: string; patch: Partial<Omit<Theme, 'id'>> } | { type: 'theme/remove'; id: string }
  | { type: 'week/update'; index: number; patch: Partial<Pick<Week, 'note' | 'isBreak'>> }
  | { type: 'subject/update'; id: string; patch: Partial<Omit<Subject, 'id'>> }
  | { type: 'plan/replace'; plan: Plan };
export function planReducer(plan: Plan, action: PlanAction): Plan;
```
  - `unit/update` with a blank `name` stores `'Untitled unit'` (same for event/theme).
  - `week/update` that changes `isBreak` runs `relayout`.
  - `theme/remove` also deletes that key from every unit's `themeNotes`; `event/remove` clears it from themes' `capstoneEventId`.
  - Event `end < start` in an update is corrected to `end = start`.
- Produces `migrate.ts`:
  - `migrate(raw: unknown): { plan: Plan; migrated: boolean }` — validates shape; `schemaVersion` missing → throws `MigrationError('Not a Topo file')`; `schemaVersion > SCHEMA_VERSION` → throws `MigrationError('Made by a newer version of Topo — refresh the page')`; equal → `{ plan, migrated: false }` with missing optional fields filled from defaults (forward-compatible tolerance). A `migrations: Record<number, (p: any) => any>` table (empty for v1) is applied for older versions, `migrated: true`.
  - `class MigrationError extends Error`.

- [ ] **Step 1: Write failing tests:**
  - actions: `unit/add` then `unit/move` with `'push'` matches `moveUnit` result; blank-name update → `'Untitled unit'`; `week/update {isBreak:true}` triggers relayout (B shifts); `theme/remove` strips `themeNotes`; event update with `end: 1, start: 3` → `end 3`; reducer returns a new object (input not mutated — `Object.freeze` the input deeply in the test).
  - migrate: fixture → `migrated false`, equals fixture; fixture minus `flags` and minus a unit's `links` → filled with `[]`; `{}` → MigrationError 'Not a Topo file'; `schemaVersion: 2` → MigrationError mentioning 'newer version'.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(model): reducer and schema migration`.

---

### Task 6: Drive storage, cache, and sync

**Files:**
- Modify: `src/storage/drive.ts`
- Create: `src/storage/cache.ts`, `src/storage/sync.ts`, `tests/storage/drive.test.ts` (extend), `tests/storage/sync.test.ts`

**Interfaces:**
- Consumes: `getToken`, `invalidateToken` (Task 2), `migrate` (Task 5), config names (Task 1).
- Adds to `drive.ts`:
  - `listJsonFiles(token, folderId): Promise<DriveFileMeta[]>`
  - `getFileMeta(token, fileId): Promise<DriveFileMeta>`
  - `readJson(token, fileId): Promise<unknown>` (`?alt=media`)
  - `updateJson(token, fileId, data: unknown): Promise<DriveFileMeta>` (PATCH upload, `uploadType=media`)
  - `deleteFile(token, fileId): Promise<void>`
- Produces `cache.ts` (idb-keyval): `cachePut(entry: CacheEntry)`, `cacheGet(yearLabel): Promise<CacheEntry | undefined>` with `type CacheEntry = { yearLabel: string; fileId: string | null; plan: Plan; dirty: boolean; baseVersion: string | null }`.
- Produces `sync.ts`:

```ts
export type SyncStatus = 'saved' | 'saving' | 'unsaved-retrying' | 'conflict' | 'error';
export interface SyncDeps { drive: typeof import('./drive'); auth: { getToken: typeof getToken; invalidateToken: typeof invalidateToken }; cache: { cachePut; cacheGet }; now: () => Date }
export function createSync(deps: SyncDeps, onStatus: (s: SyncStatus, detail?: string) => void): {
  listYears(): Promise<{ yearLabel: string; fileId: string }[]>;   // from Topo folder, parsed from file names
  createYear(plan: Plan): Promise<void>;
  openYear(fileId: string): Promise<Plan>;          // migrate; if migrated, backup first then save
  scheduleSave(plan: Plan): void;                   // debounce 1500 ms; cache immediately with dirty=true
  flush(): Promise<void>;
  resolveConflict(choice: 'reload' | 'keep-mine'): Promise<Plan | void>;
};
```
  Behaviour:
  - Before each upload: `getFileMeta`; if `version !== baseVersion` → status `'conflict'`, do not upload.
  - 401 → `invalidateToken()`, `getToken({ interactive: false })`, retry once; if that fails → status `'error'` with "Sign in again", edits stay cached dirty.
  - Network error (fetch rejects) or 5xx → status `'unsaved-retrying'`, retry with backoff 2 s, 4 s, 8 s, then every 30 s; cache stays dirty.
  - On success: `baseVersion` = new version, cache `dirty=false`, status `'saved'`.
  - Daily backup: on the first successful save of a calendar day (per year), upload a copy to `Topo/backups/` via `createJsonFile` with `backupFileName`; then delete oldest backups for that year beyond `MAX_BACKUPS`.
  - `openYear`: if the cache for that year is dirty and its `baseVersion` equals Drive's version, use the cached plan and save it (recovers unsaved edits after a crash/offline close).
  - `keep-mine`: write a backup of the Drive version first, then overwrite. `reload`: discard local, re-open.

- [ ] **Step 1: Write failing tests** `tests/storage/sync.test.ts` with fake `drive`, `auth`, `cache` and Vitest fake timers:
  - `debounces saves`: three `scheduleSave` calls within 1 s → one `updateJson` after 1500 ms.
  - `401 re-auths and retries once` (Review Focus 1): first `updateJson` throws `DriveError(401)`, second succeeds → `invalidateToken` called once, status ends `'saved'`.
  - `network failure keeps edits and retries` (Review Focus 2): `updateJson` rejects `TypeError('Failed to fetch')` twice then succeeds → statuses include `'unsaved-retrying'`, cache entry dirty until success, final `'saved'`.
  - `conflict detected` (Review Focus 3): `getFileMeta` returns version `'8'` while baseVersion `'7'` → no `updateJson`, status `'conflict'`.
  - `keep-mine backs up then overwrites`: `createJsonFile` called with a backups folder id before `updateJson`.
  - `daily backup once per day`: two saves same day → one backup; save next day (advance `now`) → second backup; with 31 existing backups → oldest deleted.
  - `openYear recovers dirty cache`: cache dirty with matching baseVersion → returned plan is the cached one and a save is scheduled.
  - `openYear on migrated file backs up first`.
  - Extend `drive.test.ts`: `updateJson` uses PATCH to the upload URL; `readJson` uses `alt=media`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(storage): Drive sync with cache, backups, conflict and retry`.

---

### Task 7: App shell — sign in, pick or create a year

**Files:**
- Create: `src/ui/PlanContext.tsx`, `src/ui/YearPicker.tsx`, `src/ui/NewYearDialog.tsx`, `src/ui/styles.css`, `tests/ui/newYear.test.tsx`
- Modify: `src/ui/App.tsx`, `src/ui/SignIn.tsx` (remove the test-file creation; on success go to the year picker)

**Interfaces:**
- Consumes: `createSync` (Task 6), `planReducer` (Task 5), `newPlan`, `buildWeeks` (Task 3).
- Produces `PlanContext.tsx`: `<PlanProvider sync={…}>` and `usePlan(): { plan: Plan; dispatch: (a: PlanAction) => void; status: SyncStatus; statusDetail?: string }` — every dispatch also calls `sync.scheduleSave(nextPlan)`; registers `beforeunload` warning when status ≠ `'saved'`.
- `NewYearDialog` props: `{ onCreate: (plan: Plan) => void; onCancel: () => void }`. Fields: first Monday (date input), last day (date input), and a list of week checkboxes "Break" shown after dates are valid. Validation messages: "First day must be a Monday", "Last day must be after the first day".
- `YearPicker` lists years from `sync.listYears()` (newest first) with "Open" and a "New year" button.
- Header (all screens after sign-in): app name, year label, save status text — `saved` "All changes saved", `saving` "Saving…", `unsaved-retrying` "Not saved — retrying", `conflict` "Changed elsewhere — choose: Reload / Keep mine" (buttons call `resolveConflict`), `error` detail text + "Sign in again" button.

- [ ] **Step 1: Write failing test** `tests/ui/newYear.test.tsx`: entering `2027-09-01` (Wednesday) shows "First day must be a Monday"; entering `2027-08-30` and `2028-06-30` shows 44 week rows (Aug 30 2027 → week containing Jun 30 2028); ticking week 10 as break and clicking Create calls `onCreate` with a plan whose `yearLabel` is `'2027-28'` and `weeks[9].isBreak === true` and whose themes skip week 9.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(ui): sign-in flow, year picker and new-year dialog`.

---

### Task 8: Year view (read-only rendering)

**Files:**
- Create: `src/ui/YearView.tsx`, `src/ui/yearGeometry.ts`, `tests/ui/yearGeometry.test.ts`, `tests/ui/yearView.test.tsx`

**Interfaces:**
- Consumes: `usePlan`, `laneUnits`, `unitEnd`.
- Produces `yearGeometry.ts` (pure):
  - `WEEK_PX_MIN = 22`, `WEEK_PX_DEFAULT = 36`
  - `barColumns(weeks: Week[], unit: Unit): { from: number; to: number }` — grid column span (1-based, inclusive weeks `start..unitEnd`).
  - `beyondYear(weeks: Week[], unit: Unit): boolean` — `unit.start >= weeks.length`.
  - `pxToWeekDelta(dx: number, weekPx: number): number` — `Math.round(dx / weekPx)`.
  - `currentWeekIndex(weeks: Week[], today: Date): number | -1`.
- `YearView` layout: CSS grid; header row of week labels (week number + label, break weeks shaded grey with "Break"), rows: one per subject (subject name cell in subject text colour), then **Events** row, then **Themes** row. Units are bars with subject `fill` background, `accent` left border, `text` colour; integrated units render in every lane with a small "⇄ integrated" marker; pinned units show a pin icon. Events render as coral-outlined chips spanning `start..end`. Themes render as the striped overlay (Global Constraints) spanning all rows, toggled by a "Themes" checkbox (default on), with the theme name in the Themes row. Current week column outlined. Zoom slider between `WEEK_PX_MIN` and 60 px. Week notes show as a small dot in the header with a tooltip. Units with `beyondYear` appear in a "Beyond June" tray to the right of the grid.
- Subject show/hide toggles above the grid.

- [ ] **Step 1: Write failing tests:**
  - geometry: `barColumns` for a 3-week unit at start 1 with week 2 break → `{from:2,to:5}`; `beyondYear` true at start 12 of 12 weeks; `pxToWeekDelta(55, 36) === 2`, `(-17, 36) === 0`.
  - view (fixture plan): renders one bar per (unit × lane) with the unit name; integrated unit appears twice; a unit with `start: 12` in a 12-week plan appears inside the region labelled "Beyond June" (Review Focus 5); unticking "Themes" removes theme overlays; break week header contains "Break".
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(ui): year timeline view`.

---

### Task 9: Year view editing

**Files:**
- Create: `src/ui/ChoicePopover.tsx`, `tests/ui/yearEdit.test.tsx`
- Modify: `src/ui/YearView.tsx`

**Interfaces:**
- Consumes: `affectedByShift`, `pxToWeekDelta`, `dispatch`.
- Produces `ChoicePopover` props: `{ title: string; options: { label: string; value: string }[]; onChoose: (v: string) => void; onCancel: () => void }`.
- Interactions:
  - **Drag a bar** (pointer events) → on release compute `newStart = start + pxToWeekDelta(dx)`. If `affectedByShift` is empty → dispatch `unit/move` with `'only'`. Otherwise show popover "Move later units too?" with options **Push later units** (`push`) / **Move only this one** (`only`). Holding **Shift** while releasing = `only` without asking. Escape or cancel → no change.
  - **Drag right edge** → resize. Longer: same popover as move. Shorter: popover "Close the gap?" with **Close the gap** (`close`) / **Leave the gap** (`leave`).
  - **Click empty lane cell** → creates `newUnit({ subjectIds:[lane], start: cellIndex })` and opens the Unit panel with the name field focused.
  - **Click empty Events cell** → creates event at that week, opens Event panel. **Click Themes row empty cell** → creates theme `{start:i,end:i+4}` clamped to last week, opens Theme panel.
  - **Click a bar/chip/theme name** → opens its panel (Task 10).
  - **Click a week header** → toggles a menu: "Mark as break" / "Unmark break", "Edit note".
- Keyboard: a focused bar moves with ←/→ (one week, `'only'`), Shift+←/→ resizes. (Accessibility and testability.)

- [ ] **Step 1: Write failing tests** `tests/ui/yearEdit.test.tsx` (jsdom pointer events; set `WEEK_PX_DEFAULT` widths via a test prop `weekPx={36}`):
  - drag A right by 72 px where B follows → popover appears; choosing "Push later units" moves A by 2 and B by 2.
  - same drag with `shiftKey` on release → no popover, B unchanged.
  - drag last unit in lane → no popover, moved.
  - shrink A via edge → "Close the gap?" popover; "Close the gap" pulls B earlier.
  - click empty Science cell at week 4 → a unit with `subjectIds:['science-id']`, `start:4` exists and the Unit panel name input has focus.
  - week header → "Mark as break" → week `isBreak` true and following flowing units relaid.
  - focused bar + ArrowRight → start +1.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(ui): drag, resize and create on the timeline`.

---

### Task 10: Unit, event and theme panels

**Files:**
- Create: `src/ui/UnitPanel.tsx`, `src/ui/EventPanel.tsx`, `src/ui/ThemeSpanPanel.tsx`, `tests/ui/panels.test.tsx`
- Modify: `src/ui/App.tsx` (side-panel slot; one panel open at a time; close with ✕ or Escape)

**Interfaces:**
- Consumes: `dispatch`, `weekOfLesson`, `newLesson`, `removeUnit` via `unit/remove`.
- `UnitPanel` (props `{ unitId: string }`), all fields edit in place, saving on blur/change:
  - Name; subjects (multi-select chips — choosing a second subject makes it integrated); pinned toggle ("Fixed dates — don't move automatically"); length (number of teaching weeks, uses the resize popover rules); sub-headings (list: add, edit, reorder up/down, delete); notes (textarea); links (label + URL; URLs open in a new tab; non-`http(s)` URLs rejected with "Links must start with http:// or https://"); outcome codes (free-text chips for now — Plan 2 adds the picker); prompt (textarea + "Copy" button using `navigator.clipboard.writeText`); theme notes — one textarea per theme overlapping the unit's span, labelled with the theme name.
  - **Lessons** section: list grouped by week label (`weekOfLesson`), plus "Unscheduled". Add lesson (title; week select listing the unit's weeks plus "Other week…" and "Unscheduled"; stores `weekOffset` relative to unit start); done checkbox; prompt and notes expand per lesson; delete.
  - Delete unit button → popover "Close the gap?" (close/leave) when `affectedByShift` non-empty; else confirm "Delete this unit?".
- `EventPanel` (`{ eventId }`): name, type select (Capstone / Field trip / Non-instructional / School event), start week and end week selects, dates text, notes, links, linked units (multi-select from units overlapping or near the span), delete.
- `ThemeSpanPanel` (`{ themeId }`): name, start/end week selects, description, notes, delete. (Journal prompts, reflection tools and capstone link UI are Plan 2.)

- [ ] **Step 1: Write failing tests** `tests/ui/panels.test.tsx`:
  - rename to blank and blur → bar shows "Untitled unit".
  - add second subject → unit appears in both lanes in YearView.
  - add lesson "3.10" in the unit's 2nd week → `weekOffset === 1`; move the unit 3 weeks later → lesson shows under the new 2nd week label (lessons move with unit).
  - link URL `javascript:alert(1)` → error text "Links must start with http:// or https://", not saved.
  - Copy prompt calls `navigator.clipboard.writeText` with the prompt text.
  - event end week before start → saved with end = start.
  - Escape closes the panel.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(ui): unit, event and theme panels`.

---

### Task 11: Week view

**Files:**
- Create: `src/ui/WeekView.tsx`, `tests/ui/weekView.test.tsx`
- Modify: `src/ui/App.tsx` (tabs: **This week** (default landing after opening a year) | **Year**)

**Interfaces:**
- Consumes: `usePlan`, `weekOfLesson`, `currentWeekIndex`, `unitEnd`.
- Layout for week index `i`: heading "Week {i+1} · {label}" plus note and "Break" badge if applicable; prev/next buttons and a "Today" button; one block per subject (subject colours) listing units active in week `i` (`start <= i <= unitEnd`) with "week n of m" (teaching-week count), and under each the lessons whose week is `i` (done tick editable inline, prompt "Copy" button); lessons from a unit not active this week but scheduled here (outside-span lessons) also appear. Then **Events** this week and the **Theme** for this week (name + description). Clicking a unit opens UnitPanel.
- Before the first week → shows week 1; after the last → last week; break weeks show "Break" and any events.

- [ ] **Step 1: Write failing tests:** with fixture and a fixed `today`: lands on the current week; shows unit "week 2 of 3"; lesson scheduled with an outside-span offset appears in the right week; ticking a lesson's done box dispatches `lesson/update {done:true}`; next/prev change the heading; a break week shows "Break".
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(ui): week view`.

---

### Task 12: Deploy and acceptance check

**Files:**
- Modify: `README.md` (create: what Topo is, how to run tests, how deploys work, the Google Cloud setup steps from Task 2 Step 8, and "no personal data in this repo")

- [ ] **Step 1:** `npm test && npm run build` → all pass.
- [ ] **Step 2:** Run the app in Playwright against `vite preview` with a stubbed `googleAuth`/`drive` (inject via `window.__TOPO_TEST_DEPS__` read only when `import.meta.env.MODE === 'test-e2e'`) and walk the acceptance path: create year 2027-08-30 → 2028-06-30 with one break → add Science unit "Structures" (3 weeks) and Math 7 unit "Ratios" → make "C25K" integrated Math 7 + PE → push Ratios longer and confirm C25K moves in both lanes → add a lesson → open This week. Screenshot the year view at 1280×800 for the hand-over.
- [ ] **Step 3:** With the teacher's go-ahead, merge the work branch into `main` → deploy workflow green → open `https://stevenpaget.github.io/topo/`.
- [ ] **Step 4: Teacher acceptance:** sign in, create the 2027-28 year, add three units, close the tab, reopen — units are there; open in a second tab, edit both — conflict prompt appears.
- [ ] **Step 5: Commit** `docs: README with setup and deploy notes`.
