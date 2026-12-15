# AI and tooling error analysis

Only errors that actually happened in this copy during our own work on 2026-12-15.
Each entry says what we saw, why it happened, and what we changed. Nothing here is
copied from another author's report.

## 1. The search evaluation silently measured a foreign deployment

**Symptom.** After `npm run eval:search` the log began with

```
Local Worker for LIKE/FTS5, deployed Worker for vector: https://<sample-worker>.<sample-subdomain>.workers.dev
remote health: HTTP 200 {"status":"ok","d1":1}
```

and produced 30 vector measurements with real scores — although this copy has never
been deployed.

**Cause.** `scripts/search-eval.mjs` had

```js
const remoteBase = process.env.SEARCH_EVAL_REMOTE ?? 'https://<sample-worker>.<sample-subdomain>.workers.dev';
```

so with no environment variable it fell back to the sample project's live Worker.

**Impact.** The first evaluation run was contaminated: the vector rows and the
latency numbers came from someone else's account. The whole `evidence/search/`
directory was deleted and re-measured.

**Fix.** The default is gone. The script now reads

```js
const remoteBase = (process.env.SEARCH_EVAL_REMOTE ?? '').trim() || null;
```

and, when it is `null`, prints

```
== vector path: Not run - no deployment of our own (SEARCH_EVAL_REMOTE unset) ==
```

and marks every vector row `Not run` instead of failing the run.

**Lesson for the defense.** A default value that points at someone else's resource is
worse than a missing feature: it produces plausible evidence that belongs to a
different account.

## 2. `Failed to parse URL from /api/health`

**Symptom.** After the fix, the first re-run failed with
`TypeError: Failed to parse URL from  /api/health`.

**Cause.** I disabled the target with `set SEARCH_EVAL_REMOTE=` in `cmd`. An empty
variable is an empty string, not `undefined`, and `??` only replaces `null`/`undefined`.

**Fix.** `(process.env.SEARCH_EVAL_REMOTE ?? '').trim() || null` treats empty and
whitespace-only values as "no target". Re-run: exit 0, vector rows `Not run`.

## 3. `EBUSY` when capturing the FTS test output

**Symptom.**

```
Error: EBUSY: resource busy or locked, open '…\evidence\tests\lab2-fts.txt'
```

**Cause.** `scripts/test-fts.mjs` writes its own evidence file
`evidence/tests/lab2-fts.txt`, and I redirected the same command's stdout to that
same path, so the file was open for the redirect when the script tried to write it.

**Fix.** The console transcript goes to `evidence/tests/fts-console.txt`; the
script's own file stays `evidence/tests/lab2-fts.txt`. Same for the other scripts
that write evidence (`lab2-api-check`, `lab3-api-check`, `negative-control`,
`search-eval`).

## 4. `400 INVALID_INPUT` from a JSON body built in PowerShell

**Symptom.** The replay and sold-out checks initially returned
`{"error":{"code":"INVALID_INPUT","message":"Invalid JSON body."}}` for bodies that
were valid JSON.

**Cause.** Windows PowerShell 5.1 does not reliably preserve embedded double quotes
when it passes an argument to a native program, so `curl.exe` received
`{customerId:1,...}` without quotes.

**Fix.** The JSON is written to a temp file first and sent with
`--data-binary "@$tmp/b1.json"`. After that the checks behaved correctly: `200`
replay, `409 IDEMPOTENCY_CONFLICT`, `409 INSUFFICIENT_STOCK`.

## 5. Mojibake in captured wrangler output

**Symptom.** `npx wrangler --version >> file` produced `???` instead of `4.50.0`
when the output was appended from PowerShell, and `Get-Content` showed `�"` boxes
for wrangler's table borders.

**Cause.** PowerShell re-encodes native output on redirection; wrangler writes UTF-8
with box-drawing characters.

**Fix.** Evidence is captured with `cmd /c "… > file 2>&1"` (raw bytes, valid UTF-8
on disk) and read back with a UTF-8 aware reader. The version probe uses
`node node_modules/wrangler/bin/wrangler.js --version`, which prints plain ASCII.
The files are correct on disk; only the PowerShell display was wrong.

