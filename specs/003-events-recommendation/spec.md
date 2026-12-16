# Feature Specification: Recoverable Events, Semantic Search and Grounded RAG

**Feature Branch**: `feature/003-events-recommendation`

**Created**: 2026-12-08

**Status**: Approved 2026-12-08 (student decisions recorded below). Implemented and verified locally on 2026-12-08; the deployed run is recorded in `docs/deployment-report.md`. Requirements body unchanged.

**Input**: Session 3 / Lab 3 (Core B + individual extension): `docs/course-plan.md` §11 "Lab 3 — Core B and Individual Extension", the Session 3 handouts, and approved predecessors `specs/001-catalog-search/spec.md` (CHG-001) and `specs/002-purchase/spec.md`. Constitution: `.specify/memory/constitution.md`. D1 remains authoritative; the Queue, Vectorize, Workers AI and the React client never supply price or stock.

## Scope

| Area | In scope | Out of scope |
|---|---|---|
| Events | Outbox publication after commit, cron drain, idempotent Queue consumer, `processed_events`, `sales_daily`, request-key-scoped status | Exactly-once delivery, strict ordering, DLQ automation, manual public drain endpoint |
| Semantic search | Embedding + Vectorize top-k, threshold, D1 hydration, stale-ID filtering, React panel | Hybrid FTS+vector ranking (optional, not required), automatic vector sync on every D1 write |
| RAG | Grounded context from verified D1 rows, structured recommendation validation, D1 price/stock rendering, no-match and failure states | Free-form chat, model-generated prices/stock, hallucination guarantees |
| Security | Rate limiting / Access protection on AI endpoints, write guard on mutating operations | User authentication, per-user quotas, global budget enforcement |
| Extension | `courses` + `course_books` (M:N), `required` flag, course APIs, React panel | Enrolment, semesters, instructors, admin UI |

## User Scenarios & Testing *(mandatory)*

### User Story 1 — A committed order event is published, drained and retried (Priority: P1)

After a purchase commits, the Worker attempts to publish its `order.created` event to the Queue using the stable `order_events.id`. If publication fails, the order and the outbox row remain committed, the customer still sees a successful purchase, and the scheduled drain republishes unpublished events.

**Why this priority**: Core B begins with decoupling purchase latency from post-purchase processing without losing committed events.

**Independent Test**: Force `ORDER_QUEUE.send` to throw during purchase → HTTP 201, `published_at IS NULL`. Run the drain with the failure removed → the event is sent once and `published_at` is set. Run the drain again with nothing pending → no message, no row change.

**Acceptance Scenarios**:

1. **Given** a committed order, **When** publication succeeds, **Then** the Queue receives `{eventId}` where `eventId` is the stable `order_events.id`, and `published_at` becomes non-NULL.
2. **Given** a committed order and a failing Queue binding, **When** the purchase completes, **Then** the response is still the normal 201 receipt, the order/items remain, and `published_at` stays NULL.
3. **Given** unpublished events, **When** the scheduled drain runs, **Then** at most 50 events are sent in `id` order and each is marked only after a successful send.
4. **Given** no unpublished events, **When** the drain runs, **Then** no message is sent and no row changes.
5. **Given** a crash after send and before marking, **When** the drain or retry repeats, **Then** a duplicate message is delivered and remains safe (see User Story 2).

---

### User Story 2 — Duplicate delivery changes processed state and sales only once (Priority: P1)

The Queue may deliver the same event more than once. The consumer records the event ID in `processed_events` and updates `order_events.processed_at` and the `sales_daily` aggregate in the same atomic batch. A duplicate fails on the inbox primary key and rolls back the whole batch.

**Why this priority**: At-least-once delivery is the platform contract; the database effect must still be exactly once.

**Independent Test**: With one committed order of quantity 2 and event ID 101, call `processOrderEvent(env, 101)` twice. `processed_events` has one row and `sales_daily.qty_sold` is 2, not 4. Compare the full aggregate with `SELECT DATE(o.created_at), oi.book_id, SUM(oi.quantity) ... GROUP BY` → identical.

