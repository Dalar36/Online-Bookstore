# Tasks — Catalog and Keyword Search

Feature: `001-catalog-search`. Tasks are dependency-ordered. `[P]` marks tasks that can run in parallel once their prerequisites exist.

Status (2026-12-02): all tasks done and verified on this host. CHG-001 was observed, approved by the student and implemented. Implementation commit `3094a3f`; CHG-001 follow-up commit `feat(lab1): apply CHG-001 whitespace trimming`.

## Phase 1 — Specification and design (approval gate)

- [x] **T001** — Create and approve the project constitution (`.specify/memory/constitution.md`).
- [x] **T002** — Approve `specs/001-catalog-search/spec.md` including clarified search policies.
- [x] **T003** — Approve the six-table ERD and 3NF explanation (`data-model.md`) and this plan/task list.
- [x] **T004 [P]** — Draft `specs/004-individual-extension/spec.md` and its ERD (design only, no migration).

## Phase 2 — Database

- [x] **T005** — Create `migrations/0001_initial.sql`: `categories`, `books`, `customers`, `orders`, `order_items`, `order_events`, constraints and three indexes.
- [x] **T006** — Adapt `sql/seed.sql`: 3 categories, 6 synthetic books, 2 demo customers; `Advanced SQL` has `stock = 0`.
- [x] **T007** — Apply migration and seed to a fresh local D1; verify all six tables exist.
- [x] **T008** — Record SQL evidence: `SELECT`, `JOIN`, `GROUP BY`, keyword `LIKE`, `EXPLAIN QUERY PLAN` (equality vs leading wildcard), and constraint violations (`stock = -1`, `stock = 1.5`, `category_id = 99999`, `title = NULL`, duplicate category name). Saved in `evidence/sql/`.

## Phase 3 — Worker API

- [x] **T009** — Implement `src/routes/catalog.ts`: `BOOK_COLUMNS`, `getBooks`, `getCategories`, `getBook`, `searchBooks` (parameterized, escaped `LIKE`, `LIMIT 10`, 1–100 char validation), reusing the error envelope.
- [x] **T010** — Wire routes in `src/index.ts` preserving `/api/health`, write guard, JSON 404 and `ASSETS` fallback; `/api/books/search` matched before `/api/books/:id`.
- [x] **T011** — Verify typecheck and exercise every API branch with `curl.exe`: catalog, categories, detail 200/404/400, search 200/empty/400, unknown API 404.

## Phase 4 — React client

- [x] **T012** — Add `BookCard`, `BookCatalog`, `KeywordSearch`, `BookDetail`; update `App.tsx` state machine and `client/api.ts` signal support; add CSS for grid/cards/states.
- [x] **T013** — Build and verify in the browser: catalog from D1, `database`, details, empty state; captured screenshots and the Network panel request for `/api/books/search?q=database`.

## Phase 5 — Tests and living specification

- [x] **T014** — Integration tests for AC-SEARCH-01..05 (including the 12-book `LIMIT` fixture and literal `%`/`_`) and AC-UI-02 ID parity.
- [x] **T015** — UI tests for AC-UI-01..03 and states T-10..T-12 (loading, error, empty), using mocked `fetch`.
- [x] **T016** — CHG-001: padded (`%20%20database%20%20`) and whitespace-only (`%20%20`) behaviour observed, recorded in `docs/changes.md`, **approved by the student 2026-12-02**, then implemented (trim) with three regression tests.
- [x] **T017** — Fill `docs/traceability.md` (AC → implementation → test → evidence) and `docs/browser-test-report.md` with actual results.

## Phase 6 — Evidence, wiki, review

- [x] **T018** — Ingest approved evidence into `wiki/index.md`, `log.md`, `design-decisions.md`, `test-results-and-lessons.md`, `sources/lab1-catalog-search.md`.
- [x] **T019** — Final checks (`typecheck`, `build`, `test`), review the diff, commit on `feature/lab1-catalog-search`, prepare the PR summary. Final run: `evidence/tests/final-check.txt` (all exit 0).

## Task → AC → file map

| Task | AC | Primary files |
|---|---|---|
| T005–T008 | FR-DB-01 | `migrations/0001_initial.sql`, `sql/seed.sql`, `evidence/sql/` |
| T009–T011 | AC-SEARCH-01..05 | `src/routes/catalog.ts`, `src/index.ts`, `tests/integration/catalog.test.ts` |
| T012–T013 | AC-UI-01..03 | `client/App.tsx`, `client/components/*`, `public/styles.css` |
| T014 | AC-SEARCH-01..05 | `tests/integration/catalog.test.ts`, `tests/fixtures/lab1-limit.sql` |
| T015 | AC-UI-01..03 | `tests/ui/catalog.test.tsx` |
| T016 | AC-SEARCH-06 | `docs/changes.md`, `specs/001-catalog-search/spec.md`, `src/routes/catalog.ts`, tests |
| T017–T019 | all | `docs/traceability.md`, `docs/browser-test-report.md`, `wiki/` |

## Notes

- T004 touches only a specification; it created no migration or endpoint.
- AC-SEARCH-04 requires a fixture with at least 12 matching books; the seed has only two `database` books, so using it would not prove `LIMIT 10`.
- T016 stays last on purpose: the baseline had to be observed **before** the requirement changes, so the record describes reality rather than an intention.
- Wrangler 4.50.0 under Node 26 cannot run `d1 execute --file` (exit 1 after applying the SQL). `npm run seed:local` now uses `scripts/d1-exec.mjs`, which passes the same SQL through `--command`; see `wiki/design-decisions.md` DD-007.
