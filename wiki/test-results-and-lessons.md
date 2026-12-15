# Test results and lessons

Actual execution record for this working copy. Every row below was executed on
2026-12-15; unexecuted checks are listed as **Not run** with the reason.

Environment: Windows 10.0.19044, Node **v22.23.5**, npm **10.9.9**, Git 2.56.1,
Wrangler **4.50.0**, Vitest **3.2.4**. Repository
`C:\Users\zhams\Ayusha\online-bookstore-STUDENT`, no git history yet (the copy arrived
without `.git`).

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
| Unit tests | `npm run test:unit` | PASS 27/27 across 6 files | `evidence/tests/unit.txt` |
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
| LIKE / FTS5 latency | `npm run eval:search` | LIKE median 9.32 ms (n=30), FTS5 8.88 ms (n=30), `RESULT: PASS` | `evidence/search/search-eval.txt`, `.json` |
| Query plans | same run | LIKE `SCAN books`; FTS5 virtual-table index + PK lookup | same file |
| Vector mode | — | **Not run** — the deployed demo index is empty (read-only policy); `SEARCH_EVAL_REMOTE` unset | `docs/search-evaluation.md` §5 |

## Deployment (2026-12-15, account `f0811a52…`, read-only)

| Verification | Result | Evidence |
|---|---|---|
| Live URL / version | `https://online-bookstore-2024077.2024077-f08.workers.dev`, version `9b4183b8-38fa-4b61-bc7b-5fb35a4dca56` | `evidence/deployments/deploy-history.txt` |
| Remote smoke | health `200 {"status":"ok","d1":1}`; 6 books stock `5/3/8/7/4/0`; `POST /api/orders` `403 WRITES_DISABLED`; `/`, `/styles.css`, `/assets/app.js` `200` | `evidence/deployments/smoke-read-only.txt`, `remote-static.txt` |
| Real AI routes, empty index | semantic `200 {"books":[]}`; recommendation `200 {"answer":"No relevant verified books found.","books":[]}` | `evidence/deployments/remote-semantic.txt`, `remote-recommendation.txt` |
| Real rate limiter | 12-call burst after 125 s idle: 11 × `200`, then `429 RATE_LIMITED` from call 12 (48–66 ms rejection); configured `limit: 10`, observed 11 | `evidence/deployments/remote-rate-limit-clean.txt`, `remote-rate-limit.txt` |
| Time Travel bookmark | `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978` | `evidence/deployments/time-travel.txt` |

## Repository, CI and release (2026-12-15)

| Verification | Result | Evidence |
|---|---|---|
| Repository | `https://github.com/Dalar36/Online-Bookstore`, `main` at `87b27f4`, commits `6047237` + `87b27f4`, 273 tracked files, 0 tracked under `evidence/_inherited/` | `evidence/deployments/github-ci.txt` |
| CI on `main` | run `49534519859`: `completed` / `success`; `verify` job steps checkout, Node setup, lockfile check, `npm ci`, `generate-types`, `typecheck`, `build`, `test` all `success` | `github-ci.txt`, `github-ci-runs.json`, `github-ci-jobs-49534519859.json` |
| CI on tag `v1.0.0` | run `49534878053`: `completed` / `success`; same successful steps | `github-ci.txt`, `github-ci-jobs-49534878053.json` |
| Release tag | `v1.0.0` annotated tag `a448e15` → commit `87b27f4`, present locally and on `origin` | `github-ci.txt` |

## Not run

| Check | Reason |
|---|---|
| Real ranked semantic answers, RAG answer cards, CHG-003 generation check | Deployment is read-only (`AI_INDEXING_ENABLED=false`, `WRITES_ENABLED=false`) and the demo index is empty; needs a deliberate write window |
| Forced remote queue retry; deployed `*/5` cron drain observation | Writes disabled on the deployment; the cron trigger is registered but `scheduled()` returns without draining |
| Search-evaluation vector column | Live index has no vectors; measurable relevance would be fictitious |
| Mobile viewport, throttling, screen-reader output | Not attempted, not claimed |
| `wrangler dev --remote` | Not attempted; the deployment is the real-account target |
| Time Travel restore | Irreversible; only the bookmark was read |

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
    lets the five remote AC caveats stay visible instead of being averaged into a green
    submission.

## Open issues

- Repository `https://github.com/Dalar36/Online-Bookstore` is pushed (`main` at `87b27f4`,
  tag `v1.0.0`); CI runs `49534519859` and `49534878053` are green; no PR was opened per
  the approved decision, and commits are on `main` rather than a feature branch.
- `docs/proposal.md` is approved by the student (2026-12-15).
- The spec task list now shows T302 as **done**, T338 as **partially executed** (ranked
  real AI, CHG-003 generation, real Queue round-trip and deployed cron drain still
  **Not run**) and T342 as **partially done** (tag cut on `main`).
- Remote deployment is live read-only; remote smoke, real 429, empty-index semantic/
  recommendation answers and the Time Travel bookmark are recorded in
  `evidence/deployments/`. Real ranked AI answers, deployed cron drain and forced retry
  are **Not run**.
