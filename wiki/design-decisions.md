# Design decisions

Each entry records the requirement/AC, alternatives, rationale, spec path and the
evidence that exists **in this repository**. Dates before 2026-12-15 are the
specification/approval dates carried by the starter; the execution date for every
local check here is 2026-12-15.

## DD-001 — D1 is the source of truth
Status: course baseline (`AGENTS.md`).
D1 stores prices, inventory and orders. React only renders values returned by Worker
APIs. Workers AI or Vectorize may rank books but must never supply price or stock.
Evidence: `AGENTS.md`, `docs/course-plan.md` §3.1.

## DD-002 — Single main agent
Status: course baseline.
The project is selected through an absolute path in the main workspace `AGENTS.md`
registry. No separate agent or bot for this project.
Evidence: `docs/main-agent-registry.md`.

## DD-003 — Same-origin full-stack architecture
Status: course baseline, implemented by the starter.
`public/` assets and `/api/*` are served by the same Worker, so the browser uses
relative paths (`fetch('/api/...')`) and no CORS or hard-coded API host is required.
Evidence: `wrangler.jsonc` (`assets.run_worker_first`), `client/api.ts`.

## DD-004 — Integer money representation
Status: implemented in `0001_initial.sql`.
Amounts are stored as integer cents (`price_cents`, `unit_price_cents`) to avoid
floating-point rounding; `order_items.unit_price_cents` is an immutable purchase-time
fact, separate from the current catalog price.

## DD-005 — Node 22, as `package.json` requires
Status: resolved.
`package.json` declares `engines: >=22 <23`; this machine runs **Node v22.23.5**
(`evidence/setup/tool-versions.txt`), so no deviation is needed. The previously
observed Node 26 host is not used here.

## DD-006 — Lockfile
Status: accepted.
`package-lock.json` is committed; `npm ci` was executed here and installed 193 packages
from it (`evidence/setup/build.txt` transcript starts with the install). The lockfile
is not hand-edited.

## DD-007 — `seed:local` passes SQL through `--command`
Status: workaround, kept.
`npm run seed:local` runs `scripts/d1-exec.mjs`, which reads the committed
`sql/seed.sql` and `sql/seed-lab3.sql` and passes each as a single `--command=<sql>`
argument, because `d1 execute --file` is unreliable with this Wrangler version. The
`=` form is required because the files start with a `--` comment that yargs would
otherwise parse as a flag. Evidence: `evidence/sql/lab1-seed.txt`.

## DD-008 — Search contract: literal substring, escaped wildcards, LIMIT 10
Status: approved in `specs/001-catalog-search/spec.md`.
`LOWER(title) LIKE ? ESCAPE '!' OR LOWER(author) LIKE ? ESCAPE '!'` with `%`/`_`/`!`
escaped, `ORDER BY id LIMIT 10`. The pattern is a bound parameter twice; no user text is
concatenated into SQL. Leading-wildcard `LIKE` cannot use a B-tree index, so the query
plan shows `SCAN books`; a title/author index would not help and is deliberately absent.
Evidence: `src/routes/catalog.ts`, `tests/integration/catalog.test.ts`,
`evidence/search/search-eval.txt` (query plans).

## DD-009 — Individual extension: University Textbook Store
Status: approved and implemented (`specs/004-individual-extension/spec.md`, CHG-002).
`courses` 1:N `course_books` N:1 `books` gives a genuine many-to-many with composite
primary key `(course_id, book_id)`, two foreign keys and a unique course code. It cannot
be a column on `books` without violating 1NF.
Alternatives rejected: used-book marketplace (double-sale risk), reviews with AVG
aggregation.
Evidence: `docs/proposal.md`, `migrations/0004_extension.sql`,
`evidence/browser/course-db301-required.jpeg`.

## DD-011 — CHG-001: keyword is trimmed before validation
Status: approved and implemented.
A padded query (`"  database  "`) now behaves like `database`, the 1–100 character rule
applies to the trimmed value, internal spaces are kept (`alex kim`), and a
whitespace-only query returns 400 `INVALID_INPUT`. Three regression tests pin it.
Alternatives rejected: leave as is (a stray space silently hides results); trim inside
SQL (empty result would be indistinguishable from invalid input).
Evidence: `evidence/api/api-search-whitespace-after.txt`,
`api-search-whitespace-only-400.txt`, `api-search-alex-kim.txt`, `docs/changes.md`.

