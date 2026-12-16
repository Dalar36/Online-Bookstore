# evidence/deployments — real output from the student's Cloudflare account

Every file here is raw terminal, wrangler CLI or HTTP output from account
`f0811a52fb2cfbf978fedc9527335fd5` (`2024077@miu.edu.mn`), produced on 2026-12-15. Nothing
is hand-written or copied from another account. Files with mojibake in the box-drawing
characters are raw `cmd` redirections (UTF-8 console output); the text content is intact.
Student-run operations were `wrangler login`, D1/Queue/Vectorize creation, the three
`wrangler deploy` runs (initial read-only, write window, restore to read-only), git
commit/push/tag. Read-only remote commands and curl/Node HTTP captures were run by the
agent.

## Provisioning and deployment history

| File | Produced by | What it shows |
|---|---|---|
| `whoami.txt` | `npx wrangler whoami` | email `2024077@miu.edu.mn`, account `f0811a52fb2cfbf978fedc9527335fd5`, OAuth token scopes |
| `d1-create.txt` | `npx wrangler d1 create bookstore-2024077-db` | database created in APAC, `database_id 1039a2d8-bb77-47dc-b5e7-032948ed3511` |
| `d1-migrations-remote.txt` | `npx wrangler d1 migrations apply DB --remote` | `0001`–`0004` applied on the remote database |
| `d1-seed.txt` | `npx wrangler d1 execute DB --remote --file=sql/seed.sql` | 27 changes, `success: true` |
| `d1-seed-lab3.txt` | `npx wrangler d1 execute DB --remote --file=sql/seed-lab3.sql` | 11 changes, `success: true` |
| `queue-create.txt` | `npx wrangler queues create …` (Wrangler 4.50.0) | **failure** — `The specified queue settings are invalid.` |
| `queue-create-retry.txt` | `npx -y wrangler@4.173.1 queues create bookstore-2024077-order-events` | queue created |
| `vectorize-demo.txt`, `vectorize-dev.txt` | `npx wrangler vectorize create … --dimensions=384 --metric=cosine` | both indexes created |
| `deploy-attempt1-no-subdomain.txt` | `npx wrangler deploy` via `cmd /c` | script and 4 assets uploaded (8.97 s), then **failed at publishing**: no `workers.dev` subdomain |
| `deploy.txt` | same run as attempt 1 (kept for the original path) | identical to the attempt-1 file |
| `deploy-history.txt` | `npx wrangler deployments list` | initial history: upload 11:20:40Z `f6638abd-…`; initial read-only deploy 11:34:23Z version `9b4183b8-38fa-4b61-bc7b-5fb35a4dca56` |
| `write-window-deploy.txt` | student: `npx wrangler deploy --var WRITES_ENABLED:true --var AI_INDEXING_ENABLED:true` | write-window version `213cfb54-44ee-4c94-9d9f-e08f15df6599`; triggers/bindings unchanged, `MIN_SEMANTIC_SCORE` 0.5 |
| `restore-read-only-deploy.txt` | student: `npx wrangler deploy` | restored read-only version `ac1e7c9c-a67f-46bc-99b2-b2768a2a197a`; `WRITES_ENABLED "false"`, `AI_INDEXING_ENABLED "false"`, `MIN_SEMANTIC_SCORE "0.5"` |
| `deploy-history-final.txt` | `npx wrangler deployments list` after restore | four deployments: `f6638abd…` (11:20:40Z), `9b4183b8…` (11:34:23Z), `213cfb54…` (12:53:24Z), `ac1e7c9c…` (13:11:24Z) |
| `redeploy-06-status.txt` | `npx wrangler deployments status`, captured 2026-12-16 | current deployment created `2026-12-16T02:25:20.656Z`, author `2024077@miu.edu.mn`, version `ecbc87c3-3346-4c4f-b0d2-44a37d976f10` at 100% (the CHG-004 `0.6` deploy) |
| `redeploy-06-history.txt` | `npx wrangler deployments list` | five deployments; the new one is `ecbc87c3-3346-4c4f-b0d2-44a37d976f10` created `2026-12-16T02:25:19.611Z` |

## Initial read-only deployment checks (history)

