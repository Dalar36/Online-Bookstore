# Final reflection

> Draft written from the recorded evidence on 2026-12-15 for the student to review,
> correct in their own voice and submit. Every number below is copied from
> `docs/traceability.md`, `docs/search-evaluation.md` or `evidence/`. Nothing is claimed
> beyond what was executed; unexecuted items are marked **Not run**.

## 1. Project overview

I built an online bookstore where the catalogue, prices and stock live in Cloudflare D1,
the API is a Cloudflare Worker written in TypeScript, and the UI is React. The problem
was not to draw a storefront; it was to keep commercial facts correct while adding a
queue, AI search and AI recommendations around them. The system has three layers: a
Lab 1 catalogue and keyword search, a Lab 2 atomic purchase with idempotency and an
outbox, and a Lab 3 event consumer, semantic search, grounded RAG and a University
Textbook Store extension. Lab 4 added no feature; it proved the three layers against the
approved specifications and produced the evidence in `evidence/`.

## 2. Database concepts

- **Relational modelling.** Six tables carry the domain (`categories`, `books`,
  `customers`, `orders`, `order_items`, `order_events`) and four carry the extension and
  the event pipeline (`courses`, `course_books`, `processed_events`, `sales_daily`).
- **Normalization.** Prices and stock exist once, in `books`. `order_items` stores the
  unit price at the time of purchase, so a later catalogue price change cannot rewrite
  history. `sales_daily` is a derived read model, explicitly rebuildable, not a second
  source of truth. Book 2 appears once in `books` and twice in `course_books`; storing
  course names on `books` would have violated 1NF.
- **Primary and foreign keys.** `order_items` references both `orders` and `books`;
  `order_events` references `orders`; `processed_events.event_id` is both the primary key
  and a foreign key to `order_events`, which is what makes duplicate delivery a no-op.
  `course_books` uses the composite primary key `(course_id, book_id)`, so a duplicate
  link is rejected by the schema, not by application code.
- **SQL JOIN.** The course screen reads `courses → course_books → books` with a bound
  `all` filter; the status endpoint joins `orders → order_events → processed_events` to
  answer pending or processed.
- **Indexing.** `idx_orders_customer`, `idx_order_items_book`, `idx_books_category`,
  `idx_course_books_book` and a partial index `idx_order_events_unpublished` on
  unpublished outbox rows. I also learned where an index cannot help: a leading-wildcard
  `LIKE '%…%'` produces `SCAN books`, which the query plan confirms.
- **FTS5.** `books_fts` is an external-content FTS5 table over title and author, kept in
  sync by three triggers and rebuildable. Ranking uses `bm25(books_fts)`. I measured it:
  median **8.88 ms** over 30 requests, versus **9.32 ms** for LIKE.
- **Transactions.** A purchase is one `db.batch` containing the order, the stock update,
  the item and the outbox event. The stock guard is a `CHECK (stock >= 0)` in the schema;
  the code diagnoses the failure after the rollback instead of pre-reading stock. The
  queue consumer applies the inbox row and the `sales_daily` projection in one atomic
  batch.
- **Concurrency.** Twenty trials of two simultaneous purchases of the last copy produced
  exactly one 201 and one 409 in every trial, final stock 0, and no negative stock. The
  negative control deliberately removed the guard and oversold in 20/20 trials, which
  proves the test can fail.
- **Idempotency.** `orders.request_key` is unique: the same key with the same payload
  returns the same receipt (`200`), a different payload returns `409
  IDEMPOTENCY_CONFLICT`. On the consumer side the inbox row is the boundary: the second
  delivery of the same event changes neither `processed_events` nor `sales_daily`.

## 3. Full-stack development

React never computes a price or a stock level. `client/api.ts` calls the Worker, and the
components render what the response contains. After a purchase the server receipt is
shown with the server `orderId` and `totalCents`, and the catalog and detail panel are
re-fetched so stock comes from D1 again (my browser journey: stock 5 → 4, `$39.00`).
The semantic and recommendation panels label AI output as a suggestion and still read
price and stock from the hydrated D1 rows. Errors are handled by code, not by string
matching: `INSUFFICIENT_STOCK` refreshes inventory, `IDEMPOTENCY_CONFLICT` asks for a new
intent, `RATE_LIMITED` and `DEPENDENCY_UNAVAILABLE` have their own messages. A stale
semantic response is ignored with a request sequence check. The Worker validates every
input, binds every SQL parameter and returns one error envelope `{error:{code,message}}`.

## 4. Individual innovation

