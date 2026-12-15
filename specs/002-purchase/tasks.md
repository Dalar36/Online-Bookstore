# Tasks — Atomic Purchase and Full-Text Search

Feature: `002-purchase`. Tasks are dependency-ordered. `[P]` marks tasks that can run in parallel once their prerequisites exist.

Status (2026-12-03): Lab 2 complete. T001–T024 executed; remote deployment, a deployed 403 smoke test and student-owned PDF screenshots remain outstanding (student action).

## Phase 1 — Specification and design (approval gate)

- [x] **T001** — Approve `specs/002-purchase/spec.md` (approved by the student 2026-12-03): `like` default + `fts` opt-in, UI selector, 20-book fixture, barrier negative control.
- [x] **T002** — Approve `plan.md`, `data-model.md` and this `tasks.md`; confirm the two-phase test runner, JSONL DB assertions and the test-only negative-control Worker (approved 2026-12-03).

## Phase 2 — Database and FTS5

- [x] **T003** — Create `migrations/0002_fts.sql`: `books_fts` external-content table, `books_fts_ai` / `books_fts_ad` / `books_fts_au` triggers, `rebuild` backfill. Do not edit `0001_initial.sql`.
- [x] **T004** — Apply `0001` + `0002` to a fresh isolated D1; verify the virtual table, all three triggers and the rebuilt index; record the schema SQL (`evidence/sql/lab2-schema.txt`).
- [x] **T005** — Implement `scripts/test-fts.mjs`: isolated DB, `0001` → seed → `0002`, then assert backfill, insert, update, delete, stock-only update and rebuild idempotence. Save `evidence/tests/lab2-fts.txt` (`npm run test:fts`, PASS).

## Phase 3 — Worker API

- [x] **T006** — Implement `src/services/search.ts` (`buildFtsQuery`, `searchFts`, qualified FTS columns) and extend `searchBooks` in `src/routes/catalog.ts` with `mode=like|fts`; preserve CHG-001 trimming, escaping, `ORDER BY id LIMIT 10` for `like`, and add `400` for an unknown mode.
- [x] **T007** — Implement `src/services/purchase.ts`: `Purchase`/`StoredOrder` types, request-key lookup, payload comparison, four-statement `db.batch`, post-rollback diagnosis, receipt response. Reuse `apiError`.
- [x] **T008** — Implement `src/routes/orders.ts`: write guard first, JSON object validation, positive safe integers, request-key policy, call `createPurchase`; wire `POST /api/orders` in `src/index.ts` while preserving health, catalog, search, detail, 404 and assets.
- [x] **T009** — Run direct API checks with `curl.exe`: 201, same-key 200, changed payload 409, stock 0 409, invalid input 400, unknown book/customer 404, writes-disabled 403, FTS/like/unknown mode; save responses (`npm run api:check`, PASS; `evidence/api/lab2-orders.txt`).

## Phase 4 — React client

- [x] **T010** — Implement `client/components/PurchaseForm.tsx`: controlled quantity, demo customer, estimated total, `useRef` request key/payload, pending/unresolved states, same-key retry, error mapping, inventory refresh callback.
- [x] **T011** — Implement `client/components/OrderReceipt.tsx` using the server `orderId`, `bookId`, `qty`, `unitPriceCents`, `totalCents`.
- [x] **T012** — Integrate in `client/App.tsx`, `client/components/KeywordSearch.tsx`, `client/components/BookDetail.tsx` and `client/api.ts`: mode selector, purchase form, pending navigation guard, catalog/detail refresh without unmounting the receipt, styles.
- [x] **T013** — Browser journey on the local Worker: catalog → search (both modes) → detail → purchase → receipt → stock refresh → reload → sold-out rejection; capture screenshots and the Network panel.

## Phase 5 — Tests and evidence