**Acceptance Scenarios**:

1. **Given** an unprocessed event, **When** it is consumed, **Then** one inbox row, one `processed_at`, and the day/book aggregate increases exactly once.
2. **Given** an already processed event, **When** it is delivered again, **Then** the batch fails on the inbox primary key, rolls back fully, the consumer acknowledges the duplicate, and `sales_daily` does not change.
3. **Given** a consumer batch failure before any inbox row exists, **When** the platform retries, **Then** processing eventually succeeds without losing the event.
4. **Given** all relevant events processed, **When** the aggregate is compared with committed `order_items`, **Then** `sales_daily` equals the sum grouped by day and book.
5. **Given** a permanently invalid message, **When** it cannot succeed after the documented retry limit, **Then** it is logged without corrupting `sales_daily`; no exactly-once claim is made.

---

### User Story 3 — Order status is visible only to the holder of the request key (Priority: P1)

The receipt shows a manual "Refresh status" control. The client sends `GET /api/orders/:id/status` with the original `X-Request-Key`. A matching pair returns `pending` or `processed`; a missing header, wrong key, unknown order or invalid id returns the same 404 body as a missing order.

**Why this priority**: Sequential order IDs are guessable; status must not become an enumeration oracle.

**Independent Test**: Purchase → status with the correct key returns `pending`; after consumption it returns `processed`. Wrong key, missing header and unknown order all return byte-identical 404 `ORDER_NOT_FOUND`. Direct SQL proves no order with that key exists.

**Acceptance Scenarios**:

1. **Given** an order and its original key, **When** status is requested before consumption, **Then** HTTP 200 `{"status":"pending"}`.
2. **Given** the event has been processed, **When** status is requested, **Then** HTTP 200 `{"status":"processed"}`.
3. **Given** a wrong key, missing key, unknown order or malformed id, **When** status is requested, **Then** HTTP 404 `ORDER_NOT_FOUND` with the same envelope as a missing order.
4. **Given** the status request, **When** the database is read, **Then** only parameterized SQL is used and no request key is returned or logged.

---

### User Story 4 — Semantic search returns ranked, existing D1 books (Priority: P1)

A customer types a natural-language description. The Worker embeds it, queries Vectorize for up to 10 matches, drops scores below the approved threshold, rejects malformed vector IDs, hydrates each remaining ID from D1 and preserves Vectorize ranking.

**Why this priority**: This is the first database-backed AI feature and the retrieval foundation for RAG.

**Independent Test**: With a fake Vectorize response `[{"id":"2","score":0.91},{"id":"999","score":0.88},{"id":"1","score":0.85},{"id":"invalid","score":0.80}]` and only books 1–2 in D1, the result is `[2, 1]`; changing book 2's price in D1 changes the returned `priceCents` without re-indexing.

**Acceptance Scenarios**:

1. **Given** a relevant query, **When** semantic search runs, **Then** HTTP 200 with D1 books in Vectorize score order.
2. **Given** a vector ID missing from D1 or not a positive integer, **When** results are hydrated, **Then** that match is dropped and no fabricated book appears.
3. **Given** a match below the threshold, **When** results are filtered, **Then** it is absent.
4. **Given** a changed price or stock in D1, **When** the same query runs, **Then** the current D1 values are returned, not indexed metadata.
5. **Given** an empty or whitespace-only `q`, **When** semantic search is requested, **Then** HTTP 400 `INVALID_INPUT`.
6. **Given** Workers AI or Vectorize is unavailable, **When** semantic search runs, **Then** HTTP 503 `DEPENDENCY_UNAVAILABLE` without leaking provider errors.
7. **Given** a slow earlier query, **When** a newer query resolves first, **Then** the older response cannot overwrite the latest UI result.

---

### User Story 5 — RAG recommends only verified D1 books with current price and stock (Priority: P1)

