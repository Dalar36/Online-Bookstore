# Deployment Report

Status on 2026-12-15: **deployed read-only.** The Worker answers at
`https://online-bookstore-2024077.2024077-f08.workers.dev` (version
`9b4183b8-38fa-4b61-bc7b-5fb35a4dca56`), on the student's own account
`f0811a52fb2cfbf978fedc9527335fd5` (`2024077@miu.edu.mn`, Free plan). All resources and
outputs below are ours; nothing is copied from another account. The repository is pushed
to `https://github.com/Dalar36/Online-Bookstore` and CI is green on `main` and on tag
`v1.0.0` (see §7).

## 1. Resources

| Item | Value | Evidence |
|---|---|---|
| Worker | `online-bookstore-2024077` → `https://online-bookstore-2024077.2024077-f08.workers.dev` | `evidence/deployments/deploy-history.txt`, `deploy.txt` (attempt 1) |
| `workers.dev` subdomain | `2024077-f08`, registered through the interactive `wrangler deploy` prompt | `deploy-history.txt`; the first attempt failed before registration |
| D1 binding / name | `DB` / `bookstore-2024077-db` | `wrangler.jsonc` |
| D1 `database_id` | `1039a2d8-bb77-47dc-b5e7-032948ed3511` (created 2026-12-15, region APAC, colo HKG) | `wrangler.jsonc`, `evidence/deployments/d1-create.txt` |
| Queue | `bookstore-2024077-order-events` (producer + consumer, batch 10, 3 retries) — deployed trigger list shows both | `queue-create-retry.txt`, `deploy-history.txt` |
| Vectorize (demo) | `bookstore-2024077-books-demo`, 384, cosine — bound to the Worker, **empty** | `vectorize-demo.txt` |
| Vectorize (dev) | `bookstore-2024077-books-dev`, 384, cosine — created, not bound | `vectorize-dev.txt` |
| Rate limiter | `AI_LIMITER`, namespace `2024077`, `simple {limit: 10, period: 60}` | `wrangler.jsonc`, `remote-rate-limit-clean.txt` |
| Cron | `*/5 * * * *` registered as a trigger | `deploy-history.txt` |
| Deployed vars | `WRITES_ENABLED=false`, `AI_INDEXING_ENABLED=false`, `MIN_SEMANTIC_SCORE=0.5` | `wrangler.jsonc` |
| CI | Node 22, `npm ci` → `generate-types` → `typecheck` → `build` → `test` — green on `main` (`49534519859`) and tag `v1.0.0` (`49534878053`) | `.github/workflows/ci.yml`, `evidence/deployments/github-ci.txt` |

## 2. Executed provisioning sequence (2026-12-15, student terminal)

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

`wrangler deployments list` confirms the same version (`9b4183b8-…`) as the live
deployment (`deploy-history.txt`).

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

The remote database holds exactly the seeded catalogue (stock `5/3/8/7/4/0`, sum 27),
not the locally modified copy where a demo purchase left stock at 4.

## 4. Observed results on the deployment

| Check | Observed | Evidence |
|---|---|---|
| `GET /api/health` | `200 {"status":"ok","d1":1}` | `smoke-read-only.txt` |
| `GET /api/books` | `200`, six books, stock `5/3/8/7/4/0`, prices unchanged | `smoke-read-only.txt` |
| `POST /api/orders` | `403 WRITES_DISABLED`, no write | `smoke-read-only.txt` |
| `/`, `/styles.css`, `/assets/app.js` | `200`, `200`, `200` | `remote-static.txt` |
| `GET /api/books/semantic?q=…` | `200 {"books":[]}` — real Workers AI embedding + Vectorize query answered; demo index empty | `remote-semantic.txt`, `remote-rate-limit-clean.txt` |
| `POST /api/recommendations` | `200 {"answer":"No relevant verified books found.","books":[]}` — real bindings, explicit no-match, generation not reached | `remote-recommendation.txt` |
| Rate limit burst (12 calls after 125 s idle) | 11 × `200`, then `429 RATE_LIMITED` from call 12; rejection 48–66 ms vs ~425–627 ms for allowed calls | `remote-rate-limit-clean.txt`, `remote-rate-limit.txt` |
| Time Travel | bookmark `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978` | `time-travel.txt` |