I designed the **University Textbook Store**: `courses(id, code UNIQUE, title)` and
`course_books(course_id, book_id, required)` with a composite primary key and two foreign
keys. The `required` flag qualifies the relationship between a course and a book, not the
book itself, which is why it belongs in the junction table. The relationship is
genuinely many-to-many: book 2 is required by DB301 and CS201, and DB301 also lists book 6
as optional and out of stock. By default the API returns required textbooks only; the UI
checkbox asks for `?all=true`. Duplicate links are rejected by the composite key (409
`DUPLICATE_LINK`) and an unknown course returns 404 `COURSE_NOT_FOUND`.

## 5. AI contribution

The agent wrote most of the implementation, tests, migrations and documentation, but it
did not decide the product. I chose the extension topic, supplied my identity and
resources, and set the rule that unexecuted checks stay marked **Not run**. The agent
proposed the schema, the atomic batch design, the fake-adapter test strategy and the
search evaluation harness. The division that mattered was verification: producing code
was fast, but every claim had to be tied to a command output. The clearest example is the
search evaluation script, which still contained the sample project's live URL as a
fallback; the first run silently measured that deployment. The run was discarded, the
fallback was deleted, and the vector column now says **Not run** instead of showing
borrowed numbers.

## 6. AI error analysis

`docs/ai-error-analysis.md` records nine entries from this working copy. The ones that
taught me the most:

1. **A fallback URL is a trap.** The evaluation script defaulted to the sample project's
   deployed Worker. Plausible evidence that belongs to another account is worse than a
   missing feature; the default is gone.
2. **An empty environment variable is not `undefined`.** `??` does not replace `""`, so
   the "disable the target" attempt produced `Failed to parse URL from /api/health`.
   Trimming and `|| null` fixed it.
3. **A tool that writes its own evidence file cannot also receive stdout.** Redirecting
   `test:fts` output onto `evidence/tests/lab2-fts.txt` produced `EBUSY`; the console
   transcript goes to a separate file.
4. **PowerShell is not a neutral pipe.** Embedded JSON quotes were stripped before
   `curl.exe` saw them (fixed with `--data-binary "@file"`), and native UTF-8 output was
   re-encoded into mojibake (fixed with `cmd /c` redirection).
5. **A missing binding is a runtime fact, not a type error.** `Env` declares
   `ORDER_QUEUE`, so the purchase path must check `hasOrderQueue()` and raise a
   controlled `DependencyError` rather than dereference `undefined`.

The deprecated-model incident (error `5028`, CHG-003) happened on the sample account. My
deployment carries the replacement and the multi-envelope parser; its demo index is empty
and read-only, so the generation model is never called and a real answer from it is
**Not run** until the index is filled.

## 7. Verification evidence

Executed on 2026-12-15 locally, plus the deployed read-only checks in `evidence/deployments/`:

| Check | Actual result | Evidence |
|---|---|---|
| Typecheck | 0 errors (src, client, tests) | `evidence/setup/typecheck.txt` |
| Build | `app.js` 202.9 kb / 207,757 bytes | `evidence/setup/build.txt` |
| Unit | 27/27 in 6 files | `evidence/tests/unit.txt` |
| UI components | 25/25 in 4 files | `evidence/tests/ui.txt` |
| FTS5 | 12 checks PASS (backfill, triggers, rebuild) | `evidence/tests/lab2-fts.txt` |
| Integration | 22/22 + 45/45 + 38/38 | `evidence/tests/integration.txt` |
| D1 assertions | 112 PASS (Lab 2) + 9 PASS (Lab 3) | `evidence/tests/lab2-db-assertions.txt`, `lab3-db-assertions.txt` |
| Concurrency | 20/20 trials, no oversell | `evidence/tests/lab2-concurrency.txt` |
| Direct HTTP | 29 PASS (Lab 2) + 35 PASS (Lab 3, fakes) | `evidence/api/lab2-orders.txt`, `lab3-api-check.txt` |
| Browser journey | order #1, $39.00, stock 5 → 4, pending → processed | `evidence/browser/order-pending.jpeg`, `order-processed.jpeg` |
| Search evaluation | 6 queries × 2 methods × 5 trials; medians 9.32 / 8.88 ms | `evidence/search/search-eval.txt` |
| Schema convergence | `0001`–`0004` in order, all FKs resolve, no destructive SQL | `evidence/sql/schema.txt` |
| Deployed read-only Worker | `https://online-bookstore-2024077.2024077-f08.workers.dev`, version `9b4183b8…`; health 200, 6 books stock `5/3/8/7/4/0`, `POST /api/orders` 403 `WRITES_DISABLED`, static 3 × 200 | `evidence/deployments/smoke-read-only.txt`, `remote-static.txt`, `deploy-history.txt` |
| Deployed AI routes (empty index) | semantic `200 {"books":[]}`; recommendation `200` explicit no-match | `evidence/deployments/remote-semantic.txt`, `remote-recommendation.txt` |
| Deployed rate limiter | 12-call burst: 11 × `200` then `429 RATE_LIMITED` (configured 10, observed 11) | `evidence/deployments/remote-rate-limit-clean.txt` |
| Deployed Time Travel | bookmark `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978` | `evidence/deployments/time-travel.txt` |
| Repository, CI and tag | `https://github.com/Dalar36/Online-Bookstore`, `main` at `87b27f4` (commits `6047237`, `87b27f4`), 273 tracked files / 0 under `evidence/_inherited/`; CI runs `49534519859` (`main`) and `49534878053` (tag `v1.0.0`) both `success`; tag `v1.0.0` pushed | `evidence/deployments/github-ci.txt`, `github-ci-runs.json`, `github-ci-jobs-*.json` |

