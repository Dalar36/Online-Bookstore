# Lab 0 - setup evidence (source note)

Derived page. Authoritative outputs live in `evidence/setup/`.

## Repository
- Absolute path: `C:\Users\zhams\Ayusha\online-bookstore-STUDENT`
- Remote: `https://github.com/Dalar36/Online-Bookstore`; `main` at `85506c9`
  (`6047237`, `87b27f4`, `b6a6964`, `0d5e7f8`, `12fb457`, `d803bf6`, `2cb8088`,
  `85506c9`) after the CHG-004/C-02/T408 commit, clean working tree at the
  2026-12-16T02:26Z capture, 315 tracked files, 0
  tracked under `evidence/_inherited/`, annotated tag `v1.0.0` still at `87b27f4`.
- CI: runs `49534519859` (`main` @ `87b27f4`), `49534878053` (tag `v1.0.0`),
  `49538942278` (`main` @ `b6a6964`), `49559741648` (`main` @ `0d5e7f8`),
  `49692033962` (`main` @ `12fb457`), `49694174277` (`main` @ `d803bf6`),
  `49695764370` (`main` @ `2cb8088`) and `49701325441` (`main` @ `85506c9`) all `success`
  (`evidence/deployments/github-ci-push-d803bf6.txt`, earlier `github-ci-push-12fb457.txt`,
  `github-ci-push-0d5e7f8.txt` and `github-ci.txt`; the seventh and eighth runs were
  verified in chat).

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
- Forced remote queue retry (AC-EVT-03; local fakes only), deployed browser rendering of
  real AI cards (deployed API-level checks ran), `wrangler dev --remote`, Time Travel
  restore, mobile/throttling/screen-reader checks (see
  `wiki/sources/lab3-events-recommendation.md`).

## Done later the same day (student terminal / agent read-only captures, recorded in `evidence/deployments/`)
- `wrangler login`, `whoami`, `d1 create`, remote migrations, seeds, queue create (newer
  CLI), both Vectorize indexes, initial read-only deploy with subdomain `2024077-f08`,
  remote smoke, real 429 burst, Time Travel bookmark. Live URL:
  `https://online-bookstore-2024077.2024077-f08.workers.dev`.
- Deliberate write window (version `213cfb54…`) opened by the student: real reindex → 6
  vectors, order #1 + Queue round-trip `pending` → `processed`, remote D1 proof, controlled
  deployed `*/5` cron drain. Student then restored read-only (version `ac1e7c9c…`):
  restored smoke, status scoping, real semantic/recommendation answers with 16/16 D1
  hydration matches, three-method search evaluation and populated burst.
- Git repository initialised on `main`, committed, pushed, CI green on `main` and tag
  `v1.0.0`, tag `v1.0.0` pushed (`evidence/deployments/github-ci-current.txt`).

## Links
- [[test-results-and-lessons]]
- [[design-decisions]]
- [[log]]
- [[lab1-catalog-search]]
