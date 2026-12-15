# Implementation Plan — Atomic Purchase and Full-Text Search

**Feature**: `002-purchase` | **Branch**: `feature/002-purchase` | **Date**: 2026-12-03
**Spec**: `specs/002-purchase/spec.md` | **Data model**: `specs/002-purchase/data-model.md`

## Summary

Extend the approved Lab 1 bookstore with the Core A database features: an FTS5 index over book titles and authors, an opt-in `mode=fts` search path, an atomic `POST /api/orders` purchase using one D1 batch, stock integrity through the existing `CHECK (stock >= 0)`, request-key idempotency through `UNIQUE(request_key)`, and a transactional outbox row per order. Add the React `PurchaseForm` and `OrderReceipt`, inventory refresh, same-key retry, and the evidence required by Session 2: FTS synchronization tests, 20-trial concurrency, and negative controls A/B/C.

`0001_initial.sql` is not edited. All new schema lives in `0002_fts.sql`; the purchase tables and constraints already exist.

## Technical Context

- Runtime: Cloudflare Worker (TypeScript), static assets bound as `ASSETS`, D1 binding `DB`.
- Client: React 19 + TSX bundled by esbuild into `public/assets/app.js` (gitignored build artifact).
- Tests: Vitest 3.2.4 — `unit` (node), `ui` (jsdom + Testing Library), `integration` (HTTP against an isolated local Worker), `concurrency` (same isolated Worker).
- Toolchain: Node v26.13.1 (deviation DD-005), Wrangler 4.50.0, local D1 only. `d1 execute --file` is broken on this combination (DD-007), so SQL is passed with `--command=`.
- Existing contracts preserved: `/api/health`, JSON API 404, error envelope, `WRITES_ENABLED` guard, route ordering, `public/index.html`, tsconfig projects.

## Constitution Check

| Principle | How this plan complies |
|---|---|
| I. Database integrity | Existing `CHECK`, `UNIQUE`, FK and composite PK are the enforcement; the batch never relies on a zero-row `UPDATE` |
| II. 3NF | `books_fts` is a derived, rebuildable index; `unit_price_cents` remains a historical fact |
| III. Measurable ACs | Every AC maps to a test and an evidence file; `AC-FTS-*` added because the course defines no FTS AC IDs |
| IV. Secure SQL | Every value bound; FTS tokens are quoted and joined, never passed as raw syntax; no interpolation |
| V. Transaction integrity | One `db.batch` for order, stock, item and outbox; rollback verified by direct SQL |
| VI. Full-stack consistency | React uses the server receipt and re-reads stock; the client price is display-only |
| VII. Evidence | Real test output, SQL assertions, browser captures and negative-control counts; unrun items marked `Not run` |
| VIII. Living specs | `mode=like` remains the default; FTS is an approved extension in 002, not a silent change to 001 |
| IX. Safe development | Synthetic data, local-only, no remote operations; fault code lives only under `tests/` |

## Project Structure