| File | Produced by | What it shows |
|---|---|---|
| `smoke-read-only.txt` | `curl.exe -s -i` against `https://online-bookstore-2024077.2024077-f08.workers.dev` | `/api/health` `200 {"status":"ok","d1":1}`; `/api/books` `200` six books stock `5/3/8/7/4/0`; `POST /api/orders` `403 WRITES_DISABLED` |
| `remote-static.txt` | `curl.exe -s -i` | `/`, `/styles.css`, `/assets/app.js` all `200` |
| `remote-semantic.txt` | `curl.exe -s -i '/api/books/semantic?q=beginner%20relational%20database'` | `200 {"books":[]}` (real Workers AI + Vectorize, demo index empty then) |
| `remote-recommendation.txt` | `curl.exe -s -i -X POST /api/recommendations` | `200 {"answer":"No relevant verified books found.","books":[]}` |
| `remote-rate-limit.txt` | 12-call burst right after two single AI calls | 11 × `200` then `429` (the first burst, taken with earlier calls inside the window) |
| `remote-rate-limit-clean.txt` | 12-call burst after 125 s of no AI calls | 11 × `200` then `429 RATE_LIMITED` from call 12; rejection 48–66 ms vs ~425–627 ms for allowed calls; configured `limit: 10` allowed 11 |
| `time-travel.txt` | `npx wrangler d1 time-travel info DB` (pre-window) | bookmark `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978` |

## Write window (version `213cfb54…`, 2026-12-15)

| File | Produced by | What it shows |
|---|---|---|
| `write-window-before.txt` | 12:39:43Z read-only HTTP + `wrangler d1 execute --remote` + `vectorize info` | baseline: demo index empty (`No vectors found in this index`), remote D1 6 books, 0 orders/events/processed/sales, stock sum 27 (`5/3/8/7/4/0`) |
| `write-window-reindex.txt` | 12:54:26Z `POST /api/dev/reindex` | `200 {"indexed":6}` in about 5 s |
| `write-window-index.txt` | captured 12:56:30Z: `npx wrangler vectorize info bookstore-2024077-books-demo`, `list-vectors --count 10` | `dimensions 384`, `vectorCount 6`, `processedUpToMutation afc7d54a-3bbd-4317-a8b0-6f549e57d81f`, `processedUpToDatetime 2026-12-15T12:54:30.872Z`; vector IDs `1`–`6`; immediate post-reindex poll had reported 0 vectors before the mutation processed (eventual consistency recorded) |
| `write-window-order.txt` | started 12:56:59.580Z: `POST /api/orders` with `{"customerId":1,"bookId":1,"qty":1,"requestKey":"write-window-20261215-order-01"}` then `GET /api/orders/1/status` with `X-Request-Key` | `201` in 1091 ms, `{"orderId":1,"bookId":1,"qty":1,"unitPriceCents":3900,"totalCents":3900}`; status `200 {"status":"pending"}` at 12:57:00.781Z then `200 {"status":"processed"}` at 12:57:06.437Z (`200:pending -> 200:processed`) |
| `write-window-d1.txt` | captured 12:57:24Z: `npx wrangler d1 execute DB --remote --json` | `orders` 1 row id 1 key `write-window-20261215-order-01` created 12:57:00; `order_items (1,1,1,3900)`; `order_events` id 1 `published_at 2026-12-15 12:57:01`, `processed_at 2026-12-15 12:57:07`; `processed_events` event 1 processed 12:57:07; `sales_daily` `2026-12-15` book 1 `qty_sold 1`; book 1 stock 4, all stock `4/3/8/7/4/0`, sum 26; summary equality orders 1, processed_events 1, sales_rows 1, processed_order_qty 1, sales_qty 1, book1_stock 4, stock_sum 26 |
| `write-window-cron-drain.txt` | controlled reset: `npx wrangler d1 execute DB --remote --command="UPDATE order_events SET published_at = NULL WHERE id = 1 AND processed_at IS NOT NULL"` at 12:58:13Z (changes 1), then polling the deployed `*/5` tick | deliberately resets `published_at` on already-processed event 1 to simulate a crash between send and mark; before tick: `published_at null`, `processed_at 2026-12-15 12:57:07`, `processed_rows 1`, `sales_qty 1`; after tick observed 13:00:32Z: `published_at=2026-12-15 13:00:30`, `processed_at=2026-12-15 12:57:07`, `processed_rows=1`, `sales_qty=1`; `RESULT: DRAINED - published_at set after tick`; duplicate delivery did not double-count |

