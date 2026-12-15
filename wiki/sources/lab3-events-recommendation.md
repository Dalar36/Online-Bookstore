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
| Unit | 27/27 across 6 files | `evidence/tests/unit.txt` |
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

Evidence boundary: AI, Vectorize, Queue and the rate limiter are deterministic local
fakes in phase C, because `wrangler dev --local` disables remote bindings. The browser
journey did use the real local Worker, the real local D1 and the local Queue simulator,
but not the real AI services.

## Not run (needs the student's deployment)

| Check | Reason |
|---|---|
| Real Workers AI embedding + Vectorize semantic search | Remote binding only; local `wrangler dev` says "Binding AI needs to be run remotely" |
| Real RAG answer cards | Same |
| Real 10/60 burst (10 × 200 then 429) | Needs the deployed rate-limit binding |
| Deployed `*/5` cron drain | `wrangler dev` does not trigger scheduled events |
| Time Travel bookmark | Requires our own remote D1 |
| Indexing job against the demo index | Requires the deployed Worker plus one deliberate write window |

The deprecated-model incident (Cloudflare error `5028`) and the CHG-003 parser change are
recorded in `docs/ai-error-analysis.md` and `wiki/design-decisions.md` DD-022. That error
was observed on the sample account; reproducing it on ours is part of the future
deployment and is **Not run** here.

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
