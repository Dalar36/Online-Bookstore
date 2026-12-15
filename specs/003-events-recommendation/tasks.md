# Tasks — Recoverable Events, Semantic Search and Grounded RAG

**Feature**: `003-events-recommendation`

**Status (2026-12-15, this copy)**: Local implementation and verification complete (T301, T302–T335, T337, T339–T341); T336 browser journey executed here with our own screenshots and D1 queries. The remote gate T302 is **done** (2026-12-15): the student's Cloudflare account, D1, Queue and both Vectorize indexes exist and are recorded in `evidence/deployments/` (`whoami.txt`, `d1-create.txt`, `d1-migrations-remote.txt`, `d1-seed*.txt`, `queue-create-retry.txt`, `vectorize-*.txt`), and the Worker is deployed read-only at `https://online-bookstore-2024077.2024077-f08.workers.dev` (version `9b4183b8-38fa-4b61-bc7b-5fb35a4dca56`). T338 (real AI/Vectorize/Queue/rate limit) is **partially executed, not complete**: remote smoke, real rate limiter (11 × `200` then `429` from a 12-call burst), empty-index semantic/recommendation answers and the Time Travel bookmark are recorded; demo-index population, real ranked semantic/RAG answers, the CHG-003 generation check, a forced remote retry and a deployed cron drain remain **Not run** (deployment is read-only, demo index empty). T342 is **partially executed**: repository `https://github.com/Dalar36/Online-Bookstore` on `main`, commits `6047237` and `87b27f4`, CI runs [49534519859](https://github.com/Dalar36/Online-Bookstore/actions/runs/49534519859) (main) and [49534878053](https://github.com/Dalar36/Online-Bookstore/actions/runs/49534878053) (tag `v1.0.0`) both `success`, tag `v1.0.0` pushed — but commits are on `main`, not a feature branch, and the full T338 remote set is still open.

Tasks are dependency-ordered. `[P]` marks work that can run in parallel once prerequisites exist. IDs follow the Session 3 handout (T301–T315) and extend it for evidence/convergence.

## Phase 1 — Approval and resource gate

- [x] **T301** — Student approves `spec.md`, `plan.md`, `data-model.md`, this `tasks.md`, and CHG-002 for `specs/004-individual-extension/`.
- [x] **T302** — Resource gate (**done in this copy**, 2026-12-15): `npx wrangler login` and `npx wrangler whoami` for `2024077@miu.edu.mn` (account `f0811a52fb2cfbf978fedc9527335fd5`); D1 `bookstore-2024077-db` created (`1039a2d8-bb77-47dc-b5e7-032948ed3511`, APAC) with `0001`–`0004` applied and both seeds loaded; Queue `bookstore-2024077-order-events` created (retry with `npx -y wrangler@4.173.1` after the Wrangler 4.50 queue defect); Vectorize `bookstore-2024077-books-demo` / `bookstore-2024077-books-dev` created (384, cosine); read-only deploy live at `https://online-bookstore-2024077.2024077-f08.workers.dev` (subdomain `2024077-f08`). Evidence: `evidence/deployments/whoami.txt`, `d1-create.txt`, `d1-migrations-remote.txt`, `d1-seed.txt`, `d1-seed-lab3.txt`, `queue-create.txt`, `queue-create-retry.txt`, `vectorize-demo.txt`, `vectorize-dev.txt`, `deploy-history.txt`. Commands: `docs/deployment-report.md` §2. The sample project's identifiers are deliberately not reproduced here.
- [x] **T303** — Update `wrangler.jsonc`: Queue producer/consumer (`max_batch_size` 10, `max_retries` 3), AI binding, dev/demo Vectorize bindings, `AI_LIMITER` (10/60), `*/5` cron, `MIN_SEMANTIC_SCORE`, `AI_INDEXING_ENABLED`; run `npm run generate-types`, typecheck, build. Document that `database_id`/namespace values remain local placeholders until student supplies real ones.

## Phase 2 — Database

- [x] **T304** — Create `migrations/0003_events.sql` (`processed_events`, `sales_daily`, partial outbox index) without touching `0001_initial.sql`; apply `0001`–`0003` to a fresh isolated D1 and save `.schema` evidence.
- [x] **T305** — Create `migrations/0004_extension.sql` (`courses`, `course_books`, `required` CHECK, junction PK, FKs) and `sql/seed-lab3.sql` with courses DB301/CS201/AI401, book 2 in two courses, book 6 optional and out of stock; `INSERT OR IGNORE`; update `seed:local` to apply both seed files.
- [x] **T306 [P]** — Create `tests/fixtures/lab3-events.sql` and `tests/fixtures/lab3-extension.sql` with fixed IDs for duplicate, publish-failure, empty-course and duplicate-link scenarios.

