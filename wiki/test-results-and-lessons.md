# Test results and lessons

Actual execution record for this working copy. Every row below was executed on
2026-12-15; unexecuted checks are listed as **Not run** with the reason.

Environment: Windows 10.0.19044, Node **v22.23.5**, npm **10.9.9**, Git 2.56.1,
Wrangler **4.50.0**, Vitest **3.2.4**. Repository
`C:\Users\zhams\Ayusha\online-bookstore-STUDENT` (git repository was initialised and
pushed to GitHub later on 2026-12-15; the copy itself arrived without `.git`).

## Lab 0 results

| Verification | Command | Result | Evidence |
|---|---|---|---|
| Dependency install | `npm ci` | PASS, exit 0, 193 packages; 11 advisories reported (1 moderate, 6 high, 4 critical) | terminal transcript |
| Worker types | `npm run generate-types` | PASS, exit 0 | `evidence/setup/generate-types.txt` |
| TypeScript | `npm run typecheck` | PASS, 0 errors across worker/client/tests projects | `evidence/setup/typecheck.txt` |
| React build | `npm run build` | PASS, `public/assets/app.js` 202.9 kb (207,757 bytes) | `evidence/setup/build.txt` |
| Local D1, migrations | `npm run db:local` | PASS, `0001`–`0004` applied | `evidence/sql/lab1-migrations.txt` |
| Local D1, seed | `npm run seed:local` | PASS, exit 0 | `evidence/sql/lab1-seed.txt` |
| Health API | `GET /api/health` | 200, `{"status":"ok","d1":1}` | `evidence/browser/dev-server-8790.log` |
| Catalog in the browser | open `/` on `127.0.0.1:8790` | 6 books from D1, `Advanced SQL` sold out | `evidence/browser/catalog-full.jpeg` |
| Tool versions | `node -v`, `npm -v`, `git --version`, `wrangler --version`, `vitest --version` | recorded | `evidence/setup/tool-versions.txt` |
| Spec Kit init | — | **Not run** — `.specify/` and `.agents/skills/` came with the copy; not regenerated | — |

## Lab 1 results

| Verification | Command | Result | Evidence |
|---|---|---|---|
| Schema | `wrangler d1 execute --local` on `sqlite_master`, `d1_migrations`, `PRAGMA foreign_key_list` | PASS, 4 migrations in order, FTS shadow tables + 3 triggers, all FKs resolve | `evidence/sql/schema.txt` |
| Seed | `npm run seed:local` | PASS, 6 books / 3 categories / 2 customers + 4 courses | `evidence/sql/lab1-seed.txt` |
| Catalog API | `GET /api/books`, `GET /api/books/1` | 200, camelCase fields, `priceCents 3900`, `stock 4` | `evidence/api/api-books.txt`, `api-book-1.txt` |
| Detail errors | `GET /api/books/9999` | 404 | `evidence/api/api-book-404.txt` |
| Search | `?q=database` in `like` and `fts` | 200, ids `[1,2]` in both | `evidence/api/api-search-like.txt`, `api-search-fts.txt` |
| Search case-fold | `?q=DATABASE` | 200, body identical to lower case (`Content-Length: 308`) | `evidence/api/api-search-upper.txt` |
| Empty result | `?q=unknownxyz` | 200, `{"books":[]}` | `evidence/api/api-search-none.txt` |
| Query validation | missing `q`, 101 chars, whitespace-only | 400 `INVALID_INPUT` in all three | `evidence/api/api-search-missing-400.txt`, `api-search-long-400.txt`, `api-search-whitespace-only-400.txt` |
| CHG-001 after | `?q=%20%20database%20%20` | 200, ids `[1,2]` — identical to `q=database` | `evidence/api/api-search-whitespace-after.txt` |
| CHG-001 after | `?q=alex%20kim` | 200, ids `[1,6]` — internal space preserved | `evidence/api/api-search-alex-kim.txt` |
| Unknown API | `GET /api/nope` | 404 JSON envelope | `evidence/api/api-unknown-404.txt` |
| Browser search | `database` + FTS5 | network `mode=fts`, 2 cards | `evidence/browser/search-fts-full.jpeg` |
| Browser detail | `View details` on book 1 | `$39.00`, `In stock: 5` from `/api/books/1` | `evidence/browser/book-detail-full.jpeg` |

## Lab 2 results

