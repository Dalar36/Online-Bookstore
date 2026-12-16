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
  sync by three triggers and rebuildable. Ranking uses `bm25(books_fts)`. In our measured
  search evaluation it ran at median **5.62 ms** over 30 requests, versus **5.72 ms** for
  LIKE and **543.64 ms** for the real vector path (Workers AI embedding + Vectorize + D1
  hydration); the 2026-12-16 re-run at the `0.6` threshold measured **7.57 ms** / **8.03 ms** /
  **529.03 ms** for the same 30-request samples.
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
fallback; the first run silently measured that deployment. The run was discarded and the
fallback was deleted; the vector column then stayed **Not run** until the index was
populated, and was finally measured with `SEARCH_EVAL_REMOTE` explicitly set to our own
Worker (`evidence/search/search-eval.txt`).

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
deployment carries the replacement and the multi-envelope parser. After the write window
populated our demo index (6 vectors) the restored read-only deployment answered a real
`POST /api/recommendations` in 2439 ms with a non-empty answer and book 1 whose
`priceCents 3900` / `stock 4` matched `/api/books/1` from D1 (`evidence/deployments/
remote-ai-real.txt`). The negative control `zzznomatch` still returned five unrelated
books at the old threshold 0.5 (scores 0.5149–0.5444), which is why CHG-004 became a
measured proposal; I approved it on 2026-12-16, the local default became 0.6, and the
student redeployed version `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`. On the redeployed Worker
Q6 returns `{"books":[]}`, Q1–Q5 keep every expected id, and the out-of-domain
recommendation returns `{"answer":"No relevant verified books found.","books":[]}`
(`evidence/deployments/redeploy-06-remote.txt`).

## 7. Verification evidence

Executed on 2026-12-15 locally, plus the deployed read-only checks in `evidence/deployments/`:

| Check | Actual result | Evidence |
|---|---|---|
| Typecheck | 0 errors (src, client, tests) | `evidence/setup/typecheck.txt` |
| Build | `app.js` 202.9 kb / 207,757 bytes | `evidence/setup/build.txt` |
| Unit | 28/28 in 6 files | `evidence/tests/unit.txt` |
| UI components | 25/25 in 4 files | `evidence/tests/ui.txt` |
| FTS5 | 12 checks PASS (backfill, triggers, rebuild) | `evidence/tests/lab2-fts.txt` |
| Integration | 22/22 + 45/45 + 38/38 | `evidence/tests/integration.txt` |
| D1 assertions | 112 PASS (Lab 2) + 9 PASS (Lab 3) | `evidence/tests/lab2-db-assertions.txt`, `lab3-db-assertions.txt` |
| Concurrency | 20/20 trials, no oversell | `evidence/tests/lab2-concurrency.txt` |
| Direct HTTP | 29 PASS (Lab 2) + 35 PASS (Lab 3, fakes) | `evidence/api/lab2-orders.txt`, `lab3-api-check.txt` |
| Browser journey | order #1, $39.00, stock 5 → 4, pending → processed | `evidence/browser/order-pending.jpeg`, `order-processed.jpeg` |
| Search evaluation | 6 queries × 3 methods × 5 trials; historical `0.5` run: LIKE 5.72 ms, FTS5 5.62 ms, real vector 543.64 ms (n=30 each), Q6 five books; current `0.6` re-run: LIKE 8.03 ms, FTS5 7.57 ms, real vector 529.03 ms, 0 failures, `RESULT: PASS`, Q6 empty on 5/5 trials | `evidence/search/search-eval.txt`, `.json`, `search-eval-06.txt`, `search-eval-06.json` |
| Schema convergence | `0001`–`0004` in order, all FKs resolve, no destructive SQL | `evidence/sql/schema.txt` |
| Deployed write window and restored read-only Worker | `https://online-bookstore-2024077.2024077-f08.workers.dev`; write-window version `213cfb54…` (reindex `{"indexed":6}`, 6 vectors, order #1 `201`, status `pending` → `processed`, D1 sales qty 1, stock `4/3/8/7/4/0` sum 26, controlled cron drain with no double count); restored read-only version `ac1e7c9c…` (`WRITES_ENABLED=false`, `AI_INDEXING_ENABLED=false`), health 200, `POST /api/orders` and `/api/dev/reindex` `403 WRITES_DISABLED`, right-key status 200 vs identical 404 rejections | `evidence/deployments/write-window-*.txt`, `restore-read-only*.txt`, `final-remote-d1.txt`, `deploy-history-final.txt`, `smoke-read-only.txt`, `remote-static.txt` |
| Deployed AI routes on the populated index (historical `0.5`) | semantic Q5 `200` ids `1,2,6,5,3` scores 0.8178…0.5167, Q4 `200` ids `2,1,6,5,3` scores 0.7259…0.5010, Q6 `zzznomatch` returns five books 0.5149–0.5444 at threshold 0.5; recommendation `200` in 2439 ms with non-empty answer and book 1 D1 values; 16/16 hydration checks `MATCH`. Earlier empty-index checks answered `{"books":[]}` / explicit no-match | `evidence/deployments/remote-ai-real.txt`, `remote-semantic.txt`, `remote-recommendation.txt` |
| Redeploy at `0.6` and remote re-check | version `ecbc87c3-3346-4c4f-b0d2-44a37d976f10` (2026-12-16T02:25:19.611Z), writes disabled; Q1 `1,2,6`, Q2 `6,1`, Q3 `1,6,2`, Q4 `2`, Q5 `1,2,6`, Q6 `{"books":[]}`; relevant recommendation `200` in 1541 ms with book 1 `3900`/stock 4; out-of-domain recommendation `{"answer":"No relevant verified books found.","books":[]}`; 3/3 hydration `MATCH` | `evidence/deployments/redeploy-06-status.txt`, `redeploy-06-history.txt`, `redeploy-06-remote.txt` |
| Deployed rate limiter | 12-call bursts: 11 × `200` then `429 RATE_LIMITED` (configured 10, observed 11); clean empty-index rejection 48–66 ms, populated-index allowed mean 542 ms, rejection 12 ms | `evidence/deployments/remote-rate-limit-populated.txt`, `remote-rate-limit-clean.txt` |
| Deployed Time Travel | pre-window bookmark `00000004-…` and final bookmark `0000000e-00000000-00005142-1e7a670f477d4f03188a28c01bafbc78`; restore not attempted | `evidence/deployments/time-travel.txt`, `time-travel-final.txt` |
| Repository, CI and tag | `https://github.com/Dalar36/Online-Bookstore`, `main` at `85506c9e2512efde41c4286e040cf8dee7412448` after the CHG-004/C-02/T408 commit (commits `6047237`, `87b27f4`, `b6a6964`, `0d5e7f8` = write-window evidence + docs, `12fb457`, `d803bf6`, `2cb8088` = CI-recording docs and snapshots, `85506c9`), clean working tree at the 2026-12-16T02:26Z capture, 315 tracked files / 0 under `evidence/_inherited/`; CI runs `49534519859` (`main` @ `87b27f4`), `49534878053` (tag `v1.0.0`), `49538942278` (`main` @ `b6a6964`), `49559741648` (`main` @ `0d5e7f8`), `49692033962` (`main` @ `12fb457`), `49694174277` (`main` @ `d803bf6`), `49695764370` (`main` @ `2cb8088`) and `49701325441` (`main` @ `85506c9`) all `completed`/`success`; tag `v1.0.0` still points at `87b27f4` | `evidence/deployments/github-ci-push-d803bf6.txt`, `github-ci-runs-d803bf6.json`, `github-ci-run-49694174277.json`, `github-ci-jobs-49694174277.json`, earlier `github-ci-push-12fb457.txt`, `github-ci-push-0d5e7f8.txt`, `github-ci-current.txt` and `github-ci.txt`; the seventh and eighth runs were verified in chat |

Not run: forced remote queue retry (AC-EVT-03; local fakes prove committed-event and retry
paths), deployed *browser* rendering of real AI cards (deployed API/server-side checks
ran), `wrangler dev --remote`, Time Travel restore, mobile/throttling/screen-reader checks.
Those stay **Not run** until they are executed and their output is recorded. The
out-of-domain recommendation was executed on the redeployed `0.6` Worker and is no longer
in this list.

## 8. Living specification

- **CHG-001** (approved 2026-12-02): keyword search trims surrounding whitespace before
  validation and search, because `"  database  "` silently returned nothing. Internal
  spaces are preserved and a whitespace-only query is 400.
- **CHG-002** (approved 2026-12-08): the extension shows required textbooks by default and
  optional ones only with `?all=true`. This added the `required` column, AC-EXT-06 and a
  write-guarded link endpoint.
- **CHG-003** (approved 2026-12-08): the generation model was replaced after Cloudflare
  deprecated the approved one, and the parser accepts three response envelopes.
- **CHG-004** (approved 2026-12-16): our own deployed vector measurement showed that
  `MIN_SEMANTIC_SCORE=0.5` lets `zzznomatch` return five books at 0.5149–0.5444, while a
  `0.6` cutoff empties Q6 and keeps every relevant expected id for Q1–Q5 (lowest relevant
  score 0.6570). The config, code default, spec and tests now use `0.6`; the student
  redeployed it (version `ecbc87c3…`), and the remote re-check confirms Q6 empty on 5/5
  search-evaluation trials.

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

- **Coverage gaps.** Local verification is complete; the deliberate write window and the
  restored read-only deployment executed reindex → 6 vectors, a real order + Queue
  round-trip, remote D1 proof, a controlled deployed cron drain, restored read-only smoke,
  real semantic/recommendation answers with D1 hydration checks, the full remote search
  evaluation and populated-index rate-limit burst, plus the `0.6` redeploy re-check with
  Q6 empty and an out-of-domain recommendation. Repository is pushed with green CI on
  `main` (write-window evidence + docs pushed as `0d5e7f8` with CI `49559741648` green,
  CI-recording docs as `12fb457` with CI `49692033962` green, the CI-run snapshot as
  `d803bf6` with CI `49694174277` green, the CI-run-snapshot docs as `2cb8088` with CI
  `49695764370` green, and the CHG-004/C-02/T408 commit as `85506c9` with CI `49701325441`
  green) and tag `v1.0.0`
  (`evidence/deployments/github-ci-push-d803bf6.txt`; the seventh and eighth runs were
  verified in chat). **Not run**:
  forced remote queue retry (AC-EVT-03), deployed browser rendering of real AI cards,
  `wrangler dev --remote`, Time Travel restore. Not attempted and not claimed: mobile
  viewport, throttling, screen-reader output.
- **Semantic threshold.** A fixed cosine threshold is not domain-independent. Our measured
  scores show `zzznomatch` cleared 0.5; I approved `0.6`, which removes it while keeping
  every relevant expected hit in this six-book corpus. The value is index-specific and
  should be re-calibrated if the model or corpus changes.
- **Scale.** LIKE/FTS5 timings come from a six-row local database; vector timings come
  from six-vector sequential requests to the deployed Worker (543.64 ms median including
  network and pacing). None is a load test. FTS5 over a large book table and Vectorize
  latency under concurrency are unmeasured.
- **Security model.** The request key is a capability, not authentication; there are no
  user accounts. The rate limiter is per IP and intentionally simple; on the deployment a
  12-call burst was rejected from call 12 (`limit: 10`, observed 11) both before and after
  the index was populated — recorded as observed, not changed.
- **Operations.** There is no dead-letter queue, no alerting, and the consumer retry
  policy is Wrangler's default. Cron drains at most 50 events per tick by design; the
  deployed cron observation used a controlled `published_at = NULL` reset on an
  already-processed event, not a natural crash.
- **Next steps.** `main` is at `85506c9` with eight green CI runs; the `0.6` default is
  live on version `ecbc87c3…`, and the remote Q6/recommendation/search re-check is
  recorded. Remaining decisions: whether to add a `core-b` tag on this documentation
  update commit, and keep `v1.0.0` at `87b27f4` unless the course requires otherwise. A
  forced remote retry and a deployed browser AI-card capture remain optional/Not run.
