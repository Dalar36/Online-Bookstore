# Deployment Report

Status on 2026-12-16: **deployed read-only after a deliberate write window, then redeployed
with the approved CHG-004 threshold `0.6`.** The Worker answers at
`https://online-bookstore-2024077.2024077-f08.workers.dev`
(current version `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`, created 2026-12-16T02:25:19.611Z),
on the student's own account `f0811a52fb2cfbf978fedc9527335fd5` (`2024077@miu.edu.mn`, Free
plan). All resources and outputs below are ours; nothing is copied from another
account. The repository is pushed to
`https://github.com/Dalar36/Online-Bookstore` and CI is green on `main` and on
tag `v1.0.0` (see §7).

## 1. Resources

| Item | Value | Evidence |
|---|---|---|
| Worker | `online-bookstore-2024077` → `https://online-bookstore-2024077.2024077-f08.workers.dev` | `evidence/deployments/deploy-history-final.txt`, `deploy-history.txt` |
| `workers.dev` subdomain | `2024077-f08`, registered through the interactive `wrangler deploy` prompt | `deploy-history.txt`; the first attempt failed before registration |
| D1 binding / name | `DB` / `bookstore-2024077-db` | `wrangler.jsonc` |
| D1 `database_id` | `1039a2d8-bb77-47dc-b5e7-032948ed3511` (created 2026-12-15, region APAC, colo HKG) | `wrangler.jsonc`, `evidence/deployments/d1-create.txt` |
| Queue | `bookstore-2024077-order-events` (producer + consumer, batch 10, 3 retries) — deployed trigger list shows both | `queue-create-retry.txt`, `deploy-history.txt` |
| Vectorize (demo) | `bookstore-2024077-books-demo`, 384, cosine — bound to the Worker, **populated with 6 vectors** (IDs `1`–`6`, mutation processed 2026-12-15T12:54:30.872Z) | `write-window-index.txt`, `restore-vectorize-info.txt` |
| Vectorize (dev) | `bookstore-2024077-books-dev`, 384, cosine — created, not bound | `vectorize-dev.txt` |
| Rate limiter | `AI_LIMITER`, namespace `2024077`, `simple {limit: 10, period: 60}` | `wrangler.jsonc`, `remote-rate-limit-populated.txt` |
| Cron | `*/5 * * * *` registered as a trigger | `deploy-history.txt` |
| Deployed vars (current redeploy) | `WRITES_ENABLED=false`, `AI_INDEXING_ENABLED=false`, `MIN_SEMANTIC_SCORE=0.6` (CHG-004); the redeploy is version `ecbc87c3-3346-4c4f-b0d2-44a37d976f10` (2026-12-16T02:25:19.611Z) | `wrangler.jsonc`, `redeploy-06-status.txt`, `redeploy-06-history.txt` |
| CI | Node 22, `npm ci` → `generate-types` → `typecheck` → `build` → `test` — eight green runs: seven on `main` (`49534519859`, `49538942278`, `49559741648`, `49692033962`, `49694174277`, `49695764370`, `49701325441`) and tag `v1.0.0` (`49534878053`) | `.github/workflows/ci.yml`, `evidence/deployments/github-ci-push-d803bf6.txt`; the seventh and eighth runs verified in chat |

## 2. Executed provisioning and deployment sequence (2026-12-15, student terminal)

Initial provisioning:

