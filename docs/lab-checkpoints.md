# Lab checkpoints (see course plan §§8–15)

State of this working copy on 2026-12-15. `[x]` means it was executed here and the
evidence is listed in `evidence/INDEX.md`. `[ ]` means it was **not** executed and
must stay Not run until the student does it.

## Lab 0
- [x] Actual versions recorded: Node v22.23.5, npm 10.9.9, Wrangler 4.50.0, Vitest 3.2.4, Windows 10.0.19044 (`evidence/setup/tool-versions.txt`).
- [x] Clean `npm ci` (193 packages), `generate-types`, `typecheck` (0 errors), `build` (202.9 kb).
- [x] `.dev.vars` created locally from `.dev.vars.example` (`WRITES_ENABLED=true`); gitignored, never committed.
- [x] Local health `{"status":"ok","d1":1}` and React shell in the browser (`evidence/browser/catalog-full.jpeg`).
- [x] Proposal has student identity, GitHub URL and local path (`docs/proposal.md`), approved by the student on 2026-12-15.
- [ ] Spec Kit re-init on this machine — **Not run**: `.specify/` and `.agents/skills/` came with the copy and were not regenerated. Regenerate only if the course requires a fresh `specify init`.

## Lab 1 — catalog and SQL search
- [x] Migration `0001_initial.sql` applied unchanged; six tables with CHECK/FK constraints (`evidence/sql/schema.txt`).
- [x] Seed applied (`evidence/sql/lab1-seed.txt`).
- [x] Search ACs verified by integration tests and direct HTTP (`evidence/api/api-search-*.txt`).
- [x] React catalog, search, detail, empty and error states (`evidence/browser/catalog-full.jpeg`, `search-fts-full.jpeg`, `book-detail-full.jpeg`).
- [x] Extension draft and M:N relationship (`courses` — `course_books` — `books`).

## Lab 2 — FTS5, purchase, concurrency
- [x] FTS5 triggers, rebuild and no-stemming behaviour: 12 checks PASS (`evidence/tests/lab2-fts.txt`).
- [x] Atomic purchase, stock CHECK, outbox insert, write guard, error envelope (`evidence/api/lab2-orders.txt`, 29 PASS).
- [x] Idempotency: same key + payload → 200 same receipt; changed payload → 409 `IDEMPOTENCY_CONFLICT` (`evidence/api/lab3-local-checks.txt`).
- [x] 20 concurrency trials: one 201 + one 409 per trial, 0 negative stock (`evidence/tests/lab2-concurrency.txt`).
- [x] Negative control: without CHECK 20/20 oversell; with CHECK 0/20 negative stock but 20/20 orphan orders; safe path 20/20 (`evidence/tests/lab2-negative-control.json`).
- [x] D1 assertions: 112 PASS / 0 FAIL (`evidence/tests/lab2-db-assertions.txt`).