| Verification | Command | Result | Evidence |
|---|---|---|---|
| Unit tests | `npm run test:unit` | PASS 28/28 across 6 files | `evidence/tests/unit.txt` |
| UI tests | `npm run test:ui` | PASS 25/25 across 4 files | `evidence/tests/ui.txt` |
| FTS5 sync | `npm run test:fts` | PASS, 12 checks: backfill, insert, rename, delete, stock-only update, rebuild, no stemming | `evidence/tests/lab2-fts.txt` |
| Integration phase A | `WRITES_ENABLED=false` | PASS 22/22 (starter, write guard, Lab 1 catalog) | `evidence/tests/integration.txt` |
| Integration phase B | `WRITES_ENABLED=true` | PASS 45/45 (orders, FTS, 20 concurrency trials) | `evidence/tests/integration.txt` |
| D1 assertions | `scripts/assert-lab2-db.mjs` after both Workers stopped | PASS, 112 check lines / 0 FAIL over 82 JSONL outcomes | `evidence/tests/lab2-db-assertions.txt` |
| Concurrency | 20 trials, two concurrent POSTs per trial, stock 1 each | 20 committed, 20 rejected, 20 replays, 0 negative stock | `evidence/tests/lab2-concurrency.txt`, `.json` |
| Negative control A | unsafe purchase, no CHECK, no batch | Oversell in 20/20 trials | `evidence/tests/lab2-negative-control.json` |
| Negative control B | unsafe purchase, CHECK restored | 0/20 negative stock, but 20/20 orphan orders | same file |
| Negative control C | real `POST /api/orders` | 20/20 safe | same file |
| Direct HTTP | `npm run api:check` | PASS, 29/29 | `evidence/api/lab2-orders.txt` |

## Lab 3 results

| Verification | Command | Result | Evidence |
|---|---|---|---|
| Integration phase C | fake AI/Vectorize/Queue test Worker | PASS 38/38 (events, status, extension, semantic, RAG, 429) | `evidence/tests/integration.txt` |
| D1 assertions | `scripts/assert-lab3-db.mjs` | PASS, 9 checks: inbox consistency, projection equality, status fixtures, M:N integrity | `evidence/tests/lab3-db-assertions.txt` |
| Direct HTTP | `npm run api:check:lab3` | PASS, 35/35 with labelled fakes | `evidence/api/lab3-api-check.txt` |
| Browser journey | local Worker `127.0.0.1:8790` | order #1, book 1, qty 1, unit/total $39.00, stock 5→4, pending → processed | `evidence/browser/order-pending.jpeg`, `order-processed.jpeg`, `network-local.txt` |
| Queue round-trip | same journey on the local simulator | `QUEUE bookstore-2024077-order-events 1/1 (47ms)` | `evidence/browser/dev-server-8790.log` |
| Direct D1 proof | `SELECT` on orders/items/events/processed/sales | one order with `request_key cc6530b3…`, one item `3900`, `order.created` published + processed, `sales_daily 2026-12-15 / 1 / 1`, stock 4 | `evidence/browser/lab3-browser-db.txt` |
| Idempotency | replay same key+body | 200, identical receipt, `orders` still 1 | `evidence/api/lab3-local-checks.txt` |
| Conflict | same key, `qty=2` | 409 `IDEMPOTENCY_CONFLICT` | same file |
| Status scoping | right / wrong / no key / unknown id | 200; three identical 404 `ORDER_NOT_FOUND` | same file |
| Sold out | book 6, fresh key | 409 `INSUFFICIENT_STOCK`, no order row | same file + `evidence/browser/sold-out-error.jpeg` |
| Extension UI | course DB301 required / all / `EMPTY` | 2 required; 3 with optional sold-out; empty message | `evidence/browser/course-*.jpeg` |
| AI unavailable locally | semantic + recommendation | 503 `DEPENDENCY_UNAVAILABLE`, constant message | `evidence/api/lab3-ai-unavailable.txt`, `semantic-503.jpeg` |
| Support runtime | Worker log | real `GET /api/books/semantic` 503 because "Binding AI needs to be run remotely" | `evidence/browser/dev-server-8790.log` |

## Search evaluation

