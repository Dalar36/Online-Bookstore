# Deployment Report

Status on 2026-12-15: **not deployed yet.** Nothing in this file describes a remote
resource we do not own, and every remote step below is the student's action.

## 1. What is already prepared in the repository

| Item | Value | File |
|---|---|---|
| Worker name | `online-bookstore-2024077` | `wrangler.jsonc` |
| D1 binding / name | `DB` / `bookstore-2024077-db` | `wrangler.jsonc` |
| D1 `database_id` | `00000000-0000-0000-0000-000000000000` — **placeholder** until `wrangler d1 create` prints the real one | `wrangler.jsonc` |
| Queue | `bookstore-2024077-order-events` (producer + consumer, batch 10, 3 retries) | `wrangler.jsonc` |
| Vectorize (demo) | `bookstore-2024077-books-demo`, 384 dimensions, cosine | `wrangler.jsonc` |
| Vectorize (dev) | `bookstore-2024077-books-dev`, 384 dimensions, cosine | create it remotely, then add a second binding if a dev index is required |
| Rate limiter | `AI_LIMITER`, namespace `2024077`, 10 requests / 60 s | `wrangler.jsonc` |
| Cron | `*/5 * * * *` (outbox drain) | `wrangler.jsonc` |
| Deployed vars | `WRITES_ENABLED=false`, `AI_INDEXING_ENABLED=false`, `MIN_SEMANTIC_SCORE=0.5` | `wrangler.jsonc` |
| CI | Node 22, `npm ci` → `generate-types` → `typecheck` → `build` → `test` | `.github/workflows/ci.yml` |

The all-zero `database_id` is a deliberate placeholder from the starter: local
`wrangler dev` and `d1 migrations apply --local` work with it, and deploying with it
is refused. Replace it with the ID from `wrangler d1 create` before the first deploy.

## 2. Student commands (in this order)

Run these from `C:\Users\zhams\Ayusha\online-bookstore-STUDENT`. Save the real
output into `evidence/deployments/` — an empty file is worse than a missing one.

```powershell
# 1. Identity — writes your account and subdomain
npx wrangler login
npx wrangler whoami | Tee-Object evidence\deployments\whoami.txt

# 2. D1 — copy database_id into wrangler.jsonc, then re-run generate-types
npx wrangler d1 create bookstore-2024077-db

# 3. Schema and seed on the remote database
npx wrangler d1 migrations apply DB --remote
node scripts/d1-exec.mjs sql/seed.sql --remote
node scripts/d1-exec.mjs sql/seed-lab3.sql --remote

# 4. Queue (if this fails on Free with the Wrangler 4.50 defect, create it in the dashboard)
npx wrangler queues create bookstore-2024077-order-events

# 5. Vectorize indexes
npx wrangler vectorize create bookstore-2024077-books-demo --dimensions=384 --metric=cosine
npx wrangler vectorize create bookstore-2024077-books-dev  --dimensions=384 --metric=cosine

# 6. Deploy read-only
npx wrangler deploy | Tee-Object evidence\deployments\deploy.txt

# 7. Smoke — health, catalog, static assets, write guard
curl.exe -i https://online-bookstore-2024077.<your-subdomain>.workers.dev/api/health
curl.exe -i https://online-bookstore-2024077.<your-subdomain>.workers.dev/api/books
curl.exe -i -X POST https://online-bookstore-2024077.<your-subdomain>.workers.dev/api/orders

# 8. Time Travel bookmark AFTER the seed and the smoke
npx wrangler d1 time-travel info DB | Tee-Object evidence\deployments\time-travel.txt
```

Notes that come from real behaviour of this toolchain:

- `wrangler d1 execute --file` is unreliable here; `scripts/d1-exec.mjs` passes the SQL
  through `--command` instead and accepts extra wrangler arguments such as `--remote`.
- `wrangler dev --remote` could not create a preview session on the sample account.
  If that happens to you, do the real-account checks against the deployment, not
  against remote dev.
- On the Free plan, `wrangler queues create` failed for the sample project with a
  Wrangler 4.50 defect. If it fails for us, create the queue in the dashboard and
  write that fact into this report instead of hiding it.

## 3. Expected results after the student runs the commands

| Check | Expected | Where to record it |
|---|---|---|
| `whoami` | your email `2024077@miu.edu.mn`, your account ID, your `*.workers.dev` subdomain | `evidence/deployments/whoami.txt` |
| Health | `{"status":"ok","d1":1}` | `evidence/deployments/smoke-read-only.txt` |
| Catalog | 6 books, stock `5/3/8/7/4/0` from the remote seed (the local demo purchase is not part of it) | `evidence/deployments/remote-books.txt` |
| `POST /api/orders` | `403 WRITES_DISABLED` and stock unchanged | `evidence/deployments/smoke-read-only.txt` |
| Static assets | `/`, `/styles.css`, `/assets/app.js` all 200 | `evidence/deployments/remote-static.txt` |
| Time Travel | one bookmark string captured after the seed | `evidence/deployments/time-travel.txt` |

## 4. Read-only policy on the deployment

`WRITES_ENABLED=false` in `wrangler.jsonc` is the deployed state. Purchases are
demonstrated locally (see `docs/browser-test-report.md`), never on the public URL.
`POST /api/dev/reindex` stays in the code but returns 403 while writes are disabled
and 404 while `AI_INDEXING_ENABLED=false`.

## 5. Not run

- `wrangler login`, `whoami`, `d1 create`, remote migrations, `queues create`,
  `vectorize create`, `deploy`, remote smoke, Time Travel bookmark: **Not run**.
  Reason: these are irreversible or account-level operations and belong to the student.
- Real Workers AI / Vectorize / 429 measurements: **Not run**, they need the deployment.
- `wrangler dev --remote`: **Not run**.
