# Implementation Plan: Recoverable Events, Semantic Search and Grounded RAG

**Feature**: `003-events-recommendation`

**Status**: Approved 2026-12-08 and executed locally; the remote tasks (resource gate, real AI/Vectorize/Queue, deployment) remain **Not run** in this copy. Implementation and evidence are tracked in `docs/traceability.md`.

**Input**: Approved `specs/003-events-recommendation/spec.md` (2026-12-08), approved `specs/004-individual-extension/spec.md` (CHG-002), `docs/course-plan.md` §11, approved Lab 1/2 artifacts, `.specify/memory/constitution.md`.

## 1. Technical context

| Item | Value / constraint |
|---|---|
| Runtime | Cloudflare Workers, TypeScript, Wrangler 4.50.0, Node 22.23.5 on this machine |
| Database | D1, binding `DB`, local isolated `--persist-to`; D1 is the only source of price and stock |
| Queue | Cloudflare Queues, producer/consumer binding `ORDER_QUEUE`; at-least-once, no ordering assumption |
| AI | Workers AI binding `AI`; embedding `@cf/baai/bge-small-en-v1.5` (384), generation `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (CHG-003) |
| Vectors | Vectorize binding `VECTORIZE`, `index_name` `bookstore-2024077-books-demo`; dimensions 384, metric cosine; separate `-dev` index (`bookstore-2024077-books-dev`) for experiments |
| Rate limit | Cloudflare Rate Limiting binding `AI_LIMITER`, 10 requests / 60 s |
| Scheduler | `*/5 * * * *`, `scheduled()` drains at most 50 unpublished events |
| Client | React 19 + TypeScript, existing component/test patterns |
| Existing invariants | `mode=like` default, error envelope, write guard, atomic purchase batch, parameterized SQL, no edits to `0001_initial.sql` |

## 2. Architecture

```text
Purchase POST /api/orders
  └─ D1 batch commits order + items + order.created outbox row
       └─ after commit: publishOrderEvent(eventId)  [failure is logged, 201 unchanged]
            ├─ ORDER_QUEUE.send({eventId})
            └─ UPDATE order_events SET published_at = ... WHERE id = ? AND published_at IS NULL

Cron */5 ── scheduled() ── drainOutbox(): 50 oldest unpublished, continue on error
                                   └─ same publishOrderEvent

ORDER_QUEUE ── queue(batch) ── validate event ID / existence
                                   └─ processOrderEvent(eventId):
                                        D1 batch [processed_events PK, sales_daily upsert, processed_at]
                                        duplicate PK failure → read inbox → ack duplicate
                                        other failure → message.retry()

GET /api/orders/:id/status + X-Request-Key
  └─ orders JOIN order_events LEFT JOIN processed_events → pending | processed
     miss/mismatch/malformed → identical 404 ORDER_NOT_FOUND

GET /api/books/semantic?q=
  └─ rate limit → embed query → Vectorize topK 10 → threshold → validate ID
       → D1 hydration (parameterized IN) → preserve rank → {books:[...score]}

POST /api/recommendations {question}
  └─ rate limit → retrieve verified books → no match? explicit response, no generation
       → prompt with delimited context → validate structured IDs/reasons
       → re-hydrate current D1 rows → {answer, books}

GET /api/courses, /api/courses/:id/books[?all=true], POST /api/courses/:id/books
  └─ D1 joins through course_books; write path guarded by WRITES_ENABLED

