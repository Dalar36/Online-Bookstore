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