## DD-012 — FTS5 external-content index with opt-in `mode=fts`
Status: approved and implemented.
`books_fts` is an FTS5 external-content table over `title` and `author`, kept in sync by
three triggers and backfilled with `rebuild`. Search keeps `mode=like` as the default so
Lab 1 behaviour is unchanged; `mode=fts` is explicit and the UI selector sends the
chosen mode. External content avoids duplicating price/stock and guarantees reads return
current `books` values.
Rejected: replacing LIKE silently (breaks approved Lab 1 behaviour); indexing
description (spec limits FTS to title/author).
Limitation: FTS5 tables break `wrangler d1 export`; recovery is rebuild from `books`
(Time Travel in Lab 4).
Evidence: `migrations/0002_fts.sql`, `src/services/search.ts`,
`evidence/tests/lab2-fts.txt`, `evidence/api/api-search-fts.txt`.

## DD-013 — One batch, CHECK as the stock guard, post-rollback diagnosis
Status: approved and implemented.
Order, stock decrement, item and outbox row are written in one `db.batch`. The decrement
has no `AND stock >= ?` predicate: `CHECK (stock >= 0)` is the single integrity guard.
The unique `request_key` provides idempotency; the same key and payload returns the
stored receipt with HTTP 200, a changed payload returns 409. A failed batch is diagnosed
with parameterized reads, not by parsing D1 error text.
Rejected: read-then-write across awaits (proven unsafe by the negative control);
parsing D1 messages (unstable text).
Accepted limitation: stock replenished before diagnosis produces 500 instead of 409.
Evidence: `src/services/purchase.ts`, `evidence/tests/lab2-db-assertions.txt`,
`evidence/tests/lab2-negative-control.json`.

## DD-014 — Two-phase integration runner and a test-only negative control
Status: implemented.
Phase A starts the isolated Worker with `WRITES_ENABLED=false` and runs the write guard
plus read-only suites; phase B restarts it with `true` on the same isolated D1 state for
purchases, FTS and 20 concurrency trials. Tests append one JSONL record per outcome and
`scripts/assert-lab2-db.mjs` queries the database only after both Workers stop. The
negative control derives schema A from `0001_initial.sql` by exact replacement of the
stock CHECK and runs the same two-request shape with a barrier; experiment C reuses the
real endpoint.
Rejected: one Worker with writes enabled for everything (cannot prove the 403 guard);
CLI queries during a live Worker (concurrent D1 access).
Evidence: `scripts/test-integration.mjs`, `scripts/assert-lab2-db.mjs`,
`scripts/negative-control.mjs`, `docs/negative-control-report.md`.

## DD-015 — Transactional outbox plus inbox deduplication
Status: approved and implemented.
The order, its item, the stock decrement and the `order_events` row are already one
batch (DD-013). Publication is a **separate** `send` followed by a conditional
`UPDATE ... WHERE published_at IS NULL`; a crash between the two only duplicates a
message. The consumer inserts the event id into `processed_events`, updates `sales_daily`
and marks the outbox row in a single three-statement `db.batch`, so a retried message
cannot double-count. The inbox row — not the outbox column — is the "already processed"
signal.
Rejected: publishing inside the purchase batch (a Queue call is not transactional with
D1); trusting `published_at` alone (a crash after send would double-count).
Evidence: `migrations/0003_events.sql`, `src/services/outbox.ts`,
`src/queue/consumer.ts`, `evidence/tests/lab3-db-assertions.txt`,
`evidence/browser/dev-server-8790.log` (`QUEUE bookstore-2024077-order-events 1/1`).

## DD-016 — Bounded cron drain, with a missing binding as a controlled failure
Status: implemented.
`scheduled()` is a no-op unless `WRITES_ENABLED === 'true'`, then drains at most 50
unpublished `order.created` events; each event is caught separately so one failure
cannot block the batch. `publishOrderEvent` checks `hasOrderQueue(env)` and throws
`DependencyError`, because the Lab 1/2 local configuration has no producer.
Rejected: draining unbounded (cron time budget); letting one failure abort the loop
(starvation).
Limitation and real-account check: `wrangler dev` does not trigger scheduled events, so
the local drain is exercised through the exported hook in tests; on the deployed Worker
during the 2026-12-15 write window, a controlled `UPDATE order_events SET published_at =
NULL WHERE id = 1 AND processed_at IS NOT NULL` (1 change) left event 1 unpublished, and
the next real `*/5` tick set `published_at = 2026-12-15 13:00:30` while `processed_at
12:57:07`, processed rows 1 and `sales_qty` 1 stayed unchanged. That is a controlled
simulation of a crash between send and mark, not a natural crash and not a forced
consumer failure (`evidence/deployments/write-window-cron-drain.txt`, `final-remote-d1.txt`).
Evidence: `src/index.ts`, `src/services/outbox.ts`, `tests/unit/outbox.test.ts`.