```text
migrations/0002_fts.sql                     NEW   FTS5 table, 3 triggers, rebuild
src/services/search.ts                      NEW   buildFtsQuery, searchFts, FTS columns
src/services/purchase.ts                    NEW   createPurchase, apiError use, post-rollback diagnosis
src/routes/orders.ts                        NEW   POST /api/orders validation and write guard
src/routes/catalog.ts                       EDIT  searchBooks(db, q, mode); keep LIKE path unchanged
src/index.ts                                EDIT  wire handleOrder; preserve health/404/assets/guard
client/api.ts                               EDIT  searchBooks(..., mode='like'); purchase already exists
client/components/PurchaseForm.tsx          NEW   quantity, request key, retry, error mapping
client/components/OrderReceipt.tsx          NEW   server receipt
client/components/KeywordSearch.tsx         EDIT  SQL / Full-text selector
client/components/BookDetail.tsx            EDIT  refreshToken so stock can be re-read
client/App.tsx                              EDIT  purchase state, refresh without closing the receipt
client/types.ts                             EDIT  only if a type is missing (Purchase/Receipt already exist)
public/styles.css                           EDIT  purchase form, receipt, selector
tests/unit/search.test.ts                   NEW   buildFtsQuery tokenization and injection safety
tests/integration/orders.test.ts            NEW   AC-ORDER-01..07, 09 + price authority
tests/integration/search-fts.test.ts        NEW   AC-FTS-01, 05, 06 + AC-SEARCH-07 API side
tests/integration/write-guard.test.ts       NEW   AC-ORDER-08 (phase A, writes disabled)
tests/concurrency/purchase-concurrency.test.ts NEW AC-ORDER-03, 20 trials
tests/helpers/lab2-results.ts               NEW   append JSONL outcomes for DB assertions
tests/fixtures/lab2-purchase.sql            NEW   books 101..108, 110..129, 140; mixed stock incl. 0 and 1
tests/workers/negative-control-worker.ts    NEW   test-only unsafe purchase A/B, barrier
tests/fixtures/lab2-negative-control.sql    NEW   categories, customers, 20 books stock 1
scripts/test-fts.mjs                        NEW   isolated DB, migration/trigger/backfill assertions
scripts/negative-control.mjs                NEW   A/B, 20 trials, JSON + Markdown report
scripts/assert-lab2-db.mjs                  NEW   post-suite D1 assertions from JSONL outcomes
scripts/test-integration.mjs                EDIT  two Worker phases + DB assertions
vitest.integration.config.ts                EDIT  fileParallelism:false (shared D1)
package.json                                EDIT  test:fts, test:negative
specs/002-purchase/*                        NEW   spec, plan, data-model, tasks
docs/traceability.md                        EDIT  AC -> code -> test -> evidence
docs/browser-test-report.md                 EDIT  Lab 2 browser journey
docs/negative-control-report.md             NEW   actual A/B/C counts
wiki/*                                      EDIT  approved evidence only
```

Not touched: `migrations/0001_initial.sql`, `sql/seed.sql`, `specs/001-catalog-search/*`, `.specify/memory/constitution.md` (status fix is a separate approved edit), `public/index.html`, `client/main.tsx`.

## Phase 0 — Decisions

1. **Search mode**: `GET /api/books/search?q=…&mode=like|fts`; missing `mode` means `like`. Any other value → HTTP 400 `INVALID_INPUT`. `like` keeps CHG-001 trimming, escaped `LIKE`, `ORDER BY id LIMIT 10`. `fts` uses `MATCH`, `ORDER BY bm25(books_fts), b.id LIMIT 10`.
2. **FTS query builder**: tokenize on `/[\p{L}\p{N}]+/gu`, wrap each token in `"…"`, join with ` AND `. No prefix `*`, no stemming, no raw FTS syntax. Empty token list → HTTP 200 `{books: []}` without executing `MATCH`.
3. **FTS columns**: `books_fts` has external content (`content='books'`, `content_rowid='id'`). `title`/`author` are ambiguous in a join, so the FTS query uses a dedicated qualified column list (`b.id`, `b.title`, …), not the unqualified `BOOK_COLUMNS`.
4. **Request key**: non-empty string, 1–128 characters, no leading/trailing whitespace. The browser generates a UUID with `crypto.randomUUID()` and reuses it after an uncertain outcome.
5. **Atomic purchase**: one `db.batch` with four statements in this order: `INSERT orders`, `UPDATE books SET stock = stock - ? WHERE id = ?`, `INSERT order_items` with `unit_price_cents` selected from `books`, `INSERT order_events ('order.created')`. The `UPDATE` has no `AND stock >= ?`; a zero-row update is not an error, so the `CHECK` is the enforcement.
6. **Post-rollback diagnosis**: parameterized reads in order: request key → book → customer → `stock < qty` → 500. D1 error strings are never parsed.
7. **One book per order**: the composite PK `(order_id, book_id)` already enforces it; no multi-item API.
8. **Write guard**: the existing global guard runs before routing and body parsing. `WRITES_ENABLED !== "true"` → 403 `WRITES_DISABLED` with no mutation. The test runner proves this in a dedicated phase.
9. **Test phases**: phase A starts the isolated Worker with `WRITES_ENABLED=false` and runs only `write-guard.test.ts`; phase B starts it with `"true"` and runs the remaining integration/concurrency files. Both share one isolated D1 state, sequentially.
10. **DB assertions**: tests append one JSONL record per outcome to `TEST_RESULTS_FILE`; after both Worker phases stop, `scripts/assert-lab2-db.mjs` queries the isolated D1 with `wrangler d1 execute` and verifies stock, order/item/event counts and rejected keys. The aggregate SQL returns `json_group_array(json_object(...))` in one text cell, so the script does not depend on a `--json` flag. This avoids concurrent CLI access to a live database.
11. **Concurrency fixture**: 20 distinct books (ids 110–129) with `stock=1`, one book per trial. No reset between trials; unique request keys per trial.
12. **Negative control**: a test-only Worker under `tests/workers/` implements A (no CHECK, no batch) and B (CHECK, no batch). A module-level barrier keyed by book ID releases both requests after their `SELECT`, so the race is deterministic. Schema A is derived from `0001` by exact replacement of the stock `CHECK`; the script fails if the pattern is not found. Experiment C is the real `POST /api/orders` endpoint measured by the 20-trial concurrency test, so the safe path is not duplicated in test code.
13. **File parallelism**: `vitest.integration.config.ts` sets `fileParallelism:false` because purchase and concurrency files share one D1 database and one JSONL file.
14. **Evidence**: `npm run test:fts` and `npm run test:negative` are separate commands; `npm test` runs unit + UI + FTS + integration. Negative-control output is stored under `evidence/tests/` and summarized in `docs/negative-control-report.md`.