React: OrderEventStatus, SemanticSearch, RecommendationPanel, ExtensionPanel
```

D1 remains authoritative at every step. Vectorize records and model output are derived and untrusted.

## 3. Files and responsibilities

| Path | Change |
|---|---|
| `migrations/0003_events.sql` | `processed_events`, `sales_daily`, outbox index |
| `migrations/0004_extension.sql` | `courses`, `course_books` |
| `sql/seed-lab3.sql` | Courses, required/optional links, one book in two courses |
| `src/services/outbox.ts` | `publishOrderEvent`, `drainOutbox`, message type |
| `src/queue/consumer.ts` | `processOrderEvent`, retry/duplicate decision |
| `src/services/status.ts` | Request-key-scoped status read |
| `src/services/embeddings.ts` | Embedding call + 384-dimension validation |
| `src/services/retrieval.ts` | Pure match filtering + D1 hydration + `retrieveBooks` |
| `src/services/recommendation.ts` | Prompt, defensive parsing, `validateRecommendations`, `recommendBooks` |
| `src/services/rate-limit.ts` | `AI_LIMITER` check, client key policy |
| `src/services/courses.ts` | Course list, required/all books, link insert/diagnosis |
| `src/routes/orders.ts` | Status handler (request key header), purchase unchanged |
| `src/routes/semantic.ts`, `recommendations.ts`, `courses.ts` | HTTP contracts, validation, dependency errors |
| `src/routes/admin.ts` | Dev-only guarded reindex, never enabled on demo |
| `src/index.ts` | Routes, scheduled handler, queue handler, AI rate limit, error mapping |
| `wrangler.jsonc` | Queue/AI/Vectorize/rate-limit/cron bindings, vars |
| `client/api.ts`, `client/types.ts` | Typed helpers and result types |
| `client/components/OrderEventStatus.tsx` | Pending/processed/unavailable, manual refresh |
| `client/components/SemanticSearch.tsx` | Controlled input, stale-response guard, states |
| `client/components/RecommendationPanel.tsx` | AI answer label, D1 cards, no-match/503 |
| `client/components/ExtensionPanel.tsx` | Course list, required/all toggle, states |
| `client/App.tsx`, `public/styles.css` | Navigation, panel composition, styles |
| `tests/workers/lab3-worker.ts` | Test-only Worker: fake AI/Vectorize/Queue, test hooks |
| `tests/fixtures/lab3-events.sql`, `lab3-extension.sql` | Deterministic event/extension fixtures |
| `tests/integration/events.test.ts`, `status.test.ts`, `semantic.test.ts`, `rag.test.ts`, `extension.test.ts` | AC coverage |
| `tests/unit/retrieval.test.ts`, `recommendation.test.ts` | Pure ranking/validation |
| `tests/ui/lab3.test.tsx` | Four new components and failure states |
| `scripts/test-integration.mjs` | Lab 3 phases, fixture setup, test Worker phase |
| `scripts/assert-lab3-db.mjs` | Post-run event/aggregate/extension assertions |
| `scripts/lab3-api-check.mjs` | Direct HTTP contract checks |
| `scripts/lab3-remote-check.mjs` | Opt-in real AI/Vectorize/indexing check |
| `docs/traceability.md`, `docs/browser-test-report.md`, `wiki/` | Evidence only after real runs |

## 4. Event pipeline design

### 4.1 Migration `0003_events.sql`

```sql
CREATE TABLE processed_events (
    event_id INTEGER PRIMARY KEY
        REFERENCES order_events(id),
    processed_at TEXT NOT NULL
        DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sales_daily (
    day TEXT NOT NULL,
    book_id INTEGER NOT NULL
        REFERENCES books(id),
    qty_sold INTEGER NOT NULL
        CHECK (
            typeof(qty_sold) = 'integer'
            AND qty_sold >= 0
        ),
    PRIMARY KEY (day, book_id)
);

CREATE INDEX idx_order_events_unpublished
ON order_events(published_at)
WHERE published_at IS NULL;
```

No changes to `0001_initial.sql`. `sales_daily` is a projection; the rebuild query is recorded in `data-model.md`.

### 4.2 Publication

- `publishOrderEvent(env, eventId)` sends `{eventId}` first, then marks `published_at` with `WHERE id = ? AND published_at IS NULL`.
- `drainOutbox(env)` selects `published_at IS NULL AND event_type = 'order.created' ORDER BY id LIMIT 50`, catches per-event errors, logs only the event ID.
- `scheduled()` returns immediately if `WRITES_ENABLED !== 'true'`; otherwise `ctx.waitUntil(drainOutbox(env))`.
- Purchase integration is post-commit and failure-contained: a failed send logs and leaves `published_at` NULL; the 201 receipt is unchanged. Replays do not republish.
- No public drain route. Tests use the scheduled trigger or the test Worker.

### 4.3 Consumption

```ts
await env.DB.batch([
  env.DB.prepare('INSERT INTO processed_events (event_id) VALUES (?)').bind(eventId),
  env.DB.prepare(`INSERT INTO sales_daily (day, book_id, qty_sold)
    SELECT DATE(o.created_at), oi.book_id, oi.quantity
    FROM order_events e
    JOIN orders o ON o.id = e.order_id
    JOIN order_items oi ON oi.order_id = o.id
    WHERE e.id = ?
    ON CONFLICT (day, book_id)
    DO UPDATE SET qty_sold = qty_sold + excluded.qty_sold`).bind(eventId),
  env.DB.prepare(`UPDATE order_events SET processed_at = CURRENT_TIMESTAMP
    WHERE id = ? AND processed_at IS NULL`).bind(eventId),
]);
```

- Duplicate: read `SELECT event_id FROM processed_events WHERE event_id = ?`. Present → `{outcome:'duplicate'}`, acknowledge. Absent → rethrow for platform retry.
- Unknown event ID: validate existence before the batch; log and acknowledge as permanently invalid. This avoids infinite retries on a foreign-key failure.
- Queue consumer config: `max_batch_size: 10`, `max_retries: 3`; no automatic DLQ (documented limitation). Invalid/unknown messages are logged and acknowledged.
- No D1 error-string parsing anywhere.

### 4.4 Status

- Route shape `GET /api/orders/:id/status`, header `X-Request-Key`.
- Query joins `orders`, its `order.created` event and `processed_events`; returns `processed` when the inbox row exists, `pending` otherwise.
- Missing/wrong header, unknown order, malformed id → identical 404 `ORDER_NOT_FOUND` body and no-store header.
- Request keys are never returned, logged or included in errors.

## 5. Semantic search and RAG design

### 5.1 Retrieval

- `embedText` accepts only a 384-number array; otherwise throws a dependency error.
- `retrieveBooks(env, query, minScore)`:
  - `VECTORIZE.query(vector, {topK: 10})`;
  - drop `score < minScore`;
  - accept only `^[1-9]\d*$` + safe integer IDs;
  - hydrate with one parameterized `IN (?,…)` query, preserve Vectorize order via a `Map`;
  - drop IDs absent from D1;
  - return current `priceCents` and `stock`.
- `MIN_SEMANTIC_SCORE` comes from `env.MIN_SEMANTIC_SCORE`, parsed as a finite number in `[0,1]`; invalid → 0.6 (CHG-004).
- `GET /api/books/semantic` validates `q` (trim, 1–500) and returns `{books:[RankedBook]}`.
- AI/Vectorize exceptions map to 503 `DEPENDENCY_UNAVAILABLE`; provider text never reaches the client.

### 5.2 Grounded recommendation

- No verified retrieval → `{answer:'No relevant verified books found.', books:[]}` with no generation call.
- Context contains only `id`, `title`, `author`, `description`, wrapped in explicit delimiters and labelled untrusted.
- Prompt requires `{"answer":string,"recommendations":[{"bookId":number,"reason":string}]}` and forbids price/stock claims.
- `validateRecommendations(raw, allowedIds)` is a pure function: array check, safe integer, membership, non-empty reason ≤500, de-duplication, order preserved.
- After validation, re-read the recommended IDs from D1; attach current fields. The model never supplies `priceCents`/`stock`.
- Malformed JSON or zero valid entries → safe no-match response. AI generation exception → 503.
- Out-of-stock books stay in the result with `stock: 0`; the UI labels them.
- Response: `{answer, books}`; `answer` is labelled "AI suggestion" in the UI.

### 5.3 Rate limiting

- `AI_LIMITER.limit({key})` runs before both AI routes, keyed by `CF-Connecting-IP` or `unknown-client`.
- 429 `{error:{code:'RATE_LIMITED',message:'Too many AI requests. Please try again later.'}}`.
- Tests use distinct client IP headers and a spy adapter; the rejected request must produce zero AI calls.
- If the binding is absent on a deployed target, the documented fallback is Cloudflare Access; a silent unprotected path is not acceptable.

### 5.4 Indexing and vector maintenance

- `POST /api/dev/reindex`: requires `WRITES_ENABLED=true` **and** `AI_INDEXING_ENABLED=true`, otherwise 404; reads all books, embeds `title. author. description`, upserts `id: String(book.id)` in batches; returns the count. Documented as development-only and removed/disabled on the demo target.
- New/changed title/author/description require reindexing; price/stock changes do not. Deleted books leave stale vectors that are filtered at read time.
- Real-account indexing polls semantic visibility with a bounded timeout instead of assuming immediate queryability.

## 6. Extension design

- Migration `0004_extension.sql` adds `courses` and `course_books` exactly as specified; `required` is on the junction, `CHECK (required IN (0,1))`.
- `GET /api/courses` → ordered list.
- `GET /api/courses/:id/books` → default `cb.required = 1`; `?all=true` uses `(? = 1 OR cb.required = 1)` with the bound flag; order by `books.id`.
- `POST /api/courses/:id/books` → validates positive IDs and optional boolean, is write-guarded, inserts with bound parameters, returns 201; PK conflict is diagnosed by a parameterized read → 409 `DUPLICATE_LINK`; unknown FK targets → 404.
- Seed data demonstrates one book in two courses and an optional link.
- React `ExtensionPanel` lists courses, loads required books, and the checkbox refetches with `all=true`; `showAll` is in the effect dependency list.

## 7. Test and evidence strategy

### 7.1 Layers

| Layer | Tool / environment | What it proves |
|---|---|---|
| Unit | Vitest, node | threshold/rank filtering, ID validation, recommendation validation, question validation |
| Integration | Real local Worker + isolated D1 | purchase → outbox → local queue → status; status scoping; extension SQL/API; AI failure mapping |
| Test Worker | `tests/workers/lab3-worker.ts` with fakes | duplicate delivery, publish failure, consumer failure/retry, empty drain, deterministic semantic/RAG, 429 without AI call |
| UI | Vitest + jsdom + Testing Library | pending/processed, stale response, loading/empty/error/results, D1 price/stock, navigation |
| Browser | Local Worker + D1 | end-to-end status, semantic, recommendation and course panels against direct SQL |
| Remote | Opt-in, student account | real Queue/Vectorize/AI/rate limit, two indexes, index visibility |

### 7.2 Deterministic fake boundary

- The test Worker wraps the real default export. It replaces `AI`, `VECTORIZE` and `ORDER_QUEUE` with instrumented fakes and adds `POST /api/test/*` hooks (configure matches, fail next send, deliver event, configure AI output).
- Only test code imports the hooks; production `src/index.ts` has no test route.
- Fakes record call counts so AC-SEC-01 can prove no AI call on 429. Fake embeddings and vectors are labelled "local deterministic adapter" in every evidence file.
- File-level parallelism stays `false`; hooks are reset per test.

### 7.3 Integration runner changes

- Apply migrations `0001`–`0004`; load `sql/seed.sql`, Lab 1/2 fixtures and `sql/seed-lab3.sql`.
- Phase A (`WRITES_ENABLED=false`): existing read-only suites + new write-guard assertions (extension link, dev reindex).
- Phase B (`WRITES_ENABLED=true`, real Worker with local Queue): existing Lab 2 suites + `status.test.ts` + `extension.test.ts` + a local queue round-trip.
- Phase C (test Worker): `events.test.ts`, `semantic.test.ts`, `rag.test.ts` with fakes.
- Stop every Worker before `scripts/assert-lab3-db.mjs` reads D1.
- Results continue to append JSONL outcomes for post-run verification.

### 7.4 D1 assertions after the run

`scripts/assert-lab3-db.mjs` verifies at minimum:

1. every committed `order.created` has `published_at` set after the drain (except deliberately failed fixtures),
2. `processed_events` has no duplicates,
3. `sales_daily` equals `SELECT DATE(o.created_at), oi.book_id, SUM(oi.quantity) ... GROUP BY` for processed orders,
4. duplicate fixtures added exactly one unit to the aggregate,
5. rejected request keys have no status rows,
6. course links have no duplicate `(course_id, book_id)`,
7. one book appears in two course result sets,
8. rejected link attempts leave no row.

### 7.5 Evidence files

- `evidence/sql/lab3-schema.txt` — `.schema` for new tables/indexes.
- `evidence/tests/lab3-events.txt`, `lab3-semantic.txt`, `lab3-rag.txt`, `lab3-extension.txt` — real command output.
- `evidence/tests/lab3-db-assertions.txt` — post-run SQL assertions.
- `evidence/api/lab3-*.txt` — status scoping, semantic 400/503, recommendations no-match/503/429, extension 404/409.
- `evidence/browser/lab3-*.jpeg` + Network + direct SQL comparison.
- `evidence/api/lab3-remote-ai.txt` — only after the student-run real-account test.
- `docs/traceability.md` rows remain `Not run` until the corresponding command actually runs.

## 8. Security and error matrix

| Condition | Status / code |
|---|---|
| Invalid query/question/ID/parameter | 400 `INVALID_INPUT` |
| Missing/wrong request key, unknown order | 404 `ORDER_NOT_FOUND` (identical body) |
| Unknown course/book | 404 `COURSE_NOT_FOUND` / `BOOK_NOT_FOUND` |
| Duplicate course link | 409 `DUPLICATE_LINK` |
| Writes disabled | 403 `WRITES_DISABLED` |
| AI/Vectorize dependency failure | 503 `DEPENDENCY_UNAVAILABLE` |
| AI rate limit exceeded | 429 `RATE_LIMITED` |
| Unexpected error | 500 `INTERNAL_ERROR`, no SQL/provider details |

## 9. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Queue local delivery timing/flakiness | Deterministic test Worker for semantics; the local queue round-trip is bounded and, if flaky, recorded as a tooling limitation rather than a pass |
| Vectorize eventual consistency | Bounded polling with timeout in the real-account script; fakes in ordinary tests |
| Vectorize/AI remote requires login | Student action gate; ordinary suite never depends on remote |
| Rate-limit binding unavailable locally or remotely | Verify with `wrangler types`/local run; documented Access fallback |
| Model returns malformed JSON | Strict parser + safe no-match; unit tests cover each malformed shape |
| AI latency exceeds test timeout | Fakes in tests; real test uses explicit timeouts and records actual duration |
| Duplicate publish between send and mark | Inbox PK makes duplicate consumption safe; documented, not "exactly once" |
| Stale vectors after deletion | Read-time filter; reindex documented |
| `wrangler d1 execute --file` broken on Node 26 | Reuse `scripts/d1-exec.mjs`/`--command=` (DD-007) |
| Remote D1/Queue mismatch | Separate `-dev`/`-demo` indexes; local outbox only with local D1; no cross-environment messages |
| FTS5 export limitation still applies | Keep existing documentation; rebuild from `books` |

## 10. Execution order

1. Approval of this plan, `data-model.md`, `tasks.md`, and CHG-002 (004).
2. Student resource gate: `wrangler whoami`, confirm names, create Queue and both indexes.
3. Migrations and fixtures.
4. Event pipeline (publisher, drain, consumer, status).
5. Extension API and seed.
6. Semantic retrieval, rate limit, RAG.
7. React panels.
8. Unit/integration/UI/test-Worker suites.
9. DB assertions, API checks, browser journey.
10. Opt-in real-account AI/Vectorize/Queue test (student-run).
11. Traceability, wiki, CHG/error-analysis record, commit and tag `core-b` only after real evidence.

## 11. Definition of done

- Every AC in `spec.md` has a real executed test or is explicitly `Not run`.
- `npm run typecheck`, `build`, `test:unit`, `test:ui`, `test:fts`, `test:integration`, `test:negative` pass on the final tree.
- No schema edits to `0001_initial.sql`; no remote resource created without student action.
- Every displayed price/stock traces to a D1 read in code and evidence.
- Traceability and wiki contain only executed results with command, date and commit.