```powershell
npx wrangler login
cmd /c "npx wrangler whoami > evidence\deployments\whoami.txt 2>&1"
cmd /c "npx wrangler d1 create bookstore-2024077-db > evidence\deployments\d1-create.txt 2>&1"
#   database_id from the output pasted into wrangler.jsonc
cmd /c "npx wrangler d1 migrations apply DB --remote > evidence\deployments\d1-migrations-remote.txt 2>&1"
cmd /c "npx wrangler d1 execute DB --remote --file=sql/seed.sql > evidence\deployments\d1-seed.txt 2>&1"
cmd /c "npx wrangler d1 execute DB --remote --file=sql/seed-lab3.sql > evidence\deployments\d1-seed-lab3.txt 2>&1"
cmd /c "npx wrangler queues create bookstore-2024077-order-events > evidence\deployments\queue-create.txt 2>&1"   # failed (Wrangler 4.50 defect)
cmd /c "npx -y wrangler@4.173.1 queues create bookstore-2024077-order-events > evidence\deployments\queue-create-retry.txt 2>&1"   # created
cmd /c "npx wrangler vectorize create bookstore-2024077-books-demo --dimensions=384 --metric=cosine > evidence\deployments\vectorize-demo.txt 2>&1"
cmd /c "npx wrangler vectorize create bookstore-2024077-books-dev  --dimensions=384 --metric=cosine > evidence\deployments\vectorize-dev.txt 2>&1"
cmd /c "npx wrangler deploy > evidence\deployments\deploy.txt 2>&1"   # attempt 1: uploaded, could not publish — no workers.dev subdomain
npx wrangler deploy   # interactive: answered "y" to register a workers.dev subdomain, chose 2024077-f08; deployed
cmd /c "npx wrangler d1 time-travel info DB > evidence\deployments\time-travel.txt 2>&1"
cmd /c "npx wrangler deployments list > evidence\deployments\deploy-history.txt 2>&1"
```

The successful interactive deploy printed:

```
Deployed online-bookstore-2024077 triggers (5.30 sec)
  https://online-bookstore-2024077.2024077-f08.workers.dev
  schedule: */5 * * * *
  Producer for bookstore-2024077-order-events
  Consumer for bookstore-2024077-order-events
Current Version ID: 9b4183b8-38fa-4b61-bc7b-5fb35a4dca56
```

Then the two deliberate deployments that bracketed the remote checks:

```powershell
# Open the write window: Student-run. --var overrides keep MIN_SEMANTIC_SCORE=0.5 (the
# default at that time; the current committed default is the approved CHG-004 0.6).
cmd /c "npx wrangler deploy --var WRITES_ENABLED:true --var AI_INDEXING_ENABLED:true > evidence\deployments\write-window-deploy.txt 2>&1"
# Close the write window: Student-run plain deploy restores the read-only defaults.
cmd /c "npx wrangler deploy > evidence\deployments\restore-read-only-deploy.txt 2>&1"
# Read-only confirmation of deployment history.
cmd /c "npx wrangler deployments list > evidence\deployments\deploy-history-final.txt 2>&1"
```

`deploy-history-final.txt` records four deployments on the worker:
`f6638abd-f9f5-4b75-82b6-48cc82ba6754` (11:20:40Z upload),
`9b4183b8-38fa-4b61-bc7b-5fb35a4dca56` (11:34:23Z initial read-only deploy),
`213cfb54-44ee-4c94-9d9f-e08f15df6599` (12:53:24Z write window) and
`ac1e7c9c-a67f-46bc-99b2-b2768a2a197a` (13:11:24Z restored read-only) and the CHG-004
redeploy `ecbc87c3-3346-4c4f-b0d2-44a37d976f10` (2026-12-16T02:25:19.611Z, `0.6`).

Notes that come from real behaviour of this toolchain:

- `scripts/d1-exec.mjs` is **local-only** — it always passes `--local`. Remote seeding
  uses `wrangler d1 execute DB --remote --file=…`.
- `wrangler d1 execute --file` works on Node 22.23.5 (the probe `SELECT 1` exited 0 and
  both remote seeds applied cleanly).
- `wrangler queues create` with Wrangler 4.50.0 fails on this account with
  `The specified queue settings are invalid.` (raw `POST /accounts/…/queues` rejection).
  The retry with `npx -y wrangler@4.173.1` created the queue on the first try; the
  project keeps its pinned 4.50.0 in `package.json`.