| Verification | Command | Result | Evidence |
|---|---|---|---|
| LIKE / FTS5 / vector latency | `npm run eval:search` with `SEARCH_EVAL_REMOTE=https://online-bookstore-2024077.2024077-f08.workers.dev` | LIKE median 5.72 ms (n=30), FTS5 5.62 ms (n=30), real vector 543.64 ms (n=30); 6 queries × 5 trials × 3 methods; `generatedAt 2026-12-15T13:22:41.202Z`, `failures: 0`, `RESULT: PASS` | `evidence/search/search-eval.txt`, `.json` |
| LIKE / FTS5 / vector latency at `0.6` | same command after the redeploy | LIKE median **8.03 ms**, FTS5 **7.57 ms**, real vector **529.03 ms** (n=30 each); `generatedAt 2026-12-16T02:31:34.745Z`, `failures: []`, `RESULT: PASS`; Q6 empty on 5/5 trials, Q1-Q5 recall 1.00 | `evidence/search/search-eval-06.txt`, `.json`, `console-06.txt` |
| Query plans | same run | LIKE `SCAN books`; FTS5 virtual-table index + PK lookup | same file |
| Vector mode | same run against our Worker's populated 6-vector index | ranked real books; recall 1.00 on Q1–Q5; Q4 `normalization ERD` ranks book 2 first (0.7259), Q5 `beginner relational database` ranks 1,2 first (0.8178, 0.6777); Q6 `zzznomatch` returns five irrelevant books 0.5149–0.5444 at threshold 0.5 | same file, `docs/search-evaluation.md` |

## Deployment (2026-12-15, account `f0811a52…`)

| Verification | Result | Evidence |
|---|---|---|
| Live URL / versions | `https://online-bookstore-2024077.2024077-f08.workers.dev`: initial read-only `9b4183b8-38fa-4b61-bc7b-5fb35a4dca56`; write window `213cfb54-44ee-4c94-9d9f-e08f15df6599`; restored read-only `ac1e7c9c-a67f-46bc-99b2-b2768a2a197a`; current CHG-004 redeploy `ecbc87c3-3346-4c4f-b0d2-44a37d976f10` (`WRITES_ENABLED=false`, `AI_INDEXING_ENABLED=false`, `MIN_SEMANTIC_SCORE=0.6`) | `evidence/deployments/deploy-history-final.txt`, `write-window-deploy.txt`, `restore-read-only-deploy.txt`, `redeploy-06-status.txt`, `redeploy-06-history.txt` |
| Redeploy verification at `0.6` | Q1 `1,2,6`, Q2 `6,1`, Q3 `1,6,2`, Q4 `2`, Q5 `1,2,6`, Q6 `{"books":[]}`; relevant recommendation `200` in 1541 ms with book 1 `3900`/stock 4; out-of-domain recommendation `{"answer":"No relevant verified books found.","books":[]}`; 3/3 hydration `MATCH` | `evidence/deployments/redeploy-06-remote.txt` |
| Baseline before write window | demo index empty; remote D1 6 books, 0 orders/events/processed/sales, stock sum 27 | `evidence/deployments/write-window-before.txt` |
| Write-window reindex | `POST /api/dev/reindex` `200 {"indexed":6}` at 12:54:26Z; demo index `vectorCount 6`, IDs 1–6, dimensions 384, mutation processed `2026-12-15T12:54:30.872Z`; immediate poll saw 0 before 6 (eventual consistency) | `write-window-reindex.txt`, `write-window-index.txt` |
| Write-window real order + Queue round-trip | `POST /api/orders` order #1 `201` in 1091 ms, `unitPriceCents 3900`, `totalCents 3900`; status `200 pending` then `200 processed` ~5.7 s later; remote D1: one order id 1 key `write-window-20261215-order-01`, item `(1,1,1,3900)`, event 1 `published_at 12:57:01`/`processed_at 12:57:07`, processed event 1, `sales_daily 2026-12-15 / book 1 / qty 1`, stock `4/3/8/7/4/0` sum 26, summary equality 1/1/1/1/1 | `write-window-order.txt`, `write-window-d1.txt`, `final-remote-d1.txt` |
| Deployed cron drain (controlled) | reset event 1 `published_at = NULL` after processing (1 change, 12:58:13Z); next `*/5` tick set `published_at 2026-12-15 13:00:30` (observed 13:00:32Z) while `processed_at 12:57:07`, processed rows 1 and `sales_qty 1` unchanged — `RESULT: DRAINED`; controlled simulation, not a natural crash | `write-window-cron-drain.txt` |
| Restored read-only smoke + status scoping | health `200 {"status":"ok","d1":1}`; `GET /api/books/1` price 3900 stock 4; `POST /api/orders` and `POST /api/dev/reindex` `403 WRITES_DISABLED`; right key `200 {"status":"processed"}`, wrong/no key/unknown id 9999 → identical `404 ORDER_NOT_FOUND`; index still 6 vectors | `restore-read-only.txt`, `restore-status-scoping.txt`, `restore-vectorize-info.txt` |
| Real AI routes, populated index | Q5 `200` in 1060 ms ids `1,2,6,5,3` scores `0.8178322…0.5166597`; Q4 `200` ids `2,1,6,5,3` scores `0.72588485…0.50098324`; Q6 `zzznomatch` `200` five books `0.54435813…0.51490587`; 16/16 hydration checks `MATCH` | `evidence/deployments/remote-ai-real.txt` |
| Real RAG / CHG-003 generation | `POST /api/recommendations` `200` in 2439 ms; answer `"For a beginner in relational databases, an introductory book is recommended."`; book 1 `priceCents 3900`, `stock 4` matched `/api/books/1` | `evidence/deployments/remote-ai-real.txt` |
| Initial read-only smoke (history) | health `200 {"status":"ok","d1":1}`; 6 books stock `5/3/8/7/4/0`; `POST /api/orders` `403 WRITES_DISABLED`; `/`, `/styles.css`, `/assets/app.js` `200` | `evidence/deployments/smoke-read-only.txt`, `remote-static.txt` |
| Real AI routes, empty index (history) | semantic `200 {"books":[]}`; recommendation `200 {"answer":"No relevant verified books found.","books":[]}` | `evidence/deployments/remote-semantic.txt`, `remote-recommendation.txt` |
| Real rate limiter | empty-index 12-call burst after 125 s idle: 11 × `200`, then `429 RATE_LIMITED` from call 12 (rejection 48–66 ms); populated-index burst after ≥125 s idle: 11 × `200` (854 ms first, then ~459–594 ms, mean 542 ms), call 12 `429` in 12 ms; configured `limit: 10`, observed 11 both times | `evidence/deployments/remote-rate-limit-clean.txt`, `remote-rate-limit-populated.txt` |
| Time Travel bookmarks | pre-window `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978`; final after write/restore `0000000e-00000000-00005142-1e7a670f477d4f03188a28c01bafbc78`; restore not attempted | `evidence/deployments/time-travel.txt`, `time-travel-final.txt` |