The cron observation is a **controlled simulation**, not a naturally occurring crash and
not a forced consumer failure. It proves the deployed `scheduled()` handler drains an
unpublished event and that duplicate delivery stays idempotent.

## Restored read-only deployment (version `ac1e7c9c…`) and CHG-004 redeploy (version `ecbc87c3…`)

| File | Produced by | What it shows |
|---|---|---|
| `restore-read-only.txt` | `curl.exe -s -i` after the restore | health `200 {"status":"ok","d1":1}`; `GET /api/books/1` `200` book 1 `priceCents 3900`, `stock 4`; `POST /api/orders` valid body `403 WRITES_DISABLED`; `POST /api/dev/reindex` `403 WRITES_DISABLED`; Vectorize index still 6 vectors |
| `restore-vectorize-info.txt` | `npx wrangler vectorize info bookstore-2024077-books-demo` after restore | still `dimensions 384`, `vectorCount 6`, mutation processed `2026-12-15T12:54:30.872Z` |
| `restore-status-scoping.txt` | `curl.exe -s -i` (13:31:04Z): `GET /api/orders/1/status` with right/wrong/no key, `GET /api/orders/9999/status` with right key, `GET /api/books/1` | right key `200 {"status":"processed"}`; wrong key, no key, unknown id 9999 → identical `404 ORDER_NOT_FOUND` body `{"error":{"code":"ORDER_NOT_FOUND","message":"Order not found."}}`; book 1 `priceCents 3900`, `stock 4` |
| `final-remote-d1.txt` | `npx wrangler d1 execute DB --remote --json` after restore | orders 1 key `write-window-20261215-order-01`; `order_events` id 1 `published_at 2026-12-15 13:00:30`, `processed_at 2026-12-15 12:57:07`; processed event 1; `sales_daily 2026-12-15 / book 1 / qty_sold 1`; stock `4/3/8/7/4/0`; summary orders 1, processed_events 1, sales_rows 1, processed_order_qty 1, sales_qty 1, book1_stock 4, stock_sum 26 |
| `remote-ai-real.txt` | started 13:18:27.995Z: real HTTP calls to the restored Worker | semantic Q5 `200` in 1060 ms scores `1:0.8178322, 2:0.6777489, 6:0.6250599, 5:0.5968776, 3:0.5166597`; Q4 `normalization ERD` `200` scores `2:0.72588485, 1:0.5476629, 6:0.5392227, 5:0.53199613, 3:0.50098324`; Q6 `zzznomatch` `200` five books scores `5:0.54435813, 1:0.5382374, 6:0.52886546, 2:0.5181697, 4:0.51490587`; every returned book's `priceCents`/`stock` matched `/api/books/:id` (`MATCH`, 15 semantic + 1 recommendation cards); `POST /api/recommendations` `{"question":"Which book is best for a beginner in relational databases?"}` → `HTTP 200 in 2439 ms`, `{"answer":"For a beginner in relational databases, an introductory book is recommended.","books":[{"id":1,…,"priceCents":3900,"stock":4}]}` (real CHG-003 replacement-model check) |
| `redeploy-06-remote.txt` | captured 2026-12-16T02:33Z after the `0.6` redeploy: real HTTP calls to `https://online-bookstore-2024077.2024077-f08.workers.dev` | Q1 `database` → `1,2,6`; Q2 `alex kim` → `6,1`; Q3 `sql` → `1,6,2`; Q4 `normalization ERD` → `2`; Q5 `beginner relational database` → `1,2,6`; Q6 `zzznomatch` → `200 {"books":[]}` (empty). Relevant recommendation `200` in 1541 ms with book 1 `priceCents 3900`, `stock 4`; out-of-domain `How do I bake sourdough bread at home?` → `200 {"answer":"No relevant verified books found.","books":[]}`; 3/3 hydrated ids `1,2,6` `MATCH` `/api/books/:id` |
| `remote-rate-limit-populated.txt` | sequential burst started 13:25:16.925Z after ≥125 s idle: 12 × `GET /api/books/semantic?q=database` | requests 1–11 `200` (854 ms first, then ~459–594 ms; mean 542 ms), request 12 `429` in 12 ms; summary allowed 11, rejected 1; first `200` body had 5 hydrated books scores starting `1:0.76602435`; first 429 body `{"error":{"code":"RATE_LIMITED","message":"Too many AI requests. Please try again later."}}`; configured `limit: 10`, observed 11 |
| `time-travel-final.txt` | `npx wrangler d1 time-travel info DB` after restore | final bookmark `0000000e-00000000-00005142-1e7a670f477d4f03188a28c01bafbc78` |