## 6. Avoided on purpose: the `WRITES_ENABLED` type error

`package.json` requires Node `>=22 <23`. The author's notes say that without
`.dev.vars`, `wrangler types` generates `WRITES_ENABLED: "false"` and `tsc` fails
with TS2367 in the write-guard comparison.

We created `.dev.vars` (`WRITES_ENABLED=true`) **before** `npm run generate-types`,
so `typecheck` finished with 0 errors on the first try. This is recorded as a
prevented problem, not as a run that failed: we did not reproduce TS2367 here.

## 7. Placeholder `database_id` in `wrangler.jsonc`

**Observation.** With `database_id: "00000000-0000-0000-0000-000000000000"`,
`wrangler d1 migrations apply DB --local`, `wrangler dev --local` and all tests work
normally; only a remote command would refuse it.

**Decision.** Keep the placeholder until the student creates the real D1 and pastes
the real `database_id`. `docs/deployment-report.md` states this explicitly so the
value can never be mistaken for a real one.

**Resolved 2026-12-15.** The student created the database and replaced the placeholder
with `1039a2d8-bb77-47dc-b5e7-032948ed3511`; `d1-create.txt` records the printed value and
the four remote migrations plus both seeds then applied.

## 8. `wrangler queues create` rejected by the API (Wrangler 4.50.0)

**Observation.** `npx wrangler queues create bookstore-2024077-order-events` printed only
`The specified queue settings are invalid.` and exited 1. The log shows the raw request:
`POST https://api.cloudflare.com/client/v4/accounts/…/queues` rejected by the API, before
any queue was created (`wrangler queues list` is still empty).

**Cause.** A known defect of this CLI version against the current Queues API on the Free
plan; it is the same failure the sample project hit, so it is a property of the toolchain,
not of our config.

**Decision.** Do not change `wrangler.jsonc` to work around it, and do not "fix" it by
removing the queue binding — the outbox needs the queue. Retry with a newer CLI
(`npx wrangler@4.173.1 queues create …`) and, if that also fails, create the queue in the
dashboard and record the screenshot. The failure output is kept in
`evidence/deployments/queue-create.txt` rather than deleted.

**Resolved 2026-12-15.** The retry with `npx -y wrangler@4.173.1` created the queue on the
first try (`evidence/deployments/queue-create-retry.txt`), and the same CLI created both
Vectorize indexes. The project's pinned Wrangler 4.50.0 stays in `package.json`; only the
one-off resource creation used the newer CLI. The failed attempt stays in the evidence as
the record of the defect.

## 9. `wrangler deploy` uploaded but could not publish: no `workers.dev` subdomain

**Observation.** `npx wrangler deploy` printed `Uploaded online-bookstore-2024077 (8.97 sec)`
after uploading the script and four asset files, then warned
`You need to register a workers.dev subdomain before publishing to workers.dev`. Because the
command ran non-interactively it answered the "register now?" prompt with the fallback
`no`, and the deploy exited 1 with a dashboard onboarding URL. Nothing became reachable.

**Cause.** The Cloudflare account was new and had never chosen a `workers.dev` subdomain;
that name is account-wide and is picked once in the dashboard, not by the CLI.

**Decision.** Register the subdomain interactively: running plain `npx wrangler deploy` (not
through `cmd /c`, which forces the non-interactive fallback `no`) makes Wrangler ask
`Would you like to register a workers.dev subdomain now?`, then
`What would you like your workers.dev subdomain to be?`, validates the name against
`^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$`, registers it and finishes the deploy. The
onboarding URL printed in the error returned **404 — We can't find the page you're looking
for** in the dashboard on 2026-12-15, so it is not a usable route. Keep the failed output
as `evidence/deployments/deploy-attempt1-no-subdomain.txt`, and re-run
`wrangler deploy` into `deploy.txt` once the subdomain exists. No route or custom-domain
workaround is added to `wrangler.jsonc` — the `workers.dev` URL is what the submission's
smoke evidence should use.
