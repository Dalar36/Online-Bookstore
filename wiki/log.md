# Wiki log

Append date, action (ingest/query/lint), source path, pages changed, and outstanding
questions. This log starts with our own work on 2026-12-15; the sample project's
history is not imported.

## 2026-12-15 — full re-ingest of this working copy

- Action: ingest of the local verification that was actually executed here.
- Sources: `evidence/setup/`, `evidence/sql/`, `evidence/tests/`, `evidence/api/`,
  `evidence/search/`, `evidence/browser/`, `docs/traceability.md`.
- Pages changed: `index.md`, `log.md`, `design-decisions.md`,
  `test-results-and-lessons.md`, `search-evaluation.md`, `sources/lab0-setup.md`,
  `sources/lab1-catalog-search.md`, `sources/lab2-purchase.md`,
  `sources/lab3-events-recommendation.md`.
- Verification: every row in [[test-results-and-lessons]] points at a file that exists
  in this repository; remote work is listed as **Not run**.
- Outstanding: student's `wrangler login` / `d1 create` / `deploy`, GitHub repository and
  push, CI run, Time Travel bookmark; CHG-004 threshold decision after the vector
  measurement.

## 2026-12-15 — lint

- Action: replace inherited author facts (old environment, old commits, old deployment
  URL, old CI run ids) with our own; link check.
- Findings fixed: 8 pages contained the sample project's commit hashes, CI run ids,
  deployment URL or host path — all replaced or removed.
- Rule applied: no foreign identifier and no borrowed PASS survives in `wiki/`.
- Outstanding: none in the wiki itself. Remote facts cannot be ingested before the
  student deploys.

## 2026-12-15 — deployment ingest (read-only deployment live)

- Action: ingest of the student's Cloudflare provisioning and the deployed checks.
- Sources: `evidence/deployments/` (`whoami.txt`, `d1-create.txt`,
  `d1-migrations-remote.txt`, `d1-seed*.txt`, `queue-create-retry.txt`,
  `vectorize-demo.txt`, `vectorize-dev.txt`, `deploy-history.txt`, `deploy.txt`,
  `smoke-read-only.txt`, `remote-static.txt`, `remote-semantic.txt`,
  `remote-recommendation.txt`, `remote-rate-limit*.txt`, `time-travel.txt`),
  `docs/deployment-report.md`.
- Pages changed: `index.md`, `log.md`, `design-decisions.md` (DD-018, DD-021),
  `test-results-and-lessons.md`, `search-evaluation.md`.
- Facts added: live URL `https://online-bookstore-2024077.2024077-f08.workers.dev`,
  version `9b4183b8…`, remote smoke results, real rate-limit burst (11 × 200 then 429),
  Time Travel bookmark `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978`,
  real semantic/recommendation answers on an empty demo index.
- Outstanding: real ranked AI answers / CHG-003 generation check / forced remote retry /
  deployed cron drain (all need a deliberate write window; deployment is read-only),
  CHG-004 threshold decision.

## 2026-12-15 — repository, CI and tag ingest

- Action: ingest of the student's git push, GitHub Actions runs and release tag.
- Sources: `https://github.com/Dalar36/Online-Bookstore` (public REST API, unauthenticated),
  local `git log` / `git status` / `git ls-remote origin`; captured in
  `evidence/deployments/github-ci.txt`, `github-ci-runs.json`,
  `github-ci-jobs-49534519859.json`, `github-ci-jobs-49534878053.json`.
- Pages changed: `index.md`, `log.md`, `test-results-and-lessons.md`,
  `sources/lab0-setup.md`.
- Facts added: commits `6047237` and `87b27f4` on `main`; 273 tracked files, 0 under
  `evidence/_inherited/`; CI run `49534519859` (push to `main`) and `49534878053` (tag
  `v1.0.0`) both completed with `success`; annotated tag `v1.0.0` points at `87b27f4`.
- Note: commits are on `main` (not a feature branch) and `v1.0.0` was cut while T338's
  ranked real-AI/Queue/cron checks remain **Not run**; the tag message scopes it to local
  verification and the read-only deployment.
- Outstanding: real ranked AI answers / CHG-003 generation check / forced remote retry /
  deployed cron drain (write window), CHG-004 threshold decision.