- The dashboard onboarding URL printed by the failed deploy returns **404**. The working
  route is plain `npx wrangler deploy` in an interactive terminal: Wrangler asks
  `Would you like to register a workers.dev subdomain now?` and then the subdomain name.
- Vectorize visibility is eventually consistent: `POST /api/dev/reindex` returned
  `{"indexed":6}` at 12:54:26Z, `vectorize info` showed `vectorCount: 0` on
  immediate polling and `vectorCount: 6` once the mutation was processed at
  12:54:30.872Z (observed by 12:56:18Z). That delay is recorded as real behaviour.

## 3. Provisioning state

| Step | Result | Evidence |
|---|---|---|
| `wrangler login` | success, OAuth token for `2024077@miu.edu.mn` | `whoami.txt` |
| Account | `f0811a52fb2cfbf978fedc9527335fd5` | `whoami.txt` |
| `d1 create bookstore-2024077-db` | created, region APAC, id `1039a2d8-bb77-47dc-b5e7-032948ed3511` | `d1-create.txt` |
| `d1 migrations apply DB --remote` | `0001`–`0004` applied on the remote database | `d1-migrations-remote.txt` |
| `d1 execute --remote --file=sql/seed.sql` | 27 changes, 28 rows written | `d1-seed.txt` |
| `d1 execute --remote --file=sql/seed-lab3.sql` | 11 changes, 29 rows written | `d1-seed-lab3.txt` |
| Remote content check (read-only `SELECT`) | 6 books, 3 categories, 4 courses, 7 course links, 6 FTS rows, total stock 27 | `d1 execute --remote` output |
| `queues create` (Wrangler 4.50.0) | **failed** — `The specified queue settings are invalid.` | `queue-create.txt` |
| `queues create` retry (`npx -y wrangler@4.173.1`) | **created** `bookstore-2024077-order-events` | `queue-create-retry.txt` |
| `vectorize create` ×2 | **created** `bookstore-2024077-books-demo` and `bookstore-2024077-books-dev` (384, cosine) | `vectorize-demo.txt`, `vectorize-dev.txt` |
| `deploy` attempt 1 (non-interactive) | script and 4 asset files uploaded (8.97 s), then **failed at publishing**: no `workers.dev` subdomain | `deploy.txt`, `deploy-attempt1-no-subdomain.txt` |
| `deploy` attempt 2 (interactive) | subdomain `2024077-f08` registered, deployed in 5.30 s, version `9b4183b8-38fa-4b61-bc7b-5fb35a4dca56` | terminal output; `deploy-history.txt` |
| write-window `deploy --var …` | version `213cfb54-44ee-4c94-9d9f-e08f15df6599`, triggers + bindings unchanged, `MIN_SEMANTIC_SCORE` 0.5 | `write-window-deploy.txt` |
| restore `deploy` | version `ac1e7c9c-a67f-46bc-99b2-b2768a2a197a`, `WRITES_ENABLED=false`, `AI_INDEXING_ENABLED=false`, `MIN_SEMANTIC_SCORE=0.5` | `restore-read-only-deploy.txt` |

The remote database started from exactly the seeded catalogue (stock `5/3/8/7/4/0`,
sum 27). After the one real write-window order it holds stock `4/3/8/7/4/0` (sum 26)
plus one order, item, event, processed row and sales row (§4).

## 4. Observed results on the deployment

### 4.1 Baseline before the write window

`evidence/deployments/write-window-before.txt` captured at 2026-12-15T12:39:43Z:
demo Vectorize index empty (`No vectors found in this index`), remote D1 had 6 books,
0 orders, 0 events, 0 processed rows, 0 sales rows, stock sum 27.

Earlier read-only deployment checks (version `9b4183b8`): health `200
{"status":"ok","d1":1}`, 6 books stock `5/3/8/7/4/0`, `POST /api/orders` `403
WRITES_DISABLED`, static routes 3 × `200` (`smoke-read-only.txt`, `remote-static.txt`);
semantic `200 {"books":[]}` and recommendation explicit no-match on the empty index
(`remote-semantic.txt`, `remote-recommendation.txt`); rate limiter 12-call burst
11 × `200` then `429` (`remote-rate-limit-clean.txt`, `remote-rate-limit.txt`).