A customer asks which book to read. The Worker retrieves verified books, gives the model only IDs, titles, authors and descriptions in a delimited context, validates the model's structured recommendation IDs against the retrieved set, and attaches current D1 records. The UI labels the answer as an AI suggestion and renders price/stock only from D1.

**Why this priority**: It demonstrates grounding: the model proposes, D1 verifies and supplies commercial facts.

**Independent Test**: AI returns `[{"bookId":999,...},{"bookId":2,...},{"bookId":2,...}]` while retrieved IDs are `{1,2}` → only book 2 is returned once, with the current D1 price. Change book 2's price after retrieval but before rendering → the card shows the current D1 value. No matches → explicit no-match, no AI generation call. AI throws → 503.

**Acceptance Scenarios**:

1. **Given** a valid question and retrieved books, **When** the model returns valid recommendations, **Then** every returned `bookId` exists in the retrieved D1 set.
2. **Given** a model-generated ID outside the retrieved set, **When** validation runs, **Then** the ID is excluded.
3. **Given** a model-generated price or stock, **When** the response is built, **Then** those fields come only from current D1 rows.
4. **Given** no verified book passes the threshold, **When** recommendations are requested, **Then** HTTP 200 with an explicit no-match `answer` and `books: []`, and Workers AI generation is not called.
5. **Given** malformed model JSON or zero valid recommendations, **When** validation runs, **Then** a safe no-match response is returned.
6. **Given** Workers AI generation fails, **When** recommendations are requested, **Then** HTTP 503 `DEPENDENCY_UNAVAILABLE`.
7. **Given** an out-of-stock recommended book, **When** it is displayed, **Then** it is included with the accurate D1 `stock: 0` and a visible out-of-stock label.
8. **Given** duplicate recommended IDs, **When** results are built, **Then** each book card appears once.

---

### User Story 6 — AI endpoints are rate-limited before spending AI resources (Priority: P2)

On targets that expose the AI endpoints, excess requests are rejected with HTTP 429 `RATE_LIMITED` before any Workers AI call.

**Why this priority**: Prevents casual cost amplification; it is a deployment control, not authentication.

**Independent Test**: With a limit of N requests per window, request N+1 → 429 `RATE_LIMITED`, and a spy adapter records zero embedding/generation calls for the rejected request.

**Acceptance Scenarios**:

1. **Given** a limit binding, **When** the limit is exceeded on `/api/books/semantic` or `/api/recommendations`, **Then** HTTP 429 `RATE_LIMITED` and no AI call occurs.
2. **Given** a request under the limit, **When** it is processed, **Then** the normal route behavior is unchanged.
3. **Given** the deployed read-only target, **When** AI endpoints are exposed, **Then** they are either rate-limited or Access-protected; the chosen control is documented.

---

### User Story 7 — University textbook extension (Priority: P2)

A student selects a course and sees its textbooks with current D1 price and stock. Courses and books are many-to-many. Assignments may be marked required or optional; the default view shows required textbooks and a checkbox requests all linked textbooks.

**Why this priority**: The individual extension demonstrates a new relational structure and a real join, not a column on `books`.

**Independent Test**: Seed one course with three books and one book linked to two courses. `GET /api/courses/1/books` returns exactly the required linked books; `?all=true` returns all linked books; duplicate `(course_id, book_id)` insert is rejected; `/api/courses/99999/books` is 404.

**Acceptance Scenarios**:

1. **Given** a course with several linked books, **When** its books are requested, **Then** exactly the linked books are returned in `books.id` order with current D1 fields.
2. **Given** one book linked to two courses, **When** each course is requested, **Then** the book appears in both result sets.
3. **Given** an existing `(course_id, book_id)` pair, **When** the link is inserted again, **Then** the composite primary key rejects it and the API returns a conflict without a second row.
4. **Given** an unknown course, **When** books are requested, **Then** HTTP 404 `COURSE_NOT_FOUND`.
5. **Given** a course with no links, **When** books are requested, **Then** HTTP 200 `{"books":[]}` and the UI shows an empty state.
6. **Given** the `required` flag, **When** the default request runs, **Then** only required textbooks are returned; `?all=true` returns every linked textbook.