## Lab 3 — events, semantic search, RAG
- [x] Queue producer + consumer on the local simulator; real round-trip in the browser (`QUEUE bookstore-2024077-order-events 1/1` in `evidence/browser/dev-server-8790.log`).
- [x] Inbox idempotency and `sales_daily` projection (`evidence/tests/lab3-db-assertions.txt`, `evidence/browser/lab3-browser-db.txt`).
- [x] Scoped status endpoint: pending → processed; wrong/missing/unknown key → identical 404 (`evidence/api/lab3-local-checks.txt`).
- [x] Semantic search, RAG and rate limit verified **against deterministic fakes** (`evidence/api/lab3-api-check.txt`, 35 PASS).
- [x] Provisioned the student's own Cloudflare resources and deployed (student-run): `https://online-bookstore-2024077.2024077-f08.workers.dev`, initial read-only version `9b4183b8-38fa-4b61-bc7b-5fb35a4dca56`; remote smoke and static 200 (`evidence/deployments/smoke-read-only.txt`, `remote-static.txt`, `deploy-history-final.txt`).
- [x] Deliberate write window (student-run deploy version `213cfb54-44ee-4c94-9d9f-e08f15df6599`) then restored read-only (student-run deploy version `ac1e7c9c-a67f-46bc-99b2-b2768a2a197a`, `WRITES_ENABLED=false`, `AI_INDEXING_ENABLED=false`, `MIN_SEMANTIC_SCORE=0.5`): `evidence/deployments/write-window-deploy.txt`, `restore-read-only-deploy.txt`.
- [x] Demo index populated during the write window: `POST /api/dev/reindex` → `200 {"indexed":6}`; `vectorize info` shows 6 vectors IDs 1–6, mutation processed 2026-12-15T12:54:30.872Z (eventual visibility: 0 immediately, 6 by 12:56:18Z) (`evidence/deployments/write-window-reindex.txt`, `write-window-index.txt`, `restore-vectorize-info.txt`).
- [x] Real purchase + Queue round-trip on the deployment: order #1 `201` (`3900`/`3900`), status `pending` → `processed`; remote D1 shows order/event published 12:57:01/processed 12:57:07, `processed_events` 1, `sales_daily` 2026-12-15 book 1 qty 1, stock `4/3/8/7/4/0` (sum 26) (`evidence/deployments/write-window-order.txt`, `write-window-d1.txt`, `final-remote-d1.txt`).
- [x] Deployed `*/5` cron drain observed (controlled reset): after `UPDATE order_events SET published_at = NULL WHERE id = 1 AND processed_at IS NOT NULL` (1 change, 12:58:13Z), the next tick set `published_at = 2026-12-15 13:00:30` while `processed_at`, processed rows 1 and sales_qty 1 were unchanged — duplicate delivery did not double-count. Controlled simulation, not a natural crash (`evidence/deployments/write-window-cron-drain.txt`).
- [x] Restored read-only smoke + real-order status scoping: health `200 {"status":"ok","d1":1}`; `GET /api/books/1` price 3900 stock 4; `POST /api/orders` and `POST /api/dev/reindex` → `403 WRITES_DISABLED`; status right key `200 {"status":"processed"}`, wrong/no key/unknown id → identical `404 ORDER_NOT_FOUND` (`evidence/deployments/restore-read-only.txt`, `restore-status-scoping.txt`).
- [x] Real Workers AI + Vectorize ranked semantic answers on the populated index (restored version `ac1e7c9c…`): Q5 `beginner relational database` `200` ids `1,2,6,5,3` scores `0.8178…0.5167`; Q4 `normalization ERD` `200` ids `2,1,6,5,3` scores `0.7259…0.5010`; negative-control Q6 `zzznomatch` returned five unrelated books (0.5149–0.5444) at threshold 0.5; 16/16 D1 hydration checks `MATCH` (`evidence/deployments/remote-ai-real.txt`).
- [x] Real CHG-003 generation check: `POST /api/recommendations` `200` in 2439 ms, non-empty answer, book 1 `priceCents 3900`, `stock 4` matched `/api/books/1` from D1 (`evidence/deployments/remote-ai-real.txt`).
- [x] CHG-004 redeploy (student `npx wrangler deploy`, version `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`, `MIN_SEMANTIC_SCORE=0.6`, writes still disabled): Q1-Q5 keep every expected id, Q6 `zzznomatch` -> `{"books":[]}`, relevant recommendation `200` with book 1 `3900`/stock 4, out-of-domain recommendation `{"answer":"No relevant verified books found.","books":[]}`, 3/3 hydrated ids `MATCH` (`evidence/deployments/redeploy-06-status.txt`, `redeploy-06-history.txt`, `redeploy-06-remote.txt`).
- [x] Real rate limiter on the deployment: earlier empty-index 12-call burst → 11 × `200` then `429 RATE_LIMITED` from call 12 (rejection 48–66 ms), and populated-index 12-call burst after ≥125 s idle → 11 × `200` (459–854 ms, mean 542 ms) then `429` in 12 ms; configured `limit: 10`, observed 11 both times, recorded as observed (`evidence/deployments/remote-rate-limit-clean.txt`, `remote-rate-limit-populated.txt`).
- [ ] Forced remote queue retry (AC-EVT-03) — **Not run**: no safe failure-injection was executed; committed-event/retry/`DependencyError` paths remain proven with local fakes (`tests/integration/events.test.ts`, `tests/unit/consumer.test.ts`, `tests/unit/outbox.test.ts`).
- [ ] Deployed browser-level rendering of real AI cards — **Not run**: deployed AI routes were checked at HTTP level (`remote-ai-real.txt`); the browser journey is local and local AI cards showed the 503 state. Label T336 deployed browser cards Not run.
- [x] Extension API and UI: required vs `?all=true`, duplicate link, unknown course (`evidence/api/api-course-*.txt`, `evidence/browser/course-*.jpeg`).