## Repository, CI and release (latest snapshot 2026-12-16T02:26Z; earlier 01:47:21Z, 01:39:25Z, 01:23:47Z and 2026-12-15)

| Verification | Result | Evidence |
|---|---|---|
| Repository | `https://github.com/Dalar36/Online-Bookstore`, `main` at `85506c9` after the CHG-004/C-02/T408 commit (commits `6047237`, `87b27f4`, `b6a6964`, `0d5e7f8` = write-window evidence + docs, `12fb457`, `d803bf6`, `2cb8088` = CI-recording docs and snapshots, `85506c9`), clean working tree at the 2026-12-16T02:26Z capture, 315 tracked files, 0 tracked under `evidence/_inherited/`; earlier `2cb8088` / 307 files / clean, `d803bf6` / 303 files / clean, `12fb457` / 299 files / clean, `0d5e7f8` / 296 files / clean and `b6a6964` / 277 files / dirty | `evidence/deployments/github-ci-push-d803bf6.txt`, earlier `github-ci-push-12fb457.txt`, `github-ci-push-0d5e7f8.txt` and `github-ci-current.txt`; the seventh and eighth runs were verified in chat |
| CI on `main` (`87b27f4`) | run `49534519859`: `completed` / `success`; `verify` job steps checkout, Node setup, lockfile check, `npm ci`, `generate-types`, `typecheck`, `build`, `test` all `success` | `github-ci.txt`, `github-ci-runs.json`, `github-ci-jobs-49534519859.json` |
| CI on tag `v1.0.0` (`87b27f4`) | run `49534878053`: `completed` / `success`; same successful steps | `github-ci.txt`, `github-ci-jobs-49534878053.json` |
| CI on `main` (`b6a6964`) | run `49538942278`: `completed` / `success`; same successful steps | `github-ci-current.txt`, `github-ci-jobs-49538942278.json` |
| CI on `main` (`0d5e7f8`, write-window evidence + docs) | run `49559741648`: `completed` / `success`; same successful steps | `github-ci-push-0d5e7f8.txt`, `github-ci-runs-after-push.json`, `github-ci-jobs-49559741648.json` |
| CI on `main` (`12fb457`, CI-recording docs) | run `49692033962`: `completed` / `success` (created 2026-12-16T01:21:41Z, updated 01:22:54Z); same successful steps | `github-ci-push-12fb457.txt`, `github-ci-runs-12fb457.json`, `github-ci-run-49692033962.json`, `github-ci-jobs-49692033962.json` |
| CI on `main` (`d803bf6`, CI-run snapshot) | run `49694174277`: `completed` / `success` (created 2026-12-16T01:36:09Z, updated 01:37:20Z); same successful steps | `github-ci-push-d803bf6.txt`, `github-ci-runs-d803bf6.json`, `github-ci-run-49694174277.json`, `github-ci-jobs-49694174277.json` |
| CI on `main` (`2cb8088`, CI-run-49694174277 snapshot) | run `49695764370`: `completed` / `success` (created 01:47:04Z, updated 01:48:19Z); job `verify` and all steps `success` | verified in chat; not committed per the freeze decision |
| CI on `main` (`85506c9`, CHG-004/C-02/T408) | run `49701325441`: `completed` / `success` (created 2026-12-16T02:25:05Z, updated 02:26:03Z); job `verify` and all steps `success` | verified in chat; not committed per the freeze decision |
| Release tag | `v1.0.0` annotated tag object `a448e15607dec552c11b32565d66e5f30df8e2be` peels to `87b27f4b0dafe98cfce0794f6f49a641c4083c13` (printed in full in `github-ci-push-d803bf6.txt`), present locally and on `origin` | `github-ci-push-d803bf6.txt` |