## Acceptance Criteria

The 13 common criteria are preserved exactly in intent. Local evidence and deployed evidence are recorded separately; a local test never claims a deployed result.

| AC | Input / action | Expected result |
|---|---|---|
| AC-EVT-01 | committed order → publish | Queue message references the stable `order_events.id`; duplicates allowed |
| AC-EVT-02 | same event consumed twice | `processed_events` and `sales_daily` change once; aggregate equals committed `order_items` sum |
| AC-EVT-03 | publish or consume failure → retry | no committed event is lost; retry succeeds |
| AC-EVT-04 | scheduled drain, pending and empty | pending events re-sent; empty drain sends nothing and changes nothing |
| AC-EVT-05 | `GET /api/orders/:id/status` with key | matching key → status; missing/wrong/unknown → identical 404 |
| AC-SEM-01 | natural-language query | ranked, existing D1 book records only |
| AC-SEM-02 | stale/missing vector ID; changed D1 row | stale IDs filtered; price/stock from current D1 |
| AC-SEM-03 | negative-control query below the approved `0.6` threshold | HTTP 200 with an empty `books` array; no unrelated book is returned |
| AC-RAG-01 | model recommends IDs | only IDs from verified retrieved D1 records survive |
| AC-RAG-02 | model output and rendered card | displayed price/stock come from current D1, never the model |
| AC-RAG-03 | no verified book passes threshold | explicit no-match response, no generation call |
| AC-UI-06 | status and semantic UI | render from actual APIs; pending/processed, loading/empty/error |
| AC-UI-07 | recommendation cards | match D1, open book detail, unavailable service identified |
| AC-SEC-01 | exceed AI rate limit | HTTP 429 `RATE_LIMITED` without calling Workers AI |
| AC-EXT-01 | multiple books linked to one course | all linked books returned |
| AC-EXT-02 | one book linked to multiple courses | book appears in each course |
| AC-EXT-03 | duplicate link | rejected by `(course_id, book_id)` primary key |
| AC-EXT-04 | `GET /api/courses/:id/books` | exactly the linked books, `books.id` order, current D1 fields |
| AC-EXT-05 | unknown course | HTTP 404 `COURSE_NOT_FOUND` |
| AC-EXT-06 | `?all=true` and default | default required textbooks; `all=true` every linked textbook |

## Functional Requirements

### Events and aggregate

- **FR-EVT-01**: Migration `0003_events.sql` MUST add `processed_events(event_id INTEGER PRIMARY KEY REFERENCES order_events(id), processed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)` and `sales_daily(day TEXT NOT NULL, book_id INTEGER NOT NULL REFERENCES books(id), qty_sold INTEGER NOT NULL CHECK (qty_sold >= 0), PRIMARY KEY (day, book_id))`. It MUST NOT edit `0001_initial.sql`.
- **FR-EVT-02**: The purchase path MUST publish after the purchase batch commits. Publication MUST NOT be inside the purchase batch and MUST NOT change a successful purchase into an error if it fails.
- **FR-EVT-03**: The message body MUST be `{eventId: number}` where the number equals `order_events.id`. `eventId` MUST be validated as a positive safe integer in the consumer.
- **FR-EVT-04**: `published_at` MUST be set only after a successful `ORDER_QUEUE.send`, with `WHERE id = ? AND published_at IS NULL`.
- **FR-EVT-05**: The scheduled handler MUST drain at most 50 unpublished `order.created` events ordered by `id`, continue past a single failed send, and be a no-op when writes are disabled.
- **FR-EVT-06**: The consumer MUST process one event in one `db.batch`: insert `processed_events`, upsert `sales_daily` from `order_events → orders → order_items`, and set `processed_at` only if NULL.
- **FR-EVT-07**: On a batch error the consumer MUST read `processed_events` by `event_id`; an existing row means duplicate → acknowledge; otherwise rethrow so the platform retries. D1 error text MUST NOT be parsed.
- **FR-EVT-08**: `sales_daily` MUST be documented and treated as a rebuildable projection, never as authoritative order data.
- **FR-EVT-09**: `GET /api/orders/:id/status` MUST require `X-Request-Key`, compare it to `orders.request_key` for the same `id`, and return `{"status":"processed"}` when the inbox row exists, `{"status":"pending"}` otherwise. Missing/wrong/unknown/malformed input MUST return the identical 404 `ORDER_NOT_FOUND` envelope.
- **FR-EVT-10**: No public manual drain endpoint is added. The drain is exercised locally through the Wrangler scheduled trigger; any test-only hook lives in a test Worker that is never deployed.