## Phase 3 — Events, status and extension backend

- [x] **T307** — Implement `src/services/outbox.ts`: `publishOrderEvent` (send → conditional `published_at`), `drainOutbox` (50 oldest, per-event catch), message type; wire post-commit publication into `src/services/purchase.ts` so a send failure never changes the 201 receipt and replay does not republish.
- [x] **T308** — Implement `scheduled()` in `src/index.ts`: no-op when `WRITES_ENABLED !== 'true'`, otherwise `ctx.waitUntil(drainOutbox(env))`; verify `/__scheduled` on the local Worker.
- [x] **T309** — Implement `src/queue/consumer.ts`: `processOrderEvent` three-statement batch, duplicate inbox read, rethrow for retry; implement `queue()` handler with event-ID validation, unknown-event ack, `message.ack()`/`message.retry()`, and documented retry limit. No D1 error-text parsing.
- [x] **T310** — Implement `src/services/status.ts` and `handleOrderStatus` in `src/routes/orders.ts`; require `X-Request-Key`, return `{status}` or the identical 404 `ORDER_NOT_FOUND`; wire before the generic order route; no key logging.
- [x] **T311 [P]** — Implement `src/services/courses.ts` and `src/routes/courses.ts`: `GET /api/courses`, `GET /api/courses/:id/books` (required default, `?all=true`, 400 invalid `all`), `POST /api/courses/:id/books` (write-guarded, 201/409 `DUPLICATE_LINK`/404); parameterized SQL and post-rollback diagnosis.
- [x] **T312** — Wire all new routes in `src/index.ts` while preserving health, catalog, search, detail, purchase, assets, the `mode=like` default, the error envelope and the write guard.

## Phase 4 — Semantic search, RAG and rate limiting

- [x] **T313 [P]** — Implement `src/services/embeddings.ts` (384-dimension validation) and `src/services/retrieval.ts` (topK 10, threshold, safe-integer ID check, single `IN` hydration, rank preservation, stale filtering, current D1 fields); export pure helpers for unit tests.
- [x] **T314 [P]** — Implement `src/services/rate-limit.ts` and apply it in `src/index.ts` before both AI routes; key by `CF-Connecting-IP`/fallback; 429 `RATE_LIMITED`; verify no AI call on rejection; document the Access fallback if the binding is unavailable.
- [x] **T315** — Implement `GET /api/books/semantic?q=`: trim/1–500 validation, 400 `INVALID_INPUT`, 503 `DEPENDENCY_UNAVAILABLE`, `{books:[...score]}`.
- [x] **T316** — Implement `src/services/recommendation.ts`: grounded prompt, delimited untrusted context, defensive JSON parsing, pure `validateRecommendations`, de-duplication, safe no-match, post-validation D1 re-hydration, 503 on AI failure, `{answer, books}`.
- [x] **T317** — Implement `POST /api/recommendations`: body validation, no-match path without generation, response contract, error mapping; out-of-stock books retained with `stock: 0`.
- [x] **T318** — Implement `src/routes/admin.ts` `POST /api/dev/reindex` behind `WRITES_ENABLED` + `AI_INDEXING_ENABLED`, with batched embedding/upsert; document removal/disablement on the demo target. Add `scripts/lab3-remote-check.mjs` as a read-only opt-in deployed smoke (health, semantic, RAG shape, D1 cross-check, 429/Access outcome); real `-dev` indexing and visibility polling remain part of the student-owned T338 run. Not run remotely.

## Phase 5 — React client