Not run: real ranked semantic/RAG answers and the CHG-003 generation check (the demo index
is empty and the deployment is read-only), forced remote queue retry and a deployed cron
drain observation. Those stay **Not run** until they are executed and their output is
recorded.

## 8. Living specification

- **CHG-001** (approved 2026-12-02): keyword search trims surrounding whitespace before
  validation and search, because `"  database  "` silently returned nothing. Internal
  spaces are preserved and a whitespace-only query is 400.
- **CHG-002** (approved 2026-12-08): the extension shows required textbooks by default and
  optional ones only with `?all=true`. This added the `required` column, AC-EXT-06 and a
  write-guarded link endpoint.
- **CHG-003** (approved 2026-12-08): the generation model was replaced after Cloudflare
  deprecated the approved one, and the parser accepts three response envelopes.
- **CHG-004** is proposed but **not implemented**: the sample deployment showed that
  `MIN_SEMANTIC_SCORE=0.5` accepts nonsense queries. My own vector measurement is Not run,
  so changing the default now would be guesswork.

## 9. Project wiki

`wiki/` is a derived knowledge base, not a second specification.
`design-decisions.md` records 22 decisions with the rejected alternatives (D1 as the
source of truth, one batch as the stock guard, external-content FTS5, the inbox pattern,
the read-only deployment, the replaceable generation model).
`test-results-and-lessons.md` records the executed results per lab and 14 lessons,
including the ones I paid for: a tool cannot write its own evidence file while its stdout
is redirected there, and an evaluation script with a foreign default produces
authoritative-looking numbers from someone else's account. `index.md` and `log.md`
connect pages to dates, and `wiki/sources/` holds one note per lab. Every curated claim
points at a repo path, an AC and an actual result.

## 10. Limitations and future work

- **Coverage gaps.** Local verification is complete and the read-only deployment was
  smoke-tested (health, catalog, 403 write guard, static assets, real 429, Time Travel
  bookmark), and the repository is pushed with green CI on `main` and tag `v1.0.0`
  (`evidence/deployments/github-ci.txt`). **Not run**: real ranked semantic/RAG answers
  and the CHG-003 generation check (demo index empty, writes disabled), forced remote
  queue retry, a deployed cron drain observation. Not attempted and not claimed: mobile
  viewport, throttling, screen-reader output.
- **Semantic threshold.** A fixed 0.5 cosine threshold is not domain-independent. The
  decision needs real scores from my own index, which I do not have yet — the deployed
  index is empty.
- **Scale.** Search timings come from a six-row local database; they are not load tests.
  FTS5 over a large book table and Vectorize latency under concurrency are unmeasured.
- **Security model.** The request key is a capability, not authentication; there are no
  user accounts. The rate limiter is per IP and intentionally simple; on the deployment a
  12-call burst was rejected from call 12 (`limit: 10`, observed 11).
- **Operations.** There is no dead-letter queue, no alerting, and the consumer retry
  policy is Wrangler's default. Cron drains at most 50 events per tick by design.
- **Next steps.** Open one deliberate write window to index the demo books, then re-run
  the search evaluation with `SEARCH_EVAL_REMOTE` set, decide CHG-004 from those scores,
  verify the CHG-003 generation answer, observe a real Queue round-trip and deployed cron
  drain, and close the window again; move the tag only if the course requires all remote
  evidence before `v1.0.0`.