## DD-017 — Vector id is `String(book.id)`; two indexes, one semantic path
Status: implemented.
The vector id is the D1 primary key as a string, so a match can be hydrated with a
parameterized `IN` query on `books`. Prices and stock are **always** re-read from D1
after the vector query. `bookstore-2024077-books-dev` is for experiments,
`bookstore-2024077-books-demo` for the demonstration. Reindexing writes 384-dimension
cosine vectors built from title, author, category and description.
Rejected: storing price/stock in vector metadata (two sources of truth); one shared
index (a reindex experiment would change the demo).
Real-account note: during the 2026-12-15 write window `POST /api/dev/reindex` returned
`{"indexed":6}`; immediate `vectorize info` polling showed 0 vectors, then 6 vectors
(IDs 1–6, dimensions 384, mutation processed `2026-12-15T12:54:30.872Z`) — index
visibility is eventually consistent as expected. After the student restored the
read-only deployment the demo index still holds 6 vectors and the semantic route returns
real ranked D1-hydrated books (`evidence/deployments/write-window-index.txt`,
`restore-vectorize-info.txt`, `remote-ai-real.txt`).
Evidence: `src/services/indexing.ts`, `src/services/retrieval.ts`,
`src/routes/semantic.ts`, `wrangler.jsonc`.

## DD-018 — Rate limit before any AI work; fake and real evidence are labelled separately
Status: implemented locally against a fake binding.
`AI_LIMITER` (10 requests / 60 s) is checked before the embedding and the generation
call, so a rejected request performs no AI work and returns 429 `RATE_LIMITED`. Because
`wrangler dev --local` cannot run the remote AI/Vectorize bindings, local evidence uses a
test-only Worker with deterministic fakes; those results are labelled "local fakes".
The real binding burst was measured on the deployed Worker twice: with the empty index,
12 sequential calls after 125 s of no AI calls gave 11 × `200` and then `429 RATE_LIMITED`
from call 12 (rejection 48–66 ms vs ~425–627 ms allowed; `remote-rate-limit-clean.txt`,
`remote-rate-limit.txt`); with the populated index after ≥125 s idle, 12 sequential
`GET /api/books/semantic?q=database` calls gave 11 × `200` (854 ms first, then ~459–594 ms;
mean 542 ms) and call 12 `429` in 12 ms, first `200` body having five hydrated books with
scores starting `1:0.76602435` and stock 4 from D1 (`remote-rate-limit-populated.txt`).
The configured `limit: 10` per 60 s accepted 11 requests both times — recorded as
observed, not changed.
Rejected: limiting after generation (the cost is already paid); reporting fake output as
real AI.
Evidence: `src/services/rate-limit.ts`, `tests/workers/lab3-worker.ts`,
`evidence/api/lab3-api-check.txt`.

## DD-019 — CHG-002: required textbooks by default, optional books behind `?all=true`
Status: approved and implemented.
`course_books.required` is a `CHECK (required IN (0,1))` flag.
`GET /api/courses/:id/books` returns required links only; `?all=true` returns every
linked book; any other `all` value is 400 `INVALID_INPUT`. `POST /api/courses/:id/books`
is write-guarded, parameterized and maps a composite-key violation to 409
`DUPLICATE_LINK` after a post-rollback diagnosis rather than by parsing error text.
Rejected: a nullable "type" column with free text (needs normalization); filtering in
React (D1 must own the contract).
Evidence: `migrations/0004_extension.sql`, `src/services/courses.ts`,
`evidence/api/api-course-1-books.txt`, `api-course-1-books-all.txt`.

## DD-020 — Request-key-scoped status, identical 404 for every rejection
Status: implemented and verified in the browser.
`GET /api/orders/:id/status` requires `X-Request-Key`; missing, wrong, unknown-order and
malformed-id cases all return the **same** 404 `ORDER_NOT_FOUND` body, so the endpoint
cannot be used to enumerate orders or probe key validity. The key is never logged and
React only sends the key from the receipt it already owns.
Rejected: 401/403 for a wrong key (confirms the order exists); echoing the key in errors.
Evidence: `src/services/status.ts`, `tests/integration/status.test.ts`,
`evidence/api/lab3-local-checks.txt` (200 with the right key, three identical 404s).

## DD-021 — Deployed read-only after a deliberate write window; demo index separate from dev
Status: **executed** (2026-12-15).
The live target is `https://online-bookstore-2024077.2024077-f08.workers.dev` on account
`f0811a52…`, with D1 `bookstore-2024077-db`, Queue `bookstore-2024077-order-events` and
the Vectorize demo index `bookstore-2024077-books-demo`; the `-dev` index exists but is
not bound. Deployment history: initial read-only `9b4183b8…` (11:34:23Z); student-opened
write window `213cfb54-44ee-4c94-9d9f-e08f15df6599` (12:53:24Z, `WRITES_ENABLED=true`,
`AI_INDEXING_ENABLED=true`, `MIN_SEMANTIC_SCORE=0.5`); student-restored read-only
`ac1e7c9c-a67f-46bc-99b2-b2768a2a197a` (13:11:24Z, `WRITES_ENABLED=false`,
`AI_INDEXING_ENABLED=false`, `MIN_SEMANTIC_SCORE=0.5`). On the restored deployment
`POST /api/orders` and `POST /api/dev/reindex` answer `403 WRITES_DISABLED`, while the AI
routes answer from the populated demo index and stay bounded by `AI_LIMITER` (10/60,
namespace `2024077`, observed allowing 11 before 429).

