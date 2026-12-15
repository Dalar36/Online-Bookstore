# evidence/deployments — real output from the student's Cloudflare account

Every file here is raw terminal or HTTP output from account
`f0811a52fb2cfbf978fedc9527335fd5` (`2024077@miu.edu.mn`), produced on 2026-12-15. Nothing
is hand-written or copied from another account. Files with mojibake in the box-drawing
characters are raw `cmd` redirections (UTF-8 console output); the text content is intact.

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
| `deploy-history.txt` | `npx wrangler deployments list` | live deployment at 11:34:23Z, version `9b4183b8-38fa-4b61-bc7b-5fb35a4dca56`; earlier upload 11:20:40Z version `f6638abd-…` |
| `smoke-read-only.txt` | `curl.exe -s -i` against `https://online-bookstore-2024077.2024077-f08.workers.dev` | `/api/health` `200 {"status":"ok","d1":1}`; `/api/books` `200` six books stock `5/3/8/7/4/0`; `POST /api/orders` `403 WRITES_DISABLED` |
| `remote-static.txt` | `curl.exe -s -i` | `/`, `/styles.css`, `/assets/app.js` all `200` |
| `remote-semantic.txt` | `curl.exe -s -i '/api/books/semantic?q=beginner%20relational%20database'` | `200 {"books":[]}` (real Workers AI + Vectorize, demo index empty) |
| `remote-recommendation.txt` | `curl.exe -s -i -X POST /api/recommendations` | `200 {"answer":"No relevant verified books found.","books":[]}` |
| `remote-rate-limit.txt` | 12-call burst right after two single AI calls | 11 × `200` then `429` (the first burst, taken with earlier calls inside the window) |
| `remote-rate-limit-clean.txt` | 12-call burst after 125 s of no AI calls | 11 × `200` then `429 RATE_LIMITED` from call 12; rejection 48–66 ms vs ~425–627 ms for allowed calls; configured `limit: 10` allowed 11 |
| `time-travel.txt` | `npx wrangler d1 time-travel info DB` | bookmark `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978` |
| `github-ci.txt` | local git (`status`, `log`, `ls-files`, `ls-remote origin`) + public GitHub REST API (unauthenticated) | repo `https://github.com/Dalar36/Online-Bookstore`, `main` at `87b27f4`, commits `6047237` + `87b27f4`, 273 tracked files / 0 under `evidence/_inherited/`, tag `v1.0.0` local + remote, CI runs `49534519859` (`main`) and `49534878053` (tag) both `success` with every step `success` |
| `github-ci-runs.json` | GET `https://api.github.com/repos/Dalar36/Online-Bookstore/actions/runs?per_page=10` | raw API response for the two CI runs |
| `github-ci-jobs-49534519859.json`, `github-ci-jobs-49534878053.json` | GET `.../actions/runs/<id>/jobs` | raw API responses with per-step conclusions for job `verify` |

Attempt 1 → attempt 2: the first `deploy` could not publish because the account had no
`workers.dev` subdomain (the dashboard onboarding URL returned 404). Plain interactive
`npx wrangler deploy` offered to register one; the student answered `y` and entered
`2024077-f08`, and the deployment went live in 5.30 s.

Smoke, semantic, recommendation, rate-limit and Time Travel outputs are raw responses from
the live Worker `https://online-bookstore-2024077.2024077-f08.workers.dev` (results table
in `docs/deployment-report.md` §4); the `whoami`, D1, queue, Vectorize and deploy outputs
were produced in the student's terminal.

The GitHub/CI files were captured by the agent from local git and the public,
unauthenticated GitHub REST API on 2026-12-15T12:14:13Z; the student performed the
init/commit/push/tag commands. Repository state at that capture: 273 tracked files, zero
under `evidence/_inherited/`, working tree clean.

Not in this folder because they were **Not run**: demo-index population, real ranked
semantic/RAG answers, CHG-003 generation check, forced remote retry, deployed cron drain
observation, search-evaluation vector column.