## Not run

| Check | Reason |
|---|---|
| Forced remote queue retry (AC-EVT-03) | No safe failure injection was executed; local fakes prove committed-event, `DependencyError` and retry paths. The real Queue round-trip and controlled cron drain ran but did not force a consumer failure |
| Deployed browser rendering of real AI cards | Deployed AI routes were checked at HTTP/API level (`remote-ai-real.txt`); a deployed browser session with real AI cards was not captured |
| Out-of-domain recommendation on populated index | Executed on the redeployed `0.6` Worker: `200 {"answer":"No relevant verified books found.","books":[]}` (`redeploy-06-remote.txt`); no longer unrun |
| Mobile viewport, throttling, screen-reader output | Not attempted, not claimed |
| `wrangler dev --remote` | Not attempted; the deployment is the real-account target |
| Time Travel restore | Irreversible; only the bookmarks were read |

## Lessons learned

1. `npm ci` from the committed lockfile installs 193 packages on Node 22 exactly as
   `engines` requires; the earlier sample host's Node 26 deviation does not apply here.
2. The all-zero `database_id` is sufficient for `--local` but never for a remote
   deployment; `docs/deployment-report.md` says so explicitly.
3. `scripts/test-fts.mjs` writes its own `evidence/tests/lab2-fts.txt`. Redirecting the
   same command's stdout to that path produced `EBUSY`; the console transcript now goes
   to `evidence/tests/fts-console.txt`.
4. Windows PowerShell 5.1 strips embedded double quotes from a native command argument,
   so `curl.exe` received invalid JSON and the API correctly answered `400 INVALID_INPUT`.
   Writing the body to a temp file and sending `--data-binary "@file"` separates a shell
   artefact from an application defect.
5. PowerShell re-encodes native output on redirection; Wrangler's UTF-8 table borders
   turned into mojibake and `--version` into `???`. Evidence is captured with
   `cmd /c "... > file 2>&1"` and read back as UTF-8; the files on disk were always valid.
6. `Env` types are a compile-time promise, not a runtime guarantee. The local Lab 1/2
   configuration has no Queue producer, so `hasOrderQueue()` turns a missing binding into
   a `DependencyError` instead of a `TypeError`.
7. D1 serializes writes, so 20/20 safe trials alone prove little. The module-level barrier
   in the negative control releases both requests after their `SELECT`, which is what made
   the unsafe path oversell 20/20 times — that is what gives the safe result detection power.