### 4.2 Write window (version `213cfb54`)

| Check | Observed | Evidence |
|---|---|---|
| `POST /api/dev/reindex` | `200 {"indexed":6}` at 12:54:26Z (took 5 s) | `write-window-reindex.txt` |
| Vectorize demo index after reindex | `vectorCount: 6`, IDs `1`–`6`, `processedUpToDatetime: 2026-12-15T12:54:30.872Z`; immediate poll after reindex still showed 0, then 6 | `write-window-index.txt` |
| Real purchase `POST /api/orders` | `201` in 1091 ms; body `{"customerId":1,"bookId":1,"qty":1,"requestKey":"write-window-20261215-order-01"}`; receipt `{"orderId":1,"bookId":1,"qty":1,"unitPriceCents":3900,"totalCents":3900}` | `write-window-order.txt` |
| Real status polling (`X-Request-Key`) | `200 {"status":"pending"}` at 12:57:00.781Z (poll 1), then `200 {"status":"processed"}` at 12:57:06.437Z (poll 17) — about 5.7 s | `write-window-order.txt` |
| Remote D1 after order + Queue | `orders`: 1 row id 1, key `write-window-20261215-order-01`, created 12:57:00; `order_items`: `(1,1,1,3900)`; `order_events` id 1: `published_at 12:57:01`, `processed_at 12:57:07`; `processed_events`: event 1 at 12:57:07; `sales_daily`: `2026-12-15 / book 1 / qty_sold 1`; stock `4/3/8/7/4/0` (sum 26); summary: orders 1, processed_events 1, sales_rows 1, processed_order_qty 1, sales_qty 1 | `write-window-d1.txt` |
| Deployed `*/5` cron drain (controlled setup) | At 12:58:13Z `UPDATE order_events SET published_at = NULL WHERE id = 1 AND processed_at IS NOT NULL` (1 change); confirmed `published_at NULL` at 12:58:15Z, `processed_at 12:57:07`, processed rows 1, sales_qty 1. The next `*/5` tick set `published_at = 2026-12-15 13:00:30` (observed 13:00:32Z), while `processed_at`, processed rows and sales_qty stayed unchanged | `write-window-cron-drain.txt` |

The cron observation is explicitly a **controlled reset**: event 1 had already been
processed by the real Queue round-trip, and resetting `published_at` to `NULL` simulated
a crash between the send and the mark so the deployed `scheduled()` handler had an
unpublished event to drain. It proves the deployed cron trigger drains an unpublished
event and that the resulting duplicate delivery does not double-count
`processed_events` or `sales_daily`; it was not a naturally occurring crash.

### 4.3 Restored read-only deployment (version `ac1e7c9c`)