### Semantic search

- **FR-SEM-01**: `GET /api/books/semantic?q=<text>` MUST trim `q`, require 1–500 characters, and return 400 `INVALID_INPUT` otherwise.
- **FR-SEM-02**: The query MUST be embedded with `@cf/baai/bge-small-en-v1.5` (384 dimensions) or another student-approved model whose dimension matches the index.
- **FR-SEM-03**: Vectorize MUST be queried with `topK: 10`; results below `MIN_SEMANTIC_SCORE` (default `0.6`, configurable) MUST be dropped. The `0.6` default is CHG-004, approved by the student on 2026-12-16 after the measured negative control returned unrelated books at `0.5`.
- **FR-SEM-04**: Vector IDs MUST match `^[1-9]\d*$`, be `Number.isSafeInteger`, and hydrate from D1 with parameterized SQL. Missing IDs MUST be dropped; Vectorize ranking MUST be preserved.
- **FR-SEM-05**: The response MUST be `{"books":[{id,title,author,description,priceCents,stock,score}]}` with current D1 `priceCents`/`stock`.
- **FR-SEM-06**: AI/Vectorize failures MUST return 503 `DEPENDENCY_UNAVAILABLE`; provider payloads and stack traces MUST NOT reach the client.
- **FR-SEM-07**: Vector maintenance MUST be explicit: a dev-only reindex operation regenerates embeddings for all D1 books; stale vectors are filtered at read time. Price/stock changes never require re-embedding. The reindex route MUST require `WRITES_ENABLED=true` plus a separate `AI_INDEXING_ENABLED=true`, MUST be documented as development-only, and MUST NOT be reachable on the deployed read-only target.

### Grounded RAG