## Lab 4 — regression, evaluation, release
- [x] Full local regression: typecheck 0, build 202.9 kb, unit 28/28, UI 25/25, FTS 12 PASS, integration 22+45+38, D1 assertions 112+9 PASS (`evidence/INDEX.md`).
- [x] Traceability per AC (`docs/traceability.md`, 49 rows; local and real-account evidence cited, remaining Not-run parts named).
- [x] Search evaluation with 6 fixed queries × 5 trials over all three methods against our deployment (`SEARCH_EVAL_REMOTE` set): Historical `0.5` run: LIKE 5.72 ms, FTS5 5.62 ms, vector 543.64 ms, Q6 five irrelevant books (`evidence/search/search-eval.txt`/`.json`). Current `0.6` re-run: LIKE 8.03 ms, FTS5 7.57 ms, vector 529.03 ms (n=30 each), `failures: []`, `RESULT: PASS`, Q1-Q5 recall 1.00, Q6 empty on 5/5 trials (`evidence/search/search-eval-06.txt`/`.json`, `docs/search-evaluation.md`).
- [x] Spec convergence against the real schema (`docs/spec-convergence.md`, `evidence/sql/schema.txt`).
- [x] AI error analysis from our own failures (`docs/ai-error-analysis.md`).
- [x] Evidence index without inherited artifacts (`evidence/INDEX.md`).
- [x] GitHub repository, push and a green CI run - `https://github.com/Dalar36/Online-Bookstore`, `main` at `85506c9e2512efde41c4286e040cf8dee7412448` after the CHG-004/C-02/T408 commit (commits `6047237`, `87b27f4`, `b6a6964`, `0d5e7f8`, `12fb457`, `d803bf6`, `2cb8088`, `85506c9`), CI runs `49534519859` (`main` @ `87b27f4`), `49534878053` (tag `v1.0.0` @ `87b27f4`), `49538942278` (`main` @ `b6a6964`), `49559741648` (`main` @ `0d5e7f8`), `49692033962` (`main` @ `12fb457`), `49694174277` (`main` @ `d803bf6`), `49695764370` (`main` @ `2cb8088`) and `49701325441` (`main` @ `85506c9`) all `completed`/`success`; 315 tracked files at latest, 0 tracked under `evidence/_inherited/` (`evidence/deployments/github-ci-push-d803bf6.txt`; the seventh and eighth runs were verified in chat). No PR opened.
- [x] Read-only deployment and remote smoke — student deployed 2026-12-15; smoke captured in `evidence/deployments/`.
- [x] Time Travel bookmarks on our own D1 — pre-window `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978` (`time-travel.txt`) and final `0000000e-00000000-00005142-1e7a670f477d4f03188a28c01bafbc78` (`time-travel-final.txt`). Restore not attempted by design.

## Lab 5 — defense and release
- [ ] Five-minute defense, feedback, final tag — the student runs it after review.
- [x] Tag `v1.0.0` created and pushed on green commit `87b27f4` (CI run `49534878053` `success`; `evidence/deployments/github-ci.txt`). Note: cut on `main` (no feature branch) and scoped to local verification + read-only deployment; full T338 remote AI set remains open.
- [ ] Pull request — **No pull request was opened** and none is planned unless the course asks for one.
- [x] Student decisions - CHG-004 approved and redeployed (`MIN_SEMANTIC_SCORE=0.6`, version `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`, remote re-check captured); constitution `C-02` ratified 2026-12-16 by Zhamsaranov Aldar (2024077); `T408` closed with browser screenshots, Network bodies and direct SQL (`evidence/browser/*t408*`); tag decision: keep `v1.0.0` at `87b27f4` and optionally add `core-b` on the final commit with an honest T338 message. CI run `49701325441` on `85506c9` is `success` (verified in chat).