- [x] **T319** — Add typed helpers in `client/api.ts`/`client/types.ts`: status (header), semantic, recommendations, courses, course books (`all`), optional link.
- [x] **T320 [P]** — `OrderEventStatus.tsx`: order ID + original request key, manual refresh, pending/processed/404-unavailable; never claim completion early.
- [x] **T321 [P]** — `SemanticSearch.tsx`: controlled input, abort/sequence guard, loading/empty/error/results, score display, stale-response protection, detail navigation.
- [x] **T322 [P]** — `RecommendationPanel.tsx`: question form, "AI suggestion" label, verified D1 cards with current price/stock, out-of-stock label, no-match/503 states, detail navigation.
- [x] **T323 [P]** — `ExtensionPanel.tsx`: course list, required books by default, "Show all textbooks" (`all=true`, `showAll` in effect dependencies), loading/empty/error, current D1 price/stock.
- [x] **T324** — Integrate the four panels in `client/App.tsx` and `public/styles.css` without breaking the Lab 1/2 catalog, search, purchase or receipt flows; rebuild `public/assets/app.js`.

## Phase 6 — Tests and evidence

- [x] **T325 [P]** — Unit tests: `tests/unit/retrieval.test.ts` (threshold, score order, invalid/stale IDs, rank preservation), `tests/unit/recommendation.test.ts` (unknown ID, duplicate, malformed shapes, reason bounds, no-match), question/parameter validation.
- [x] **T326 [P]** — `tests/integration/events.test.ts`: publish success/failure, drain pending/empty, duplicate consumption, consumer failure/retry, aggregate equality (AC-EVT-01…04).
- [x] **T327 [P]** — `tests/integration/status.test.ts`: pending, processed, wrong/missing key, unknown/malformed ID all identical 404 (AC-EVT-05).
- [x] **T328 [P]** — `tests/integration/extension.test.ts`: multiple books, book in two courses, duplicate link 409, unknown course 404, empty boundary, required-only vs `all=true`, D1 price/stock (AC-EXT-01…06).
- [x] **T329** — `tests/workers/lab3-worker.ts`: wrap the real Worker with instrumented fake `AI`, `VECTORIZE`, `ORDER_QUEUE`; test-only configure/fail/deliver hooks; reset per test.
- [x] **T330 [P]** — `tests/integration/semantic.test.ts`: ranked existing IDs, stale/missing/invalid vector IDs filtered, threshold, changed price/stock, empty 400, dependency 503.
- [x] **T331 [P]** — `tests/integration/rag.test.ts`: valid ID, unknown ID excluded, changed D1 price, stock 0, no relevant book without generation, malformed AI, AI 503, duplicate IDs, 429 without AI call.
- [x] **T332 [P]** — `tests/ui/lab3.test.tsx`: status header/states, semantic stale-response and states, recommendation D1 values/no-match/503/navigation, extension course/required toggle/states; retain all Lab 1/2 UI tests.
- [x] **T333** — Extend `scripts/test-integration.mjs`: migrations `0001`–`0004`, new seeds/fixtures, Phase A write guards, Phase B real Worker (no Queue binding, so publication is skipped and drained later), Phase C fake-AI test Worker with the Queue round-trip, `fileParallelism:false`, JSONL outcomes; stop every Worker before DB assertions.
- [x] **T334** — Implement `scripts/assert-lab3-db.mjs`: published/processed state, no duplicate inbox rows, `sales_daily` equality and duplicate safety, status-key rejection, course link uniqueness and cross-course membership; save `evidence/tests/lab3-db-assertions.txt`.
- [x] **T335** — Implement `scripts/lab3-api-check.mjs`: status scoping, semantic 400/503, recommendations no-match/503/429, extension 404/409/403, write guard; save real responses in `evidence/api/`.
- [x] **T336** — Browser journey on isolated local D1: purchase → receipt status pending → processed; semantic vs SQL; recommendation cards vs D1 price/stock; courses required/all; capture screenshots, Network and direct SQL. Label fake AI if used; real AI only after T338. **Done 2026-12-15 in this copy**: local purchase order #1 (book 1, qty 1, `$39.00`), stock 5 → 4, `pending` → `processed`, with screenshots (`evidence/browser/order-pending.jpeg`, `order-processed.jpeg`), the captured request/response bodies (`evidence/browser/network-local.txt`) and direct D1 output (`evidence/browser/lab3-browser-db.txt`); courses required/all (`course-db301-required.jpeg`, `course-db301-all.jpeg`, `course-empty.jpeg`); semantic and recommendation 503 `DEPENDENCY_UNAVAILABLE` with no provider text (`evidence/browser/semantic-503.jpeg`). The deployed Worker is live read-only with an empty demo index, so a deployed browser check of real AI cards remains **Not run**.

## Phase 7 — Convergence, AI analysis, release