| Check | Observed | Evidence |
|---|---|---|
| Restore deploy output | `WRITES_ENABLED "false"`, `AI_INDEXING_ENABLED "false"`, `MIN_SEMANTIC_SCORE "0.5"`; current version `ac1e7c9c-a67f-46bc-99b2-b2768a2a197a` | `restore-read-only-deploy.txt`, `deploy-history-final.txt` |
| Read-only smoke | `GET /api/health` `200 {"status":"ok","d1":1}`; `GET /api/books/1` `200` price 3900, stock 4; `POST /api/orders` `403 WRITES_DISABLED`; `POST /api/dev/reindex` `403 WRITES_DISABLED` | `restore-read-only.txt` |
| Index persistence | `bookstore-2024077-books-demo` still `vectorCount: 6`, 384 dimensions, processing timestamp 2026-12-15T12:54:30.872Z | `restore-vectorize-info.txt` |
| Status scoping with the real order | Right key → `200 {"status":"processed"}`; wrong key, no key and unknown id 9999 → identical `404 ORDER_NOT_FOUND` body (`{"error":{"code":"ORDER_NOT_FOUND","message":"Order not found."}}`); `/api/books/1` still price 3900, stock 4 | `restore-status-scoping.txt` |
| Final remote D1 | `order_events.published_at 2026-12-15 13:00:30`, `processed_at 12:57:07`; 1 order, 1 event, 1 processed row, 1 sales row qty 1; stock `4/3/8/7/4/0` sum 26; processed_order_qty = sales_qty = 1 | `final-remote-d1.txt` |
| Real semantic search (populated index) | Q5 `beginner relational database`: `200` in 1060 ms, ids `1,2,6,5,3` with scores `0.8178322, 0.6777489, 0.6250599, 0.5968776, 0.5166597`; Q4 `normalization ERD`: `200` in 537 ms, ids `2,1,6,5,3` with scores `0.72588485, 0.5476629, 0.5392227, 0.53199613, 0.50098324` | `remote-ai-real.txt` |
| Negative-control semantic query | Q6 `zzznomatch`: `200` in 616 ms, still returns five unrelated books with scores `0.54435813, 0.5382374, 0.52886546, 0.5181697, 0.51490587` at the then-default threshold 0.5 - measured basis of approved CHG-004; the deployed Worker was redeployed at 0.6 on 2026-12-16 (§4.4), and Q6 is now empty on 5/5 trials | `remote-ai-real.txt`, `redeploy-06-remote.txt`, `docs/changes.md` |
| D1 hydration check | Every returned book matched `/api/books/:id` on `priceCents` and `stock`: 15 semantic cards + 1 recommendation card = 16 `MATCH` (book 1 stock 4 after the real order) | `remote-ai-real.txt` |
| Real RAG / CHG-003 generation | `POST /api/recommendations` with `{"question":"Which book is best for a beginner in relational databases?"}` → `200` in 2439 ms; non-empty answer `"For a beginner in relational databases, an introductory book is recommended."`; books `[book 1, priceCents 3900, stock 4]`; code path is the CHG-003 replacement model, no `5028`, answer hydrated from D1 | `remote-ai-real.txt` |
| Search evaluation | Full run against our live Worker with `SEARCH_EVAL_REMOTE` set: LIKE median 5.72 ms, FTS5 5.62 ms, real vector 543.64 ms (n=30 each), `failures: 0`, `RESULT: PASS`; vector recall 1.00 on Q1–Q5, Q6 shows the threshold issue | `evidence/search/search-eval.txt`, `.json`, `docs/search-evaluation.md` |
| Rate-limit burst on populated index | At least 125 s after the previous AI call, 12 sequential `GET /api/books/semantic?q=database` calls started 13:25:16.925Z: 11 × `200` (459–854 ms, mean 542 ms), 12th `429 RATE_LIMITED` in 12 ms; first `200` body had five real books with scores and stock 4 from D1; body of 429 was `{"error":{"code":"RATE_LIMITED","message":"Too many AI requests. Please try again later."}}` | `remote-rate-limit-populated.txt` |
| Time Travel bookmark (final state) | Current bookmark `0000000e-00000000-00005142-1e7a670f477d4f03188a28c01bafbc78` after the write window and restore; restore not attempted by design. Earlier bookmark `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978` was captured before the write window | `time-travel-final.txt`, `time-travel.txt` |

### 4.4 CHG-004 redeploy (`0.6`) and post-deploy verification (2026-12-16)

The student pushed the change commit `85506c9` and deployed version
`ecbc87c3-3346-4c4f-b0d2-44a37d976f10` (created 2026-12-16T02:25:19.611Z); the deployment
status and history are in `redeploy-06-status.txt` / `redeploy-06-history.txt`. The Worker
stays read-only (`POST /api/dev/reindex` → `403 WRITES_DISABLED`).