Observed discrepancy: the configured simple limiter is `limit: 10` per 60 s, but the
deployed binding accepted 11 requests and rejected the 12th. The first burst (taken right
after two earlier AI calls) gave 11 × `200` then `429` as well; a later burst started 65 s
after two single AI calls gave 9 × `200` then `429`, consistent with a sliding window that
also counts the earlier calls. The behaviour is fail-closed and the rejection is fast
(no AI cost), but the exact allowance is 11, not 10 — recorded as observed, not adjusted.

## 5. Read-only policy on the deployment

`WRITES_ENABLED=false` is the deployed state. Purchases are demonstrated locally (see
`docs/browser-test-report.md`), never on the public URL. `POST /api/dev/reindex` stays in
the code and is refused by the write guard while writes are disabled, so the demo index
remains empty and the semantic/RAG routes answer with an empty list / explicit no-match.

## 6. Not run

- Demo-index population and real ranked semantic answers or RAG answer cards: **Not run** —
  need a deliberate write window on the deployment, which has not been opened. With the
  index empty, no real score, ranking or generation output exists to measure.
- Forced remote queue retry and a deployed cron drain observation: **Not run** — both need
  a write on the deployed Worker; writes are disabled, so the `*/5` trigger is registered
  but `scheduled()` returns without draining.
- CHG-003 real generation-model check (replacement model + multi-envelope parser): **Not
  run** — not reached while the index is empty.
- Search-evaluation vector column (`SEARCH_EVAL_REMOTE`): **Not run** — the live index has
  no vectors, so measurable relevance would be fictitious.
- `wrangler dev --remote`: **Not run**.
- Time Travel restore: not attempted by design (irreversible); only the bookmark was read.

## 7. Repository, CI and release (2026-12-15, student terminal)

The student initialised git, committed on `main`, pushed to
`https://github.com/Dalar36/Online-Bookstore`, and tagged `v1.0.0`. The agent verified the
public repository state through git and the GitHub REST API; raw captures are
`evidence/deployments/github-ci.txt`, `github-ci-runs.json`,
`github-ci-jobs-49534519859.json` and `github-ci-jobs-49534878053.json`.

| Item | Observed | Evidence |
|---|---|---|
| Branch / commits | `main` at `87b27f4b0dafe98cfce0794f6f49a641c4083c13`; two commits: `6047237` (own submission) and `87b27f4` (local verification + read-only deployment) | `github-ci.txt` (`git log`, `git ls-remote origin`) |
| Working tree | clean at capture (`git status --short` empty) | `github-ci.txt` |
| Tracked files | 273 files; **0** tracked under `evidence/_inherited/` | `github-ci.txt` |
| Tag | `v1.0.0` annotated tag object `a448e15607dec552c11b32565d66e5f30df8e2be` peels to `87b27f4b0dafe98cfce0794f6f49a641c4083c13`; present locally and on `origin` | `github-ci.txt` |
| CI on `main` | run [49534519859](https://github.com/Dalar36/Online-Bookstore/actions/runs/49534519859) — `completed` / `success`; job `verify` steps: checkout, setup Node, lockfile check, `npm ci`, `generate-types`, `typecheck`, `build`, `test` all `success` | `github-ci.txt`, `github-ci-runs.json`, `github-ci-jobs-49534519859.json` |
| CI on tag `v1.0.0` | run [49534878053](https://github.com/Dalar36/Online-Bookstore/actions/runs/49534878053) — `completed` / `success`; same successful steps | `github-ci.txt`, `github-ci-jobs-49534878053.json` |

No pull request was opened; that matches the approved decision ("no PR needed unless the
course asks"). Deviations recorded for honesty: the commits are on `main` rather than a
feature branch, and tag `v1.0.0` was cut on `87b27f4` while the full T338 remote set
(ranked real AI answers, generation check, forced retry, deployed cron drain) remains
**Not run**; its message scopes the tag to "local verification and read-only deployment
complete".
