# Wiki log

Append date, action (ingest/query/lint), source path, pages changed, and outstanding
questions. This log starts with our own work on 2026-12-15; the sample project's
history is not imported.

## 2026-12-15 — full re-ingest of this working copy

- Action: ingest of the local verification that was actually executed here.
- Sources: `evidence/setup/`, `evidence/sql/`, `evidence/tests/`, `evidence/api/`,
  `evidence/search/`, `evidence/browser/`, `docs/traceability.md`.
- Pages changed: `index.md`, `log.md`, `design-decisions.md`,
  `test-results-and-lessons.md`, `search-evaluation.md`, `sources/lab0-setup.md`,
  `sources/lab1-catalog-search.md`, `sources/lab2-purchase.md`,
  `sources/lab3-events-recommendation.md`.
- Verification: every row in [[test-results-and-lessons]] points at a file that exists
  in this repository; remote work is listed as **Not run**.
- Outstanding: student's `wrangler login` / `d1 create` / `deploy`, GitHub repository and
  push, CI run, Time Travel bookmark; CHG-004 threshold decision after the vector
  measurement.

## 2026-12-15 — lint

- Action: replace inherited author facts (old environment, old commits, old deployment
  URL, old CI run ids) with our own; link check.
- Findings fixed: 8 pages contained the sample project's commit hashes, CI run ids,
  deployment URL or host path — all replaced or removed.
- Rule applied: no foreign identifier and no borrowed PASS survives in `wiki/`.
- Outstanding: none in the wiki itself. Remote facts cannot be ingested before the
  student deploys.

## 2026-12-15 — deployment ingest (read-only deployment live)

- Action: ingest of the student's Cloudflare provisioning and the deployed checks.
- Sources: `evidence/deployments/` (`whoami.txt`, `d1-create.txt`,
  `d1-migrations-remote.txt`, `d1-seed*.txt`, `queue-create-retry.txt`,
  `vectorize-demo.txt`, `vectorize-dev.txt`, `deploy-history.txt`, `deploy.txt`,
  `smoke-read-only.txt`, `remote-static.txt`, `remote-semantic.txt`,
  `remote-recommendation.txt`, `remote-rate-limit*.txt`, `time-travel.txt`),
  `docs/deployment-report.md`.
- Pages changed: `index.md`, `log.md`, `design-decisions.md` (DD-018, DD-021),
  `test-results-and-lessons.md`, `search-evaluation.md`.
- Facts added: live URL `https://online-bookstore-2024077.2024077-f08.workers.dev`,
  version `9b4183b8…`, remote smoke results, real rate-limit burst (11 × 200 then 429),
  Time Travel bookmark `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978`,
  real semantic/recommendation answers on an empty demo index.
- Outstanding: real ranked AI answers / CHG-003 generation check / forced remote retry /
  deployed cron drain (all need a deliberate write window; deployment is read-only),
  CHG-004 threshold decision.

## 2026-12-15 — repository, CI and tag ingest

- Action: ingest of the student's git push, GitHub Actions runs and release tag.
- Sources: `https://github.com/Dalar36/Online-Bookstore` (public REST API, unauthenticated),
  local `git log` / `git status` / `git ls-remote origin`; captured in
  `evidence/deployments/github-ci.txt`, `github-ci-runs.json`,
  `github-ci-jobs-49534519859.json`, `github-ci-jobs-49534878053.json`.
- Pages changed: `index.md`, `log.md`, `test-results-and-lessons.md`,
  `sources/lab0-setup.md`.
- Facts added: commits `6047237` and `87b27f4` on `main`; 273 tracked files, 0 under
  `evidence/_inherited/`; CI run `49534519859` (push to `main`) and `49534878053` (tag
  `v1.0.0`) both completed with `success`; annotated tag `v1.0.0` points at `87b27f4`.
- Note: commits are on `main` (not a feature branch) and `v1.0.0` was cut while T338's
  ranked real-AI/Queue/cron checks remain **Not run**; the tag message scopes it to local
  verification and the read-only deployment.
- Outstanding: real ranked AI answers / CHG-003 generation check / forced remote retry /
  deployed cron drain (write window), CHG-004 threshold decision.

## 2026-12-15 — write-window, restore and real AI/search ingest

- Action: ingest of the deliberate write window, student restore to read-only, restored
  remote checks and the fresh three-method search evaluation.
