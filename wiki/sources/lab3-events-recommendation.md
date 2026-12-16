# Lab 3 - events, semantic search, RAG and extension (source note)

Derived page. Authoritative outputs live in `evidence/tests/`, `evidence/api/`,
`evidence/sql/`, `evidence/browser/` and `docs/ai-error-analysis.md`; requirements live
in `specs/003-events-recommendation/spec.md` and
`specs/004-individual-extension/spec.md`.

## Approved scope

- Transactional outbox with a Queue consumer, an inbox (`processed_events`), the
  `sales_daily` projection and a bounded cron drain.
- Request-key-scoped `GET /api/orders/:id/status`; wrong, missing, unknown and malformed
  inputs share one 404 `ORDER_NOT_FOUND`.
- Semantic search over a Vectorize index, with price and stock always re-read from D1.
- Grounded recommendation: the model may propose ids only; unknown ids are dropped and no
  relevant match returns an explicit 200 no-match answer.
- `AI_LIMITER` (10 requests / 60 s) is checked before any AI work.
- Extension (CHG-002): `courses` + `course_books` M:N, required textbooks by default,
  `?all=true` for optional ones.

## Schema (`migrations/0003_events.sql`, `0004_extension.sql`)

- `processed_events(event_id PRIMARY KEY, processed_at)` is the idempotency record;
  `sales_daily(day, book_id, qty_sold)` has a composite primary key and `qty_sold >= 0`.
- A partial index `idx_order_events_unpublished` covers `order_events` rows where
  `published_at IS NULL AND event_type = 'order.created'`; `0001_initial.sql` and its
  `mode=like` default were not edited.
- `courses(id, code UNIQUE, title)` and `course_books(course_id, book_id, required CHECK
  (required IN (0,1)))` with a composite primary key and two foreign keys. The M:N cannot
  be a column on `books` without breaking 1NF.
- `wrangler d1 export` still cannot dump the FTS5 virtual table; that limitation is
  unchanged and recorded in DD-012.

## Worker

- `src/services/purchase.ts` keeps the single atomic batch and then publishes after
  commit; a publish failure is caught and never changes the `201` receipt.
  `src/services/outbox.ts` checks `hasOrderQueue` and marks `published_at` only after a
  successful send.
- `src/queue/consumer.ts` treats a duplicate inbox row as a no-op and applies inbox
  insert + `sales_daily` upsert + outbox mark in one three-statement batch; otherwise it
  rethrows so the message is retried.
- `scheduled()` is a no-op unless `WRITES_ENABLED === 'true'`; then it drains at most 50
  events, one catch per event.
- `src/services/retrieval.ts` keeps ids in vector-score order, drops malformed/stale ids
  before the threshold, and hydrates with a parameterized `IN` query.
  `src/services/recommendation.ts` filters unknown ids, collapses duplicates and returns
  the explicit no-match shape without calling the model.
- `src/services/indexing.ts` writes 384-dimension cosine vectors under `String(book.id)`;
  `bookstore-2024077-books-dev` and `-demo` stay separate.

## React

`OrderEventStatus` sends the stored `X-Request-Key` only on a manual refresh.
`SemanticSearch` ignores a stale response that resolves after a newer query and separates
"no results" from a dependency error. `RecommendationPanel` labels the answer as an AI
suggestion and renders D1 price/stock, including sold out. `ExtensionPanel` defaults to
required textbooks and sends `?all=true` only when the checkbox is on.

## Actual results (2026-12-15, local)

| Check | Result | Evidence |
|---|---|---|
| Typecheck | exit 0 (src, client, tests) | `evidence/setup/typecheck.txt` |
| Build | `app.js` 202.9 kb | `evidence/setup/build.txt` |
| Unit | 28/28 across 6 files | `evidence/tests/unit.txt` |
| UI | 25/25 across 4 files | `evidence/tests/ui.txt` |
| FTS5 regression | 12 checks PASS, Lab 2 behaviour unchanged | `evidence/tests/lab2-fts.txt` |
| Integration | phase A 22/22, phase B 45/45, phase C 38/38 | `evidence/tests/integration.txt` |
| D1 assertions | 9 PASS: inbox consistency, projection equality, status fixtures, M:N integrity | `evidence/tests/lab3-db-assertions.txt` |
| Direct HTTP | 35 PASS incl. 403 guard, 404 scoping, 400/503, 429, 409 | `evidence/api/lab3-api-check.txt` |
| Negative control | PASS, Lab 2 detection retained | `evidence/tests/lab2-negative-control.json` |
| Browser journey | order #1, qty 1, $39.00, stock 5→4, pending → processed | `evidence/browser/order-pending.jpeg`, `order-processed.jpeg` |
| Queue round-trip | `QUEUE bookstore-2024077-order-events 1/1 (47ms)` | `evidence/browser/dev-server-8790.log` |
| Idempotency | 200 replay / 409 conflict / 3 × 404 / 409 sold out | `evidence/api/lab3-local-checks.txt` |
| Semantic + RAG | 503 `DEPENDENCY_UNAVAILABLE` locally, constant message | `evidence/api/lab3-ai-unavailable.txt`, `semantic-503.jpeg` |
| Extension UI | DB301 required 2, all 3 (optional sold out), `EMPTY` message | `evidence/browser/course-*.jpeg` |
| T408 browser pass (2026-12-16) | default `GET /api/courses/1/books` ids `[1,2]`, `?all=true` ids `[1,2,6]`; rendered `$39.00/5`, `$32.00/3`, `$42.00/Sold out`; direct SQL matches both scopes | `evidence/browser/network-courses-t408.txt`, `lab3-courses-t408.txt`, `lab3-courses-t408.sql`, `course-db301-*-t408.jpeg` |