During the write window the agent executed the planned checks: `POST /api/dev/reindex`
`200 {"indexed":6}`, 6 vectors IDs 1–6 visible; a real order #1 `201` with Queue
round-trip `pending` → `processed` and remote D1 proof (one order/item/event/processed/
sales row, stock `4/3/8/7/4/0` sum 26); and a controlled deployed `*/5` cron drain
(reset event 1 `published_at = NULL`, next tick set `published_at 13:00:30`, processed
row and `sales_qty` unchanged). After the restore: read-only smoke, status scoping
(right key `200`, wrong/no key/unknown id identical `404 ORDER_NOT_FOUND`), real semantic
Q5/Q4 `200` with scores and 16/16 D1 hydration `MATCH`, real recommendation `200` in
2439 ms with non-empty answer and D1-matched book 1, full three-method search evaluation
(`SEARCH_EVAL_REMOTE` set: LIKE 5.72 ms, FTS5 5.62 ms, vector 543.64 ms, n=30 each,
`failures: 0`; the `0.6` re-run: LIKE 8.03 ms, FTS5 7.57 ms, vector 529.03 ms, Q6 empty
on 5/5 trials) and populated-index burst 11 × `200` then `429` in 12 ms
(`evidence/deployments/write-window-*.txt`, `restore-*.txt`, `final-remote-d1.txt`,
`remote-ai-real.txt`, `remote-rate-limit-populated.txt`, `evidence/search/`).
Rejected: keeping writes enabled for the demo (public write surface); pointing the demo
at the `-dev` index (experiments would change the demo); a permanent manual drain
endpoint.
Status of evidence: Time Travel bookmarks are captured pre-window
(`00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978`) and final
(`0000000e-00000000-00005142-1e7a670f477d4f03188a28c01bafbc78`); restore was not
attempted by design. **Still Not run on the deployment**: forced remote queue retry
(AC-EVT-03; local fakes remain the evidence), deployed browser rendering of real AI cards
(API-level checks ran). The out-of-domain recommendation on the populated index was
executed after the `0.6` redeploy and returned
`{"answer":"No relevant verified books found.","books":[]}` (`redeploy-06-remote.txt`).
Threshold observation: Q6 `zzznomatch` returned five books at 0.5149–0.5444 under
the deployed `MIN_SEMANTIC_SCORE=0.5`; that measurement led to CHG-004, approved
2026-12-16, which sets the default to 0.6 in config, code, spec and tests. The student
redeployed it (version `ecbc87c3…`); Q6 is now empty on 5/5 trials.

## DD-022 — Generation model is replaceable; the parser must accept several envelopes
Status: approved (CHG-003), implemented.
The originally planned `@cf/meta/llama-3.1-8b-instruct` was deprecated by Cloudflare and
the real call returned error 5028 on the sample account. The approved replacement is
`@cf/meta/llama-3.3-70b-instruct-fp8-fast`: same Meta instruct family, same `messages`
input, prices and stock still read from D1 after generation. The replacement also
changed the response envelope (`{response: <object>, choices: [{message:
{content: "<json>"}}]}`), so `extractModelOutput` accepts the legacy string form, the
parsed object form and the OpenAI-compatible form before the existing validators run.
`max_tokens: 512` and `temperature: 0.2` are pinned because the Workers AI default of
256 output tokens truncates the JSON body.
Rejected: parsing only `response` (the deployed attempt silently returned the safe
no-match); trusting the model to emit a fixed schema without validation.
Evidence: `src/services/recommendation.ts`, `tests/unit/recommendation.test.ts`,
`docs/ai-error-analysis.md` entries 1–2, `docs/changes.md` CHG-003. The deprecated model
error itself happened on the **sample** account. On our deployment, after the write
window populated the demo index, the restored read-only Worker answered
`POST /api/recommendations` with `200` in 2439 ms, a non-empty grounded answer and book 1
with `priceCents 3900` / `stock 4` matching `/api/books/1` from D1
(`evidence/deployments/remote-ai-real.txt`), so the CHG-003 replacement model path is
verified on the real account; the `5028` error itself was not re-observed here.