Smoke, semantic, recommendation, rate-limit and Time Travel outputs are raw responses from
the live Worker `https://online-bookstore-2024077.2024077-f08.workers.dev` (results table
in `docs/deployment-report.md` §4); the `whoami`, D1, queue, Vectorize, deploy, restore and
redeploy outputs were produced through the student's Wrangler authentication. The remote D1
reads and HTTP captures during/after the write window were run by the agent while the
student's write-window deploy was active and after the student's restore deploy; the
`redeploy-06-*` and `evidence/search/search-eval-06.*` captures were run by the agent after
the student deployed the approved `0.6` default on 2026-12-16.

## GitHub, CI and tag

| File | Produced by | What it shows |
|---|---|---|
| `github-ci.txt` | local git (`status`, `log`, `ls-files`, `ls-remote origin`) + public GitHub REST API (unauthenticated), captured 2026-12-15T12:14:13Z | repository `https://github.com/Dalar36/Online-Bookstore`, `main` at `87b27f4`, commits `6047237` + `87b27f4`, 273 tracked files / 0 under `evidence/_inherited/`, tag `v1.0.0` local + remote, CI runs `49534519859` (`main`) and `49534878053` (tag) both `success` |
| `github-ci-runs.json` | GET `https://api.github.com/repos/Dalar36/Online-Bookstore/actions/runs?per_page=10` | raw API response for the two runs at that capture |
| `github-ci-jobs-49534519859.json`, `github-ci-jobs-49534878053.json` | GET `.../actions/runs/<id>/jobs` | raw API responses with per-step conclusions for job `verify` |
| `github-ci-current.txt` | local git + public GitHub REST API, captured 2026-12-15T13:31:31Z | `main` at `b6a696440f09ee44331247c70c276d61c3665c7c` (commits `6047237`, `87b27f4`, `b6a6964`), 277 tracked files / 0 under `evidence/_inherited/`, CI runs `49534519859`, `49534878053` and `49538942278` (`main` @ `b6a6964`) all `completed`/`success` with every `verify` step success, tag `v1.0.0` object `a448e15607dec552c11b32565d66e5f30df8e2be` peels to `87b27f4`; working tree carried the uncommitted write-window evidence/docs at capture |
| `github-ci-runs-current.json` | GET `.../actions/runs?per_page=10` at 13:31:31Z | raw API response including run `49538942278` |
| `github-ci-jobs-49538942278.json` | GET `.../actions/runs/49538942278/jobs` | raw API response with per-step conclusions for that run's `verify` job |
| `github-ci-push-0d5e7f8.txt` | local git + public GitHub REST API, captured 2026-12-15T14:17:01Z | `main` at `0d5e7f8` (commits `6047237`, `87b27f4`, `b6a6964`, `0d5e7f8` = write-window evidence + docs), clean working tree at capture, 296 tracked files / 0 under `evidence/_inherited/`, CI run `49559741648` (`main` @ `0d5e7f8`) `completed`/`success`, tag `v1.0.0` still at `87b27f4` |
| `github-ci-runs-after-push.json` | GET `.../actions/runs?per_page=10` at 14:17:01Z | raw API response including run `49559741648` |
| `github-ci-jobs-49559741648.json` | GET `.../actions/runs/49559741648/jobs` | raw API response with per-step conclusions for that run's `verify` job |
| `github-ci-push-12fb457.txt` | local git + public GitHub REST API, captured 2026-12-16T01:23:47Z | `main` at `12fb4575b22ac024b7bf05d5a25f54634ad3165c` (commits `6047237`, `87b27f4`, `b6a6964`, `0d5e7f8`, `12fb457` = CI-recording docs), clean working tree at capture, 299 tracked files / 0 under `evidence/_inherited/`, CI run `49692033962` (`main` @ `12fb457`) `completed`/`success`, tag `v1.0.0` still at `87b27f4`; snapshot files written after capture are uncommitted |
| `github-ci-runs-12fb457.json` | GET `.../actions/runs?per_page=10` at 01:23:47Z | raw API response including runs `49692033962`, `49559741648`, `49538942278`, `49534878053`, `49534519859` |
| `github-ci-run-49692033962.json` | GET `.../actions/runs/49692033962` at 01:23:47Z | raw API response for the CI-recording docs push run (`completed`/`success`) |
| `github-ci-jobs-49692033962.json` | GET `.../actions/runs/49692033962/jobs` | raw API response with per-step conclusions for that run's `verify` job |
| `github-ci-push-d803bf6.txt` | local git + public GitHub REST API, captured 2026-12-16T01:39:25Z | `main` at `d803bf6c802d8a822ef0016a9421f6c47975c8d2` (commits `6047237`, `87b27f4`, `b6a6964`, `0d5e7f8`, `12fb457`, `d803bf6` = CI-run-49692033962 snapshot), clean working tree at capture, 303 tracked files / 0 under `evidence/_inherited/`, CI run `49694174277` (`main` @ `d803bf6`) `completed`/`success`, tag `v1.0.0` still at `87b27f4`; the snapshot files are added by the final documentation commit, which triggers one more identical `verify` run reported in chat |
| `github-ci-runs-d803bf6.json` | GET `.../actions/runs?per_page=10` at 01:39:25Z | raw API response including all six runs `49694174277`, `49692033962`, `49559741648`, `49538942278`, `49534878053`, `49534519859` |
| `github-ci-run-49694174277.json` | GET `.../actions/runs/49694174277` at 01:39:25Z | raw API response for the CI-run-snapshot commit (`completed`/`success`) |
| `github-ci-jobs-49694174277.json` | GET `.../actions/runs/49694174277/jobs` | raw API response with per-step conclusions for that run's `verify` job |
| (no file — verified in chat) | local git + public GitHub REST API, checked 2026-12-16T01:47:21Z | `main` at `2cb8088f6a3206549900b32a8bc653bb9f9d28b8` (CI-run-49694174277 snapshot docs), clean working tree, 307 tracked files / 0 under `evidence/_inherited/`, CI run `49695764370` `completed`/`success` with every `verify` step success, tag `v1.0.0` still at `87b27f4` |
| (no file - verified in chat) | local git + public GitHub REST API, checked 2026-12-16T02:26Z | `main` at `85506c9e2512efde41c4286e040cf8dee7412448` (CHG-004/C-02/T408), 315 tracked files / 0 under `evidence/_inherited/`, CI run `49701325441` `completed`/`success` with every `verify` step success, tag `v1.0.0` still at `87b27f4` |

The GitHub/CI files were captured by the agent from local git and the public,
unauthenticated GitHub REST API; the student performed the init/commit/push/tag commands.
No PR was opened. The `2cb8088` snapshot and run `49695764370` were verified in chat at
the 2026-12-16T01:47:21Z capture and are not stored as files; the change commit
`85506c9` and its run `49701325441` were verified in chat on 2026-12-16T02:26Z.

Not in this folder because they were **Not run**: forced remote queue retry (AC-EVT-03),
deployed browser rendering of real AI cards (HTTP/API checks ran), `wrangler dev --remote`,
Time Travel restore, mobile/slow-network/screen-reader checks, and concurrent/load tests.
The out-of-domain recommendation on the populated index now has a real result in
`redeploy-06-remote.txt` (`{"answer":"No relevant verified books found.","books":[]}`). The
search evaluation outputs live in `evidence/search/` (current `0.6` run in
`search-eval-06.txt`/`.json`; the historical `0.5` run in `search-eval.txt`/`.json`).
