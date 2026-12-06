# Topo

A curriculum planner for teachers who integrate several subjects. Plan the year week by week: units per subject, lessons, field trips and capstones, and theme layers, all on one timeline. Plans save to a `Topo` folder in your own Google Drive.

**This repository holds no personal data**: no real school files, names or email addresses. Planning data lives only in each user's Drive.

## Develop

```bash
npm ci
npm test          # unit and component tests (Vitest)
npm run dev       # local dev server
npm run build     # type-check and production build
```

End-to-end check (uses an in-browser stand-in for Drive; no Google account needed):

```bash
npx vite build --mode test-e2e --outDir /tmp/topo-e2e
npx vite preview --mode test-e2e --outDir /tmp/topo-e2e --port 4180 &
node e2e/acceptance.mjs http://localhost:4180/ /tmp
```

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes to GitHub Pages at `https://<owner>.github.io/<repo>/` (the repo name is case-sensitive in the address).

One-time setup:

1. Repository → Settings → Pages → Source: **GitHub Actions**.
2. Google Cloud Console (signed in with the account that will use Topo):
   - Create a project, e.g. "Topo".
   - OAuth consent screen: choose **Internal** if offered (school/work Google accounts). Otherwise External, in testing mode, with yourself added as a test user.
   - Enable the **Google Drive API**.
   - Credentials → Create OAuth client ID → Web application → Authorised JavaScript origin: `https://<owner>.github.io`.
3. The hosted client ID is set in `src/config.ts`. A fork uses its own: replace it there, or set the Actions variable `GOOGLE_CLIENT_ID` (not a secret; no client secret is used).
4. Re-run the Deploy workflow.

Topo asks only for the `drive.file` permission: it can see files it created and nothing else in your Drive.

## Structure

- `src/model/` — data types, week arithmetic, scheduling rules (push / close the gap), reducer, schema migration. Pure TypeScript.
- `src/storage/` — Google sign-in, Drive calls, IndexedDB cache, sync (autosave, retry, conflict detection, daily backups).
- `src/ui/` — React screens: sign-in, year list, year timeline, this-week view, detail panels.
- `docs/superpowers/` — design spec and implementation plans.