- Sources: `evidence/deployments/` (`write-window-deploy.txt`, `write-window-before.txt`,
  `write-window-reindex.txt`, `write-window-index.txt`, `write-window-order.txt`,
  `write-window-d1.txt`, `write-window-cron-drain.txt`, `restore-read-only-deploy.txt`,
  `restore-read-only.txt`, `restore-vectorize-info.txt`, `restore-status-scoping.txt`,
  `final-remote-d1.txt`, `remote-ai-real.txt`, `remote-rate-limit-populated.txt`,
  `deploy-history-final.txt`, `time-travel-final.txt`, `github-ci-current.txt`),
  `evidence/search/search-eval.txt`/`.json`, `docs/deployment-report.md`,
  `docs/search-evaluation.md`, `docs/traceability.md`.
- Pages changed: `index.md`, `log.md`, `design-decisions.md` (DD-016, DD-018, DD-021,
  DD-022), `test-results-and-lessons.md`, `search-evaluation.md`, `sources/lab0-setup.md`,
  `sources/lab3-events-recommendation.md`.
- Facts added: write-window version `213cfb54…` → reindex 6 vectors IDs 1–6 → real order
  #1 `201` (`3900`/`3900`), status `pending` → `processed`, remote D1 one order/item/event/
  processed/sales row, stock `4/3/8/7/4/0` sum 26 → controlled deployed `*/5` cron drain
  (`published_at NULL` reset 12:58:13Z, set `13:00:30`, `processed_at 12:57:07`,
  processed rows 1 and `sales_qty` 1 unchanged); student restored read-only version
  `ac1e7c9c…` (`WRITES_ENABLED=false`, `AI_INDEXING_ENABLED=false`,
  `MIN_SEMANTIC_SCORE=0.5`), restored smoke `403` on writes, right-key status 200 vs
  identical 404s; real semantic Q5 `1,2,6,5,3` scores 0.8178…0.5167, Q4 `2,1,6,5,3`
  scores 0.7259…0.5010, Q6 `zzznomatch` five books 0.5149–0.5444, 16/16 hydration
  `MATCH`; real recommendation `200` in 2439 ms with non-empty answer and book 1 D1
  values (CHG-003 replacement model path verified); search eval LIKE 5.72 ms, FTS5
  5.62 ms, vector 543.64 ms (n=30 each, 0 failures, `RESULT: PASS`, vector recall 1.00
  on Q1–Q5); populated burst 11 × `200` then `429` in 12 ms (configured 10, observed 11);
  Time Travel final bookmark `0000000e-00000000-00005142-1e7a670f477d4f03188a28c01bafbc78`;
  CI run `49538942278` on `main` @ `b6a6964` green alongside earlier two runs; `main`
  `b6a6964`, 277 tracked files, 0 under `evidence/_inherited/`.
- Notes: cron drain was a controlled reset on an already-processed event, not a natural
  crash; forced remote retry (AC-EVT-03) and deployed browser rendering of real AI cards
  remain **Not run**; limiter allowance 11 vs documented 10 recorded as observed without
  code/config change; write-window evidence/docs were uncommitted at the 13:31:31Z
  snapshot.
- Outstanding: student commit/push and verification of the next CI run; CHG-004 threshold
  decision (0.6 measured to clear `zzznomatch` while keeping relevant Q1–Q5 hits; not
  implemented); C-02 constitution ratification; T408 checkbox confirmation.

## 2026-12-16 — CI re-verification after evidence pushes

- Action: verified the two pushes that carried the write-window evidence/docs and the
  CI-recording docs, through local git and the public GitHub REST API.
- Sources: `evidence/deployments/github-ci-push-0d5e7f8.txt`,
  `github-ci-push-12fb457.txt`, `github-ci-runs-12fb457.json`,
  `github-ci-run-49692033962.json`, `github-ci-jobs-49692033962.json`.
- Pages changed: `index.md`, `log.md`, `test-results-and-lessons.md`,
  `sources/lab0-setup.md`.
- Facts added: `main` at `0d5e7f8` (write-window evidence + docs, 296 tracked files, clean)
  with CI run `49559741648` `completed`/`success`; then `main` at `12fb457`
  (CI-recording docs, 299 tracked files, clean at the 2026-12-16T01:23:47Z capture) with
  CI run `49692033962` `completed`/`success` (created 01:21:41Z, updated 01:22:54Z; every
  `verify` step success). Tag `v1.0.0` still points at `87b27f4`.