- [x] **T014 [P]** — `tests/unit/search.test.ts`: `buildFtsQuery` for spaces, punctuation, quotes, `OR`, `NEAR`, `*`, Unicode letters, empty input; assert no raw FTS syntax survives.
- [x] **T015 [P]** — `tests/integration/orders.test.ts`: AC-ORDER-01, 02, 04, 05, 06, 07, 09; price authority (client price ignored); error envelope and distinct codes.
- [x] **T016 [P]** — `tests/integration/search-fts.test.ts`: AC-FTS-01, 05, 06 and AC-SEARCH-07 API side; rerun all Lab 1 search tests with `mode=like`.
- [x] **T017** — Extend `scripts/test-integration.mjs` to two sequential Worker phases (`WRITES_ENABLED=false` for `write-guard.test.ts`, then `true` for the rest), set `fileParallelism:false`, and add `tests/integration/write-guard.test.ts` (AC-ORDER-08).
- [x] **T018** — Implement `tests/concurrency/purchase-concurrency.test.ts` with 20 distinct books stock 1; assert one 201/one 409, stock 0, winning-key replay 200; record JSONL outcomes.
- [x] **T019** — Implement `scripts/assert-lab2-db.mjs` and `tests/helpers/lab2-results.ts`: after the Worker phases, verify stock, order/item/event counts and rejected keys directly in D1; save `evidence/tests/lab2-db-assertions.txt`.
- [x] **T020** — Implement `tests/workers/negative-control-worker.ts` (minimal local D1 types, no generated declarations), `tests/fixtures/lab2-negative-control.sql` and `scripts/negative-control.mjs`: experiments A and B, 20 trials each, barrier, actual counts. Experiment C uses the real endpoint results from T018. Save JSON and `docs/negative-control-report.md`.
- [x] **T021 [P]** — UI tests: purchase success, pending state, retry key reuse, error mapping, receipt values, mode selector, inventory refresh; keep all Lab 1 UI tests.

## Phase 6 — Convergence, wiki, release

- [x] **T022** — Fill `docs/traceability.md` (AC → code → test → evidence) and `docs/browser-test-report.md`; mark unrun items `Not run`.
- [x] **T023** — Update the wiki (`index`, `log`, `design-decisions`, `test-results-and-lessons`, `sources/lab2-purchase.md`) from approved evidence only; record DD-007 reuse and the FTS5 export limitation.
- [x] **T024** — Final checks (`typecheck`, `build`, `test:unit`, `test:ui`, `test:fts`, `test:integration`, `test:negative`), review the diff, commit on `feature/002-purchase`; tag `core-a` only after every required result is real.

## Task → AC → file map

| Task | AC | Primary files |
|---|---|---|
| T003–T005 | AC-FTS-01…04 | `migrations/0002_fts.sql`, `scripts/test-fts.mjs`, `evidence/tests/lab2-fts.txt` |
| T006, T016 | AC-FTS-01, 05, 06; AC-SEARCH-07 | `src/services/search.ts`, `src/routes/catalog.ts`, `tests/integration/search-fts.test.ts` |
| T007–T009, T015 | AC-ORDER-01, 02, 04…07, 09 | `src/services/purchase.ts`, `src/routes/orders.ts`, `src/index.ts`, `tests/integration/orders.test.ts` |
| T010–T013, T021 | AC-UI-04, AC-UI-05, AC-SEARCH-07 | `client/*`, `tests/ui/*`, `docs/browser-test-report.md` |
| T017, T019 | AC-ORDER-08 | `scripts/test-integration.mjs`, `tests/integration/write-guard.test.ts`, `scripts/assert-lab2-db.mjs` |
| T018 | AC-ORDER-03 | `tests/concurrency/purchase-concurrency.test.ts`, `evidence/tests/lab2-concurrency.txt` |
| T020 | SC-ORDER-03 (negative control A/B; C from T018) | `tests/workers/negative-control-worker.ts`, `scripts/negative-control.mjs`, `docs/negative-control-report.md` |
| T022–T024 | all | `docs/traceability.md`, `wiki/`, `evidence/` |

## Notes

- `0001_initial.sql` is authoritative and already applied. If a missing constraint is discovered, stop and propose a CHG plus a new migration; do not edit the applied file.
- The fault code for negative controls lives only under `tests/` and must never be imported by `src/`.
- `core-a` is a release tag, not a planning milestone. It is created only after the required tests, browser evidence, DB assertions and negative-control counts are real.
- Wrangler 4.50.0 under Node 26 cannot run `d1 execute --file`; keep `--command=` (DD-007).
- The test runner must never inherit `.dev.vars`, remote bindings or the development D1 state.
- Unrun checks are reported as `Not run`; failed checks as `FAIL`.