| Check | Observed | Evidence |
|---|---|---|
| Deployed version | `ecbc87c3-3346-4c4f-b0d2-44a37d976f10` at 100%, deployment `2026-12-16T02:25:20.656Z`, author `2024077@miu.edu.mn`; the fifth deployment in the history | `redeploy-06-status.txt`, `redeploy-06-history.txt` |
| Semantic Q1–Q6 at `0.6` | Q1 `database` → `1,2,6` (`0.76602399`, `0.685938`, `0.619659`); Q2 `alex kim` → `6,1` (`0.7220008`, `0.6570241`); Q3 `sql` → `1,6,2` (`0.7446489`, `0.7278756`, `0.6648425`); Q4 `normalization ERD` → `2` (`0.72588485`); Q5 `beginner relational database` → `1,2,6` (`0.8178322`, `0.6777489`, `0.6250599`); Q6 `zzznomatch` → `200 {"books":[]}` (empty) | `redeploy-06-remote.txt` |
| Recommendation, relevant | `POST /api/recommendations` with the beginner-relational-databases question → `200` in 1541 ms, non-empty answer, book 1 `priceCents 3900`, `stock 4` | `redeploy-06-remote.txt` |
| Recommendation, out-of-domain on the populated index | `How do I bake sourdough bread at home?` → `200` in 447 ms, `{"answer":"No relevant verified books found.","books":[]}` — the early no-match path runs without generation | `redeploy-06-remote.txt` |
| D1 hydration | Every returned semantic card matched `/api/books/:id` on `priceCents` and `stock`: ids `1,2,6`, 3/3 `MATCH`, including book 6 stock 0 | `redeploy-06-remote.txt` |
| Search evaluation at `0.6` | Full run with `SEARCH_EVAL_REMOTE` set: LIKE median 8.03 ms, FTS5 7.57 ms, real vector 529.03 ms (n=30 each), `failures: []`, `RESULT: PASS`; vector recall 1.00 on Q1–Q5; Q6 empty on all 5 trials | `evidence/search/search-eval-06.txt`, `search-eval-06.json`, `console-06.txt` |

The earlier `0.5` run remains as history in §4.3 and in `evidence/search/search-eval.txt`
/ `.json` (copied to `search-eval-05.*`).

Observed discrepancy: the configured simple limiter is `limit: 10` per 60 s, but the
deployed binding accepted 11 requests and rejected the 12th, both on the earlier
empty-index burst and on the populated-index burst after 125 s of no AI calls. The
behavior is fail-closed and the rejection is fast (no AI cost), but the exact observed
allowance is 11, not 10 — recorded as observed, not adjusted. An intermediate burst
started 65 s after two earlier AI calls gave 9 × `200` then `429`, consistent with a
sliding window that also counts earlier calls.

## 5. Read-only policy on the deployment

`WRITES_ENABLED=false` and `AI_INDEXING_ENABLED=false` are the deployed state after the
restore. The write window was a deliberate, temporary deploy with `--var` overrides; the
student opened it, the agent ran the planned write checks, and the student restored the
read-only defaults immediately afterwards. Purchases are demonstrated locally (see
`docs/browser-test-report.md`) and one controlled order was created remotely during the
write window for real Queue/cron evidence. On the current deployment `POST /api/orders`
and `POST /api/dev/reindex` both answer `403 WRITES_DISABLED`; the demo index stays
populated with the 6 vectors indexed during that window, and the read-only
semantic/recommendation routes answer from it under `AI_LIMITER`.

## 6. Not run

- **Forced remote queue retry (AC-EVT-03): Not run.** No safe, simple failure-injection
  plan was found for a forced retry on the deployed Worker; the committed-event,
  publish-failure and retry paths are proven with local fakes
  (`tests/integration/events.test.ts`, `tests/unit/consumer.test.ts`,
  `tests/unit/outbox.test.ts`) and remain labelled local. The real Queue round-trip and
  cron drain in §4 are executed, but they did not force a consumer failure.