## Phase 1 — Design

### API contract

| Method | Path | Success | Errors |
|---|---|---|---|
| POST | `/api/orders` | 201 `Receipt` (new), 200 `Receipt` (replay) | 400 `INVALID_INPUT`, 403 `WRITES_DISABLED`, 404 `BOOK_NOT_FOUND` / `CUSTOMER_NOT_FOUND`, 409 `INSUFFICIENT_STOCK` / `IDEMPOTENCY_CONFLICT`, 500 `INTERNAL_ERROR` |
| GET | `/api/books/search?q=&mode=` | 200 `{books:[Book]}` (≤10) | 400 `INVALID_INPUT`, 500 |

`Receipt = {orderId, bookId, qty, unitPriceCents, totalCents}`. `Book` is unchanged from Lab 1.

### Purchase flow

1. Global write guard (403 before any parse or D1 access).
2. Parse JSON object; validate positive safe integers and the request key.
3. Look up `orders.request_key`; same payload → 200 with the stored receipt; different payload → 409.
4. Run the four-statement batch.
5. On failure, diagnose with parameterized reads; return the mapped error.
6. Read the committed order and return 201.

### React state

- `KeywordSearch` owns the search mode (`like` | `fts`) and submits `(query, mode)`.
- `App` owns `books`, `selectedId`, `loading`, `purchasePending`, `detailRefresh`.
- `PurchaseForm` owns `qty`, `busy`, `unresolved`, `error`, `receipt`, the `useRef` pending payload and the in-flight flag.
- `onPendingChange(busy || unresolved)` disables search, catalog refresh, book selection and closing the detail, so an unresolved request key is not lost by unmounting.
- After success: show the receipt, clear the pending key, refresh the catalog and the detail without closing the receipt.
- After `INSUFFICIENT_STOCK`: show the message, clear the pending key, refresh inventory.
- After an uncertain outcome (network error, 500, unknown code): keep the key and payload; the button becomes `Retry Same Purchase`.

### Error mapping

| Code | UI behavior |
|---|---|
| `INVALID_INPUT` | show the message; clear the pending key |
| `WRITES_DISABLED` | explain that purchases are disabled; clear the key |
| `BOOK_NOT_FOUND` / `CUSTOMER_NOT_FOUND` | show the message; clear the key |
| `INSUFFICIENT_STOCK` | show the message; clear the key; refresh stock |
| `IDEMPOTENCY_CONFLICT` | explain the key conflict; clear the key |
| network / 500 / `UNKNOWN` | “Purchase result is uncertain. Retry the same request.”; keep the key |

