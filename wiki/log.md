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