- **Deployed browser UI checks with real AI cards: Not run.** The deployed AI routes were
  checked at the HTTP level (`remote-ai-real.txt`); the browser journey in
  `docs/browser-test-report.md` is local and the recommendation cards with a real model
  were not rendered in a deployed browser session.
- **Rate limiter exact allowance:** configured `limit: 10`, observed 11 allowed before
  `429`; no code change was made, so the discrepancy stays recorded as observed.
- **`wrangler dev --remote`: Not run.**
- **Time Travel restore: not attempted by design** (irreversible); only the bookmarks
  were read.
- **Concurrent/load tests and mobile, slow-network, screen-reader checks: Not run.**

## 7. Repository, CI and release (latest snapshot 2026-12-16T02:26Z on `85506c9`; earlier 01:47:21Z, 01:39:25Z, 01:23:47Z, 2026-12-15T14:17:01Z and 13:31:31Z)

The student initialised git, committed on `main`, pushed to
`https://github.com/Dalar36/Online-Bookstore`, and tagged `v1.0.0`. The agent verified the
public repository state through git and the public GitHub REST API; the latest committed
snapshot raw captures are `evidence/deployments/github-ci-push-d803bf6.txt`,
`github-ci-runs-d803bf6.json`, `github-ci-run-49694174277.json` and
`github-ci-jobs-49694174277.json`, with the earlier snapshots
`github-ci-push-12fb457.txt`, `github-ci-push-0d5e7f8.txt`, `github-ci-current.txt`,
`github-ci-runs-current.json`, `github-ci-jobs-49538942278.json` and the initial files
`github-ci.txt`, `github-ci-runs.json`, `github-ci-jobs-49534519859.json`,
`github-ci-jobs-49534878053.json` kept as history. The next pushes `2cb8088` and
`85506c9` and their runs `49695764370` / `49701325441` were verified through the public API
in chat on 2026-12-16 and, by the documentation-freeze decision, are not re-recorded as
files.

