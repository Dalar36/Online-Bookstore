# evidence/deployments — filled by the student

This folder is empty on purpose: nothing here may be written by the agent, because every
file is output from **your** Cloudflare account.

Save raw terminal output here, one file per step. On Windows PowerShell:

```powershell
# from the repository root
New-Item -ItemType Directory -Force evidence\deployments | Out-Null

npx wrangler whoami        2>&1 | Tee-Object evidence\deployments\whoami.txt
npx wrangler d1 create bookstore-2024077-db   2>&1 | Tee-Object evidence\deployments\d1-create.txt
npx wrangler d1 migrations apply DB --remote  2>&1 | Tee-Object evidence\deployments\d1-migrations-remote.txt
npx wrangler queues create bookstore-2024077-order-events 2>&1 | Tee-Object evidence\deployments\queue-create.txt
npx wrangler vectorize create bookstore-2024077-books-demo --dimensions=384 --metric=cosine 2>&1 | Tee-Object evidence\deployments\vectorize-demo.txt
npx wrangler vectorize create bookstore-2024077-books-dev  --dimensions=384 --metric=cosine 2>&1 | Tee-Object evidence\deployments\vectorize-dev.txt
npx wrangler deploy        2>&1 | Tee-Object evidence\deployments\deploy.txt
npx wrangler d1 time-travel info DB 2>&1 | Tee-Object evidence\deployments\time-travel.txt
```

Expected files:

| File | Produced by | What it must show |
|---|---|---|
| `whoami.txt` | `wrangler whoami` | your email `2024077@miu.edu.mn`, your account id, your `*.workers.dev` subdomain |
| `d1-create.txt` | `wrangler d1 create` | the real `database_id` (paste it into `wrangler.jsonc`) |
| `d1-migrations-remote.txt` | `wrangler d1 migrations apply DB --remote` | `0001`–`0004` applied |
| `queue-create.txt` | `wrangler queues create` | queue created, or the Free-plan error (then create it in the dashboard and note it) |
| `vectorize-demo.txt`, `vectorize-dev.txt` | `wrangler vectorize create` | both indexes at 384 dimensions, cosine |
| `deploy.txt` | `wrangler deploy` | the deployed URL and bindings |
| `smoke-read-only.txt` | `curl.exe -i …/api/health`, `…/api/books`, `POST /api/orders` | health ok, 6 books, `403 WRITES_DISABLED` |
| `remote-static.txt` | `curl.exe -i …/`, `…/styles.css`, `…/assets/app.js` | three `200` |
| `time-travel.txt` | `wrangler d1 time-travel info DB` | one bookmark string |

Git ignores nothing in this folder, so a committed file is a claim you made. If a step
failed, keep the failure output — a documented failure is worth more than a missing file.
After the files exist, the five "remote" rows in `docs/traceability.md` can be updated
from **Not run** to their measured results.