- [x] **T337** — Run the full local regression (`typecheck`, `build`, `test:unit`, `test:ui`, `test:fts`, `test:integration`, `test:negative`) and record exact output; keep Lab 2 concurrency/negative-control results intact. Final result after CHG-003: 0 errors; 202.9 kb; unit 27/27; UI 25/25; FTS PASS; integration 22/22 + 45/45 + 38/38; negative control PASS.
- [ ] **T338** — Opt-in real-account run (**partially executed, not complete**): the deployment exists and the read-only checks were executed on it — remote smoke (`evidence/deployments/smoke-read-only.txt`, `remote-static.txt`), real rate limiter (12-call burst → 11 × `200` then `429 RATE_LIMITED`; configured 10, observed 11 — `remote-rate-limit-clean.txt`), real Workers AI + Vectorize answered on the empty demo index (`remote-semantic.txt` → `200 {"books":[]}`; `remote-recommendation.txt` → explicit no-match), Time Travel bookmark (`time-travel.txt`). **Not run** and still required for this task: demo-index population from remote D1, real semantic and RAG answers with D1 prices/stock, the CHG-003 generation check, a real Queue round-trip reaching `processed`, and the documented `200` × 10 → `429` × 2 burst (observed 11 allowed, not 10). Locally the AI routes fail closed with 503 (`evidence/api/lab3-ai-unavailable.txt`), which is the honest local result, not a pass for this task.
- [x] **T339** — AI error analysis: use a real observed agent error or an explicitly labelled instructor-seeded faulty query (for example the missing `course_books` join); document violated AC, root cause, corrected SQL and regression test. Do not present a seeded fault as an observed AI error. Done in `docs/ai-error-analysis.md` with nine entries observed in this copy: the foreign fallback URL in the evaluation script, the empty-env-var URL error, the `EBUSY` evidence-file clash, the PowerShell JSON-quoting failure, the mojibake capture, the prevented `.dev.vars` typecheck issue, the placeholder `database_id` note, the Wrangler 4.50 `queues create` API rejection, and the missing `workers.dev` subdomain at `deploy`. The sample project's `TypeError` and deprecated-model incidents are described as theirs, not as ours.
- [x] **T340** — Update `docs/traceability.md` with AC → spec → SQL → code/UI → test/evidence and actual result; fill `docs/browser-test-report.md`; mark every unrun/deployed row `Not run`.
- [x] **T341** — Update the wiki (`index`, `log`, `design-decisions`, `test-results-and-lessons`, `sources/lab3-events-recommendation.md`) only from executed evidence; record CHG-002, the two-index rationale, the FTS5 export limitation and the fake-vs-real AI boundary.
- [ ] **T342** — Review the diff, commit on a feature branch; tag the release only after all required results are real. **Partially done 2026-12-15**: repository initialised on `main`; commits `6047237` (own submission) and `87b27f4` (local verification + read-only deployment) pushed to `https://github.com/Dalar36/Online-Bookstore`; CI green on `main` (`https://github.com/Dalar36/Online-Bookstore/actions/runs/49534519859`, `success`) and on tag `v1.0.0` (`https://github.com/Dalar36/Online-Bookstore/actions/runs/49534878053`, `success`); tag `v1.0.0` pushed. Deviations: committed on `main` rather than a feature branch, and the tag was created while T338's ranked real-AI/Queue/cron checks remain **Not run** — its message scopes the tag to “local verification and read-only deployment complete”. Evidence: `evidence/deployments/github-ci.txt`.

## Task → AC map

| Task | AC |
|---|---|
| T307–T309, T326 | AC-EVT-01, 02, 03, 04 |
| T310, T327 | AC-EVT-05 |
| T311, T328 | AC-EXT-01…06 |
| T313, T315, T330 | AC-SEM-01, 02; AC-UI-06 |
| T316, T317, T331 | AC-RAG-01, 02, 03; AC-UI-07 |
| T314, T331, T338 | AC-SEC-01 |
| T319–T324, T332 | AC-UI-06, 07 |
| T333–T336 | All local evidence |
| T338–T341 | Remote evidence, traceability, wiki |

## Approval notes

- T302 (resource gate) is done; T338 is the open remote task and was only partially executed on the read-only deployment.
- T301 must complete before T302. No task beyond T301 may start until the student approves the plan and tasks.
- If the Cloudflare account cannot provide `AI_LIMITER` or the model, record the actual failure and use the documented Access fallback; do not silently skip AC-SEC-01.