## Phase 2 — Verification Strategy

1. **Schema**: apply `0001` + `0002` to a fresh isolated D1; assert the virtual table and the three triggers exist; confirm `0001` is unchanged.
2. **FTS script** (`npm run test:fts`): apply `0001`, seed, then `0002`; assert backfill (`database` → rowids 1,2 ordered by rowid), insert (`Quantum Database`), update (`Distributed Database`), delete, stock-only update, and rebuild idempotence. Save `evidence/tests/lab2-fts.txt`.
3. **SQL evidence**: before/after purchase queries; constraint violations (`stock = -1`, duplicate key, `qty = 0`, FK); `EXPLAIN QUERY PLAN` for `LIKE` vs FTS `MATCH`. Save under `evidence/sql/`.
4. **Unit**: `buildFtsQuery` for spaces, punctuation, quotes, `OR`, `NEAR`, `*`, Unicode letters, empty input.
5. **Integration phase A** (`WRITES_ENABLED=false`): valid purchase → 403 `WRITES_DISABLED`; catalog still readable; no order, stock unchanged (post-suite DB assertion).
6. **Integration phase B** (`WRITES_ENABLED=true`): AC-ORDER-01, 02, 04, 05, 06, 07, 09; price authority; `mode=like` regression; `mode=fts` (compare result sets, because `bm25` order is relevance order, not `id` order); unknown mode; punctuation-only FTS.
7. **Concurrency**: 20 trials, two `Promise.all` POSTs per trial on distinct books; exactly one 201/one 409; stock 0; replay of the winning key returns 200 with the same order; post-suite DB assertion confirms one order/item/event per winning key and none for the losing key.
8. **Negative control** (`npm run test:negative`): 20 trials each for A and B with the test Worker and the barrier; record overselling, partial writes and correct trials. Experiment C uses the real endpoint results from the concurrency test. Save JSON and Markdown.
9. **UI**: PurchaseForm success, pending state, retry key reuse, error mapping, receipt values, mode selector, inventory refresh; keep all Lab 1 UI tests.
10. **Browser**: purchase on the local dev Worker; receipt; stock refresh; reload; sold-out rejection; same-key replay via curl; screenshots and Network panel.
11. **Final**: `typecheck`, `build`, `test:unit`, `test:ui`, `test:fts`, `test:integration`, `test:negative`; update traceability, wiki and `docs/negative-control-report.md`; tag `core-a` only after all required evidence is real.

## Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Two Worker phases share one D1 state | start/stop sequentially, same `name` and `database_id`; verify stock/orders after each phase |
| Concurrent CLI reads while Worker runs | no CLI reads during the Worker phases; JSONL outcomes + post-suite assertions |
| Wrangler `--json` shape changes | aggregate SQL returns `json_group_array(json_object(...))` in one cell; parse that, fail with raw output otherwise |
| Vitest file parallelism corrupts shared D1/JSONL | `fileParallelism:false` in the integration config |
| FTS `title`/`author` ambiguity in a join | qualified `b.` columns in the FTS query |
| FTS syntax injection | tokenization + quoting; `MATCH` value bound; unit tests for `"`, `*`, `OR`, `NEAR` |
| Zero-row `UPDATE` silently succeeds | rely on `CHECK`; test stock 0 and `qty > stock` |
| Duplicate key race | post-rollback lookup; concurrency test uses unique keys and one book per trial |
| Negative-control schema drift | derive A from `0001` by exact replacement; fail loudly if the block is absent |
| Barrier does not release (isolate reload) | barrier timeout returns 500; the script reports a failed experiment instead of a false pass |
| FTS5 breaks `d1 export` | document in `data-model.md`; rebuild from `books`; Time Travel for Lab 4 |
| Node 26 + Wrangler `--file` | keep `--command=` everywhere (DD-007) |
| Stock replenished before diagnosis | accepted 500 instead of 409; documented in spec and data-model |

## Out of Scope

Queues, Workers AI, Vectorize, semantic search, RAG (Lab 3); persistent request-key recovery across reload; multi-book orders; real payments/authentication; Durable Objects; remote D1/deployment; individual extension implementation.