- Notes: the snapshot files for run `49692033962` were written after the capture and are
  uncommitted; a final docs commit would itself trigger one more CI run. No product code
  changed, so no local suite was re-run.
- Outstanding: commit/push the snapshot files and (optionally) verify the resulting final
  run in chat; CHG-004, C-02 and T408 decisions remain with the student.

## 2026-12-16 — CI run for the CI-run snapshot

- Action: verified the push of `d803bf6` ("docs: record CI run 49692033962") through local
  git and the public GitHub REST API.
- Sources: `evidence/deployments/github-ci-push-d803bf6.txt`,
  `github-ci-runs-d803bf6.json`, `github-ci-run-49694174277.json`,
  `github-ci-jobs-49694174277.json`.
- Pages changed: `index.md`, `log.md`, `test-results-and-lessons.md`,
  `sources/lab0-setup.md`.
- Facts added: `main` at `d803bf6c802d8a822ef0016a9421f6c47975c8d2`, clean working tree at
  the 2026-12-16T01:39:25Z capture, 303 tracked files; CI run `49694174277`
  `completed`/`success` (created 01:36:09Z, updated 01:37:20Z; every `verify` step success)
  — the sixth green run. Tag `v1.0.0` still points at `87b27f4`.
- Notes: documentation is frozen at this snapshot; later docs-only commits run the same
  `verify` job and are reported in chat. No product code changed, so no local suite was
  re-run.
- Outstanding: CHG-004, C-02 and T408 decisions remain with the student.

## 2026-12-16 — Student decisions: CHG-004 `0.6`, ratified constitution, T408 closed

- Action: implemented the student's four approved decisions and propagated the results
  into specs, docs, wiki and evidence index.
- Decisions: CHG-004 accepted (`MIN_SEMANTIC_SCORE=0.6`); constitution `C-02` ratified by
  Zhamsaranov Aldar (2024077); `T408` closed with a local browser pass; tag `v1.0.0` kept
  at `87b27f4`; the optional `core-b` tag was added later on `d4a09d0`.
- Code/config: `wrangler.jsonc` and `src/services/retrieval.ts` default `0.6`;
  `tests/unit/retrieval.test.ts` boundary cases 0.55/0.59 dropped and 0.6/0.657 kept,
  invalid env → 0.6; `tests/integration/semantic.test.ts`, `tests/helpers/lab3.ts`,
  `scripts/test-integration.mjs`, `scripts/search-eval.mjs` and
  `scripts/lab3-api-check.mjs` aligned. Spec `FR-SEM-03` default 0.6 plus new
  `AC-SEM-03`.
- Local verification after the change: typecheck 0, build 202.9 kb, unit **28/28**, UI
  25/25, FTS `RESULT: PASS`, integration 22+45+38 PASS, negative control PASS,
  `api:check` and `api:check:lab3` exit 0 (`RESULT: PASS`).
- T408 evidence: `network-courses-t408.txt` (default `[1,2]`, `?all=true` `[1,2,6]`),
  `lab3-courses-t408.sql`/`.txt` direct SQL, `course-db301-required-t408.jpeg`,
  `course-db301-all-t408.jpeg`, `dev-server-8790-t408.log`.
- Repository after the student's push: `main` `85506c9` (315 tracked files, 0 under
  `evidence/_inherited/`), CI run `49701325441` `completed`/`success`; tag `v1.0.0` still
  at `87b27f4`.
- Deployed Worker: student redeployed the approved `0.6` (version
  `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`, writes disabled). Remote Q1–Q5 keep every
  expected id, Q6 `zzznomatch` → `{"books":[]}`, relevant recommendation `200` with book 1
  `3900`/stock 4, out-of-domain recommendation
  `{"answer":"No relevant verified books found.","books":[]}`, 3/3 hydration `MATCH`;
  search evaluation at `0.6`: LIKE 8.03 ms, FTS5 7.57 ms, vector 529.03 ms (n=30 each,
  `failures: []`, `RESULT: PASS`, Q6 empty on 5/5 trials)
  (`evidence/deployments/redeploy-06-*`, `evidence/search/search-eval-06.*`).
- Outstanding: forced remote retry and deployed browser AI-card rendering remain
  **Not run**; `core-b` tags `d4a09d0` (tag-push CI run `49711399483` green, recorded in
  chat).