| Item | Observed | Evidence |
|---|---|---|
| Branch / commits | latest: `main` at `85506c9e2512efde41c4286e040cf8dee7412448`; commits `6047237` (own submission), `87b27f4` (local verification + read-only deployment), `b6a6964` (docs: record green CI and mark T302 complete), `0d5e7f8` (docs: record write-window, restored remote and search-evaluation evidence), `12fb457` (docs: record CI run for write-window evidence push), `d803bf6` (docs: record CI run 49692033962), `2cb8088` (docs: record CI run 49694174277), `85506c9` (CHG-004 threshold 0.6, ratified constitution, T408 closed). Earlier snapshots: 01:47:21Z `main` at `2cb8088`, 01:39:25Z `d803bf6`, 01:23:47Z `12fb457`, 14:17:01Z `0d5e7f8`, 13:31:31Z `b6a6964` with the write-window evidence/docs uncommitted | `git rev-parse HEAD` and the public API at commit time; the seventh and eighth runs verified in chat |
| Working tree | clean at the 2026-12-16T02:26Z capture after the student pushed `85506c9`; 315 tracked files, **0** tracked under `evidence/_inherited/` (earlier: 307 files at `2cb8088`, 303 files at `d803bf6`, 299 files after `12fb457`, 296 files after `0d5e7f8`, 277 files and dirty at 13:31:31Z) | local `git status` + public API; the seventh and eighth runs verified in chat |
| Tag | `v1.0.0` annotated tag object `a448e15607dec552c11b32565d66e5f30df8e2be` peels to `87b27f4b0dafe98cfce0794f6f49a641c4083c13`; present locally and on `origin`; unchanged by the write-window evidence and CI-recording pushes | `github-ci-push-d803bf6.txt`, `github-ci-push-12fb457.txt`, `github-ci-push-0d5e7f8.txt`, `github-ci-current.txt` |
| CI on `main` (`87b27f4`) | run [49534519859](https://github.com/Dalar36/Online-Bookstore/actions/runs/49534519859) — `completed` / `success`; job `verify` steps checkout, setup Node, lockfile check, `npm ci`, `generate-types`, `typecheck`, `build`, `test` all `success` | `github-ci.txt`, `github-ci-runs.json`, `github-ci-jobs-49534519859.json` |
| CI on tag `v1.0.0` | run [49534878053](https://github.com/Dalar36/Online-Bookstore/actions/runs/49534878053) — `completed` / `success`; same successful steps | `github-ci.txt`, `github-ci-jobs-49534878053.json` |
| CI on `main` (`b6a6964`) | run [49538942278](https://github.com/Dalar36/Online-Bookstore/actions/runs/49538942278) — `completed` / `success`; same successful steps | `github-ci-current.txt`, `github-ci-jobs-49538942278.json` |
| CI on `main` (`0d5e7f8`, write-window evidence + docs) | run [49559741648](https://github.com/Dalar36/Online-Bookstore/actions/runs/49559741648) — `completed` / `success` (created 2026-12-15T14:11:37Z, updated 14:13:06Z); job `verify` steps checkout, setup Node, lockfile check, `npm ci`, `generate-types`, `typecheck`, `build`, `test` all `success` | `github-ci-push-0d5e7f8.txt`, `github-ci-runs-after-push.json`, `github-ci-jobs-49559741648.json` |
| CI on `main` (`12fb457`, CI-recording docs) | run [49692033962](https://github.com/Dalar36/Online-Bookstore/actions/runs/49692033962) — `completed` / `success` (created 2026-12-16T01:21:41Z, updated 01:22:54Z); job `verify` steps checkout, setup Node, lockfile check, `npm ci`, `generate-types`, `typecheck`, `build`, `test` all `success` | `github-ci-push-12fb457.txt`, `github-ci-runs-12fb457.json`, `github-ci-run-49692033962.json`, `github-ci-jobs-49692033962.json` |
| CI on `main` (`d803bf6`, CI-run-49692033962 snapshot) | run [49694174277](https://github.com/Dalar36/Online-Bookstore/actions/runs/49694174277) — `completed` / `success` (created 2026-12-16T01:36:09Z, updated 01:37:20Z); job `verify` steps checkout, setup Node, lockfile check, `npm ci`, `generate-types`, `typecheck`, `build`, `test` all `success` | `github-ci-push-d803bf6.txt`, `github-ci-runs-d803bf6.json`, `github-ci-run-49694174277.json`, `github-ci-jobs-49694174277.json` |
| CI on `main` (`2cb8088`, CI-run-49694174277 snapshot) | run [49695764370](https://github.com/Dalar36/Online-Bookstore/actions/runs/49695764370) — `completed` / `success` (created 01:47:04Z, updated 01:48:19Z); job `verify` and all steps `success` | verified in chat; no committed file per the freeze decision |
| CI on `main` (`85506c9`, CHG-004/C-02/T408) | run [49701325441](https://github.com/Dalar36/Online-Bookstore/actions/runs/49701325441) — `completed` / `success` (created 2026-12-16T02:25:05Z, updated 02:26:03Z); job `verify` steps checkout, Node setup, lockfile check, `npm ci`, `generate-types`, `typecheck`, `build`, `test` all `success` | verified in chat; no committed file per the freeze decision |

No pull request was opened; that matches the approved decision ("no PR needed unless the
course asks"). Deviations recorded for honesty: the commits are on `main` rather than a
feature branch; tag `v1.0.0` was cut on `87b27f4` before the write-window checks; T338
remains not fully complete because forced remote retry (AC-EVT-03) is **Not run** and the
limiter allowance is observed 11 vs configured 10; T342 remains partial. Its tag message
scopes `v1.0.0` to "local verification and read-only deployment complete". The final
change commit `85506c9` (CHG-004, C-02, T408) produced run `49701325441`, verified in chat
rather than re-recorded; this report update commit will trigger the ninth identical `verify`
run, also reported in chat.