- **FR-RAG-01**: `POST /api/recommendations` MUST accept `{"question": string}`, trim it, require 1–500 characters, and return 400 `INVALID_INPUT` otherwise.
- **FR-RAG-02**: Retrieval MUST reuse the semantic retrieval rules (top-k, threshold, D1 hydration, stale filtering).
- **FR-RAG-03**: If retrieval returns no verified book, the route MUST return 200 `{"answer":"No relevant verified books found.","books":[]}` and MUST NOT call the generation model.
- **FR-RAG-04**: The generation context MUST contain only verified `id`, `title`, `author`, `description`, delimited as untrusted data. The prompt MUST request structured JSON `{"recommendations":[{"bookId":number,"reason":string}]}` and MUST state that prices and stock are unavailable to the model.
- **FR-RAG-05**: The response MUST be parsed defensively. Entries MUST have a safe-integer `bookId` in the retrieved set, a non-empty `reason` of at most 500 characters, and no duplicate IDs. Malformed output or zero valid entries MUST produce the safe no-match response.
- **FR-RAG-06**: Response shape MUST be `{"answer": string, "books": Book[]}`. `Book` fields MUST be attached from current D1 rows in the order the valid recommendations were returned; the model MUST NOT supply `priceCents` or `stock`.
- **FR-RAG-07**: The generation model is `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (CHG-003, approved by the student on 2026-12-08, replacing the Cloudflare-deprecated `@cf/meta/llama-3.1-8b-instruct`); the student MUST confirm availability before the real-account test. An AI generation failure MUST return 503 `DEPENDENCY_UNAVAILABLE`.
- **FR-RAG-08**: Out-of-stock verified books MAY be recommended; they MUST be returned with the real `stock: 0` and labelled in the UI.

### UI

- **FR-UI-06**: `OrderEventStatus` MUST receive the order ID and the original request key from the receipt, send `X-Request-Key`, offer a manual refresh (optional bounded polling), and show pending/processed/unavailable without claiming completion before the API confirms it.
- **FR-UI-07**: `SemanticSearch` MUST use a controlled input, a typed API helper, an `AbortController` or request sequence guard so stale responses cannot overwrite newer ones, and MUST render loading, results (optional score), empty, and dependency-error states.
- **FR-UI-08**: `RecommendationPanel` MUST submit a question, label the answer as an AI suggestion, render verified cards with D1 price/stock and an out-of-stock state, show a clear 503/error message, and open the existing book detail on selection.
- **FR-UI-09**: `ExtensionPanel` MUST list courses, fetch the selected course's books, and render loading, empty, error and results states; if `required` is approved, it MUST offer a "show all textbooks" checkbox that sends `all=true`.

### Security and operations

- **FR-SEC-01**: `GET /api/books/semantic` and `POST /api/recommendations` MUST pass a rate-limit check before any AI binding call. The default approved control is the Cloudflare Rate Limiting binding `AI_LIMITER` (for example 10 requests per 60 seconds per client key), keyed by `CF-Connecting-IP` with a stable fallback. Exceeding it MUST return 429 `RATE_LIMITED`.
- **FR-SEC-02**: IP-based limiting MUST NOT be described as authentication. If the binding is unavailable, the deployed alternative is Cloudflare Access protection, documented rather than silently skipped.
- **FR-SEC-03**: All new SQL MUST use bound parameters. The status route MUST NOT log or echo request keys. AI/Vectorize metadata MUST NOT be used as inventory or price.
- **FR-OPS-01**: `wrangler.jsonc` MUST add Queue producer/consumer, AI and Vectorize bindings, and a `*/5 * * * *` cron. The deployed demo environment MUST use a separate `-demo` Vectorize index; local development must use `-dev`.
- **FR-OPS-02**: The agent MUST NOT execute remote creation, deployment or secret-handling. The student runs `wrangler whoami`, confirms account ownership and resource names, and creates the Queue plus the `-dev`/`-demo` Vectorize indexes (or explicitly authorizes each command). Every remote result is recorded as `Not run` until the student reports the actual outcome.
- **FR-OPS-03**: The local test suite MUST use deterministic fake AI/Vectorize/Queue adapters in an isolated test Worker; the production code path MUST use the real bindings. Fake results MUST be labelled as such in evidence.

## Extension specification change proposal (004)

The Lab 1 draft `specs/004-individual-extension/spec.md` defines `courses(code,title)` and `course_books(course_id,book_id)` with three ACs. Lab 3 §11 Step 6 and Step 7 require a `required` flag and, if approved, a default required-only view with `?all=true` and AC-EXT-06.

Proposed change (CHG-002, pending student approval):

1. `course_books.required INTEGER NOT NULL DEFAULT 1 CHECK (required IN (0,1))`.
2. Default `GET /api/courses/:id/books` returns only `required = 1`; `?all=true` returns all links.
3. AC-EXT-04 is rescoped to "exactly the linked required books by default"; AC-EXT-06 covers `?all=true`.
4. Add `POST /api/courses/:id/books` (write-guarded, `{bookId, required?}`) so duplicate rejection and unknown foreign keys are demonstrated through the API as well as SQL.
5. Keep numeric course IDs and the `code`/`title` column names from the approved Lab 1 draft unless the student prefers the handout's `course_code`/`course_name`.

If approved, `specs/004-individual-extension/spec.md` is updated to Approved and receives `plan.md` and `tasks.md`; otherwise the extension keeps the three ACs in the draft and Lab 3 implements only those.

## Key Entities

| Entity | Meaning | Authority |
|---|---|---|
| `order_events` | Transactional outbox row per committed order | D1 (existing) |
| `processed_events` | Inbox of consumed event IDs | D1 (new) |
| `sales_daily` | Rebuildable day/book sales projection | D1 (new, derived) |
| `books` | Price and stock | D1 (authoritative) |
| Vector record | `String(book.id)` + embedding + score | Vectorize (derived, non-authoritative) |
| Model output | IDs + reasons only | Workers AI (untrusted) |
| `courses`, `course_books` | Course catalogue and M:N textbook links | D1 (new) |

## Local vs remote evidence plan

| Layer | Local (agent, isolated) | Remote (student action) |
|---|---|---|
| Queue | Real local producer/consumer + test Worker for duplicate/failure/drain | Deployed Queue round-trip — Not run unless approved |
| D1 | Real migrations, fixtures, direct SQL assertions | Remote D1 — Not run |
| AI / Vectorize | Deterministic fake adapter in the test Worker; unit-level ranking/validation | Real embeddings, indexing, semantic and RAG calls, two indexes — Not run unless approved |
| Rate limit | Local binding simulation + spy proving no AI call | Deployed 429 smoke — Not run unless approved |
| Browser | Local Worker, real D1, fake AI clearly labelled | Deployed browser — Not run |

## Non-functional requirements

- **NFR-01**: Preserve all Lab 1/2 contracts: `mode=like` default, error envelope, 201/200/409 purchase behavior, write guard, parameterized SQL, `Cache-Control: no-store`.
- **NFR-02**: The scheduled drain is bounded (50 events) and must not run when writes are disabled.
- **NFR-03**: A single failed Queue send or consumer batch must not abort the remaining drain items; failures are logged without secrets.
- **NFR-04**: Semantic/RAG p95 latency is not asserted locally because the fake adapter is not a performance measurement; remote latency is recorded only if the real test runs.
- **NFR-05**: No new agent, no second bot, no change to `0001_initial.sql`, no writes outside this repository.

## Approved decisions (2026-12-08)

1. **Extension (CHG-002) approved**: add `required`, return only required textbooks by default, `?all=true` returns every linked textbook, add AC-EXT-06 and a write-guarded link endpoint. `specs/004-individual-extension/spec.md` is updated and approved with this change.
2. **AI/Vectorize path**: the student is providing access to a Cloudflare account; the Queue and the two Vectorize indexes are created only after the student confirms the exact names and runs/authorizes the commands. Local deterministic fakes cover the ordinary test suite; the real-account test is a separate opt-in check.
3. **Out-of-stock books**: included in semantic and RAG results with the real `stock: 0` and a visible out-of-stock label.
4. **Relevance threshold**: `MIN_SEMANTIC_SCORE = 0.6` (CHG-004, approved 2026-12-16), configurable by environment variable; the calibration used the real-account scores recorded in `docs/search-evaluation.md`.
5. **Rate limiting**: Cloudflare Rate Limiting binding `AI_LIMITER`, 10 requests per 60 seconds per client key, before any AI call; 429 `RATE_LIMITED` on excess.
6. **Generation model**: `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (CHG-003), subject to the real-account availability check. The originally planned `@cf/meta/llama-3.1-8b-instruct` was deprecated by Cloudflare on 2026-05-30 and returned error 5028 on the real account.
7. **No public manual drain endpoint**: the scheduled trigger is the production mechanism; deterministic duplicate/failure tests use a test-only Worker that is never deployed.

## Open items that do not block planning

- Exact globally unique Queue/index names (student account suffix) are confirmed at the resource-creation gate.
- Real-account availability of the model, index dimensions and rate-limit binding behavior are verified at execution time, not assumed.