Evidence boundary: AI, Vectorize, Queue and the rate limiter are deterministic local
fakes in phase C, because `wrangler dev --local` disables remote bindings. The browser
journey did use the real local Worker, the real local D1 and the local Queue simulator,
but not the real AI services.

## Deployed real-account checks (2026-12-15, `https://online-bookstore-2024077.2024077-f08.workers.dev`)

Deployment history: initial read-only `9b4183b8-38fa-4b61-bc7b-5fb35a4dca56` (11:34:23Z);
deliberate write window `213cfb54-44ee-4c94-9d9f-e08f15df6599` (12:53:24Z,
`WRITES_ENABLED=true`, `AI_INDEXING_ENABLED=true`); student-restored read-only
`ac1e7c9c-a67f-46bc-99b2-b2768a2a197a` (13:11:24Z, `WRITES_ENABLED=false`,
`AI_INDEXING_ENABLED=false`, `MIN_SEMANTIC_SCORE=0.5`), and the approved CHG-004
redeploy `ecbc87c3-3346-4c4f-b0d2-44a37d976f10` (2026-12-16T02:25:19.611Z,
`MIN_SEMANTIC_SCORE=0.6`) - `deploy-history-final.txt`,
`write-window-deploy.txt`, `restore-read-only-deploy.txt`, `redeploy-06-status.txt`,
`redeploy-06-history.txt`.

| Check | Result | Evidence |
|---|---|---|
| Baseline before write window | demo index empty; remote D1 6 books, 0 orders/events/processed/sales, stock sum 27 (`5/3/8/7/4/0`) | `evidence/deployments/write-window-before.txt` |
| Demo-index population (write window) | `POST /api/dev/reindex` `200 {"indexed":6}` at 12:54:26Z; `vectorize info` shows `vectorCount 6`, IDs `1`–`6`, dimensions 384, mutation processed `2026-12-15T12:54:30.872Z`; immediate poll saw 0 before the mutation processed | `write-window-reindex.txt`, `write-window-index.txt`, `restore-vectorize-info.txt` |
| Real purchase + Queue round-trip | `POST /api/orders` body `{"customerId":1,"bookId":1,"qty":1,"requestKey":"write-window-20261215-order-01"}` → `201` in 1091 ms, receipt `orderId 1`, `unitPriceCents 3900`, `totalCents 3900`; `GET /api/orders/1/status` with `X-Request-Key` `200 {"status":"pending"}` at 12:57:00.781Z then `200 {"status":"processed"}` at 12:57:06.437Z | `write-window-order.txt` |
| Remote D1 after order #1 | one order id 1 key `write-window-20261215-order-01`; `order_items (1,1,1,3900)`; `order_events` id 1 `published_at 12:57:01`, `processed_at 12:57:07`; `processed_events` event 1; `sales_daily` `2026-12-15` book 1 `qty_sold 1`; stock `4/3/8/7/4/0` sum 26; summary equality orders 1, processed_events 1, sales_rows 1, processed_order_qty 1, sales_qty 1 | `write-window-d1.txt`, `final-remote-d1.txt` |
| Deployed `*/5` cron drain (controlled) | 12:58:13Z `UPDATE order_events SET published_at = NULL WHERE id = 1 AND processed_at IS NOT NULL` (1 change); before tick `published_at null`, `processed_at 12:57:07`, `processed_rows 1`, `sales_qty 1`; after tick observed 13:00:32Z: `published_at 13:00:30`, `processed_at 12:57:07`, processed rows 1, `sales_qty` 1 unchanged — `RESULT: DRAINED`; duplicate delivery did not double-count | `write-window-cron-drain.txt` |
| Restored read-only smoke | health `200 {"status":"ok","d1":1}`; `GET /api/books/1` `priceCents 3900`, `stock 4`; `POST /api/orders` and `POST /api/dev/reindex` `403 WRITES_DISABLED`; index still 6 vectors | `restore-read-only.txt`, `restore-vectorize-info.txt` |
| Status scoping with real order | right key `200 {"status":"processed"}`; wrong key, no key and unknown id 9999 → identical `404 ORDER_NOT_FOUND` body | `restore-status-scoping.txt` |
| Real Workers AI + Vectorize semantic search (populated index) | Q5 `beginner relational database` `200` in 1060 ms ids `1,2,6,5,3` scores `1:0.8178322, 2:0.6777489, 6:0.6250599, 5:0.5968776, 3:0.5166597`; Q4 `normalization ERD` `200` ids `2,1,6,5,3` scores `2:0.72588485, 1:0.5476629, 6:0.5392227, 5:0.53199613, 3:0.50098324`; Q6 `zzznomatch` `200` five books `5:0.54435813, 1:0.5382374, 6:0.52886546, 2:0.5181697, 4:0.51490587` at threshold 0.5; 16/16 returned cards matched `/api/books/:id` on `priceCents`/`stock` | `remote-ai-real.txt` |
| Real recommendation / CHG-003 generation | `POST /api/recommendations` `{"question":"Which book is best for a beginner in relational databases?"}` → `200` in 2439 ms; `{"answer":"For a beginner in relational databases, an introductory book is recommended.","books":[{"id":1,…,"priceCents":3900,"stock":4}]}`; `/api/books/1` re-check `MATCH` - replacement-model path verified on the real account | `remote-ai-real.txt` |
| Redeploy `0.6` re-check (2026-12-16) | version `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`; Q1 `database` → `1,2,6`, Q2 `alex kim` → `6,1`, Q3 `sql` → `1,6,2`, Q4 `normalization ERD` → `2`, Q5 `beginner relational database` → `1,2,6`, Q6 `zzznomatch` → `{"books":[]}`; relevant recommendation `200` in 1541 ms with book 1 `3900`/stock 4; out-of-domain recommendation `{"answer":"No relevant verified books found.","books":[]}`; 3/3 hydration `MATCH` | `redeploy-06-remote.txt` |
| Real rate limiter (populated index) | ≥125 s after previous AI call, 12 sequential semantic calls: 11 × `200` (854 ms first, then ~459–594 ms; mean 542 ms), call 12 `429` in 12 ms; first `200` body had five real scored books with stock 4 from D1; configured `limit: 10`, observed 11 | `remote-rate-limit-populated.txt` |
| Initial read-only smoke (history) | health `200 {"status":"ok","d1":1}`; 6 books stock `5/3/8/7/4/0`; `POST /api/orders` `403 WRITES_DISABLED`; static 3 × `200` | `evidence/deployments/smoke-read-only.txt`, `remote-static.txt` |
| Empty-index AI checks (history) | semantic `200 {"books":[]}`; recommendation `200 {"answer":"No relevant verified books found.","books":[]}`; real 12-call burst after 125 s idle 11 × `200` then `429 RATE_LIMITED` (rejection 48–66 ms) | `remote-semantic.txt`, `remote-recommendation.txt`, `remote-rate-limit-clean.txt` |
| Time Travel bookmarks | pre-window `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978`; final `0000000e-00000000-00005142-1e7a670f477d4f03188a28c01bafbc78`; restore not attempted | `time-travel.txt`, `time-travel-final.txt` |

