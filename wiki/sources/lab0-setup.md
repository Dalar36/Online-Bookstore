# Lab 0 - setup evidence (source note)

Derived page. Authoritative outputs live in `evidence/setup/`.

## Repository
- Absolute path: `C:\Users\zhams\Ayusha\online-bookstore-STUDENT`
- Remote: `https://github.com/Dalar36/Online-Bookstore`; `main` at `87b27f4` (commits
  `6047237`, `87b27f4`), annotated tag `v1.0.0`, 273 tracked files, 0 tracked under
  `evidence/_inherited/`.
- CI: run `49534519859` (`main`) and run `49534878053` (tag `v1.0.0`) both `success`
  (`evidence/deployments/github-ci.txt`).

## Toolchain (actual, 2026-12-15)
- Node **v22.23.5**, npm **10.9.9**, Git **2.56.1**
- Wrangler **4.50.0**, Vitest **3.2.4**
- Windows 10.0.19044
- Recorded in `evidence/setup/tool-versions.txt`

## What was executed
- `npm ci` → exit 0, 193 packages (11 advisories: 1 moderate, 6 high, 4 critical; not
  auto-fixed).
- `npm run generate-types` → exit 0.
- `npm run typecheck` → exit 0, 0 errors (`evidence/setup/typecheck.txt`).
- `npm run build` → exit 0, `public/assets/app.js` 202.9 kb / 207,757 bytes
  (`evidence/setup/build.txt`).
- `npm run db:local` → `0001`–`0004` applied (`evidence/sql/lab1-migrations.txt`).
- `npm run seed:local` → exit 0 (`evidence/sql/lab1-seed.txt`).
- Local Worker on `127.0.0.1:8790`: `/api/health` → `{"status":"ok","d1":1}`; the React
  shell rendered six books (`evidence/browser/catalog-full.jpeg`).

## Not run
- Spec Kit re-init (`.specify/` came with the copy).
- Ranked real AI answers require an indexed demo Vectorize index; the deployment is
  read-only and the index is empty (see `wiki/sources/lab3-events-recommendation.md`).

## Done later the same day (student terminal, recorded in `evidence/deployments/`)
- `wrangler login`, `whoami`, `d1 create`, remote migrations, seeds, queue create (newer
  CLI), both Vectorize indexes, read-only deploy with subdomain `2024077-f08`, remote
  smoke, real 429 burst, Time Travel bookmark. Live URL:
  `https://online-bookstore-2024077.2024077-f08.workers.dev`.
- Git repository initialised on `main`, committed, pushed, CI green on `main` and tag
  `v1.0.0`, tag `v1.0.0` pushed (`evidence/deployments/github-ci.txt`).

## Links
- [[test-results-and-lessons]]
- [[design-decisions]]
- [[log]]
- [[lab1-catalog-search]]