8. The CHECK constraint and the atomic batch solve different problems: with the CHECK
   restored but no batch, stock never went negative yet 20/20 trials left an orphan order.
9. `wrangler dev --local` disables remote bindings, so a local run cannot exercise real
   Vectorize, Workers AI or the real 10/60 limiter. Phase C wraps the real Worker with
   deterministic fakes and every result is labelled; claiming real AI evidence from it
   would be fabrication.
10. The outbox and the inbox answer different questions. `published_at` says "a message
    was sent"; `processed_events` says "the projection was applied". Using the outbox
    column as the duplicate check would double-count after a crash between send and update.
11. `wrangler types` without `.dev.vars` generates `WRITES_ENABLED: "false"` and makes the
    write-guard comparison fail typecheck. Creating `.dev.vars` (`WRITES_ENABLED=true`)
    before `generate-types` avoided that; `typecheck` was clean on the first run here.
12. A hard-coded fallback URL in an evaluation script is worse than a missing feature:
    `scripts/search-eval.mjs` defaulted to the sample project's live Worker, so the first
    vector run silently measured a foreign deployment. The default was removed and the
    contaminated `evidence/search/` was deleted and re-measured (see
    `docs/ai-error-analysis.md` entry 1).
13. In the in-app browser, `browser.click` on a card below the fold failed with
    `DOM.getNodeForLocation failed`; the reliable path was `evaluate` + DOM `.click()` on
    the element found by text. Tooling quirk, not an application bug — the UI tests click
    the same button successfully in jsdom.
14. Two Workflows matter for honesty: a "PASS" from a fake provider and a "PASS" from a
    real one are different rows in `docs/traceability.md`. Keeping them separate is what
    lets the remaining Not-run parts (forced remote queue retry, deployed browser AI
    cards) stay visible instead of being averaged into a green submission.
15. A deliberate write window and a fast restore worked better than leaving writes on or
    never populating the demo index: the student deployed with `--var` overrides, the
    agent ran the planned checks, and the student re-deployed the read-only defaults.
    The populated demo index persisted across the restore, while writes went back to
    `403 WRITES_DISABLED`. The deployed cron observation is a **controlled** reset of
    `published_at` on an already-processed event, not a naturally occurring crash.
16. The limiter's configured `limit: 10` accepted 11 requests before `429` on both the
    empty-index and populated-index bursts; rejection stayed fast (12 ms populated, 48–66
    ms empty) and no AI work ran after rejection. That is recorded as observed behavior,
    not silently adjusted or claimed to match the documented count.

## Open issues

- Repository `https://github.com/Dalar36/Online-Bookstore` is pushed (`main` at `85506c9`
  after the CHG-004/C-02/T408 commit, 315 tracked files, tag `v1.0.0` still at `87b27f4`);
  CI runs `49534519859`, `49534878053`, `49538942278`, `49559741648`, `49692033962`,
  `49694174277`, `49695764370` and `49701325441` are green; no PR was opened per the
  approved decision, and commits are on `main` rather than a feature branch. This
  documentation update commit triggers the ninth identical `verify` run, reported in chat.
- `docs/proposal.md` is approved by the student (2026-12-15).
- The spec task list shows T302 **done**, T338 **partially executed** (real write window,
  Queue round-trip, controlled cron drain, restored AI/RAG answers, three-method
  evaluation and populated burst executed; forced remote retry and deployed browser
  rendering of real AI cards remain **Not run**) and T342 **partially done** (tag cut on
  `main` before the write-window checks).
- Remote deployment is live read-only at version `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`
  (`MIN_SEMANTIC_SCORE=0.6`), with the demo
  index populated with 6 vectors. Confirmed Not run: forced remote retry (AC-EVT-03),
  deployed browser rendering of real AI cards, `wrangler dev --remote`, Time Travel
  restore, mobile/throttling/a11y. The out-of-domain recommendation on the populated index
  was executed after the redeploy and returned an empty result.
- CHG-004 (threshold 0.6 based on measured Q6 scores 0.5149–0.5444 vs lowest relevant
  0.6570) was approved on 2026-12-16, implemented in config, code, spec and tests, and
  redeployed by the student; Q6 `zzznomatch` is now empty on 5/5 search-evaluation
  trials. The constitution (`C-02`)
  is ratified and `T408` is closed with a local browser/Network/direct-SQL pass.