## Not run

| Check | Reason |
|---|---|
| Forced remote queue retry (AC-EVT-03) | No safe failure injection was executed; local fakes prove committed-event, `DependencyError` and retry paths. Real Queue round-trip and controlled cron drain ran without forcing a consumer failure |
| Deployed browser rendering of real AI cards | Deployed AI routes were checked at HTTP/API level (`remote-ai-real.txt`); deployed browser session rendering the cards was not captured |
| Out-of-domain recommendation on populated index | Executed on the redeployed `0.6` Worker: `200 {"answer":"No relevant verified books found.","books":[]}` (`redeploy-06-remote.txt`); no longer unrun |
| `wrangler dev --remote` | Not attempted; the deployment is the real-account target |
| Time Travel restore | Irreversible; only the bookmarks were read |
| Mobile viewport, throttling, screen-reader output; concurrent/load tests | Not attempted, not claimed |

The deprecated-model incident (Cloudflare error `5028`) and the CHG-003 parser change are
recorded in `docs/ai-error-analysis.md` and `wiki/design-decisions.md` DD-022. That error
was observed on the **sample** account; on our deployment after the write window populated
the demo index, the replacement model answered the real recommendation request normally
(`200`, non-empty answer, book 1 D1-matched — `evidence/deployments/remote-ai-real.txt`),
so the real-account CHG-003 check is done; the `5028` error itself was not re-observed
here.

## Review answer

Why does the extension need this structure? A book belongs to many courses and a course
has many books, so the relationship itself carries data (`required`). A `course_id`
column on `books` would force one course per book and duplicate course data, violating
1NF; `course_books` with `(course_id, book_id)` as the key models the M:N and makes
duplicate linking impossible at the storage layer.

How is correctness known? The 35 direct-HTTP checks compare responses with D1 reads,
`scripts/assert-lab3-db.mjs` proves the projection equals the processed `order_items`
sum, and the integration suites cover the failure paths (duplicate message, unknown
course, stale vector id, unknown model id, 429 before AI work).

## Links
- [[test-results-and-lessons]]
- [[design-decisions]]
- [[log]]
- [[lab2-purchase]]
- [[lab1-catalog-search]]
