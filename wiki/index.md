# Online Bookstore project wiki

Database Theory and Application capstone. D1 is the source of truth; React is the
presentation layer; the Worker owns validation and business logic.

This vault is derivative knowledge. The authoritative artefacts are the specs, the
source code and `evidence/`. Where this wiki and a spec disagree, investigate — do not
change the spec to make the wiki right.

## Knowledge pages
- [[design-decisions]]
- [[test-results-and-lessons]]
- [[search-evaluation]]
- [[log]]
- [[WIKI-RULES]]

## Sources
- [[lab0-setup]] — toolchain, clean install, typecheck, build, local health (2026-12-15)
- [[lab1-catalog-search]] — schema `0001`, catalog API, LIKE search, React catalog
- [[lab2-purchase]] — FTS5, atomic purchase, idempotency, concurrency, negative control
- [[lab3-events-recommendation]] — outbox/consumer, status endpoint, semantic + RAG with fakes, extension

## Current state (2026-12-16)

- Local: 158 tests green (28 unit, 25 UI, 105 integration), FTS5 12 checks PASS,
  build 202.9 kb, typecheck 0 errors.
- Deployment: `https://online-bookstore-2024077.2024077-f08.workers.dev`, deliberately
  opened write window (version `213cfb54…`, 12:53:24Z) and restored read-only (version
  `ac1e7c9c-a67f-46bc-99b2-b2768a2a197a`, 13:11:24Z; `WRITES_ENABLED=false`,
  `AI_INDEXING_ENABLED=false`), then redeployed with the approved CHG-004 `0.6` (version
  `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`, 2026-12-16T02:25:19.611Z). During the write window the
  agent executed real reindex (`200 {"indexed":6}`, 6 vectors IDs 1–6), a real order #1
  with Queue round-trip `pending` → `processed`, remote D1 proof (one order/item/event/
  processed/sales row, stock `4/3/8/7/4/0` sum 26) and a controlled deployed `*/5` cron
  drain (event 1 `published_at` reset to `NULL`, next tick set `published_at 13:00:30`,
  counts unchanged). After the restore: read-only smoke (writes `403 WRITES_DISABLED`),
  status scoping, real semantic Q5/Q4 `200` with scores and 16/16 D1 hydration matches,
  real CHG-003 recommendation answer (`200` in 2439 ms, book 1 `3900`/stock 4), full
  three-method search evaluation (LIKE 5.72 ms, FTS5 5.62 ms, vector 543.64 ms, n=30
  each, 0 failures; the `0.6` re-run measured LIKE 8.03 ms, FTS5 7.57 ms, vector 529.03 ms)
  and populated-index burst (11 × `200` then `429` in 12 ms; configured
  `limit: 10`, observed 11). Evidence: `evidence/deployments/`, `evidence/search/`.
- Negative control Q6 `zzznomatch` returned five irrelevant books (0.5149–0.5444) at the
  old threshold 0.5; a 0.6 cutoff empties Q6 while keeping all relevant Q1–Q5 hits. CHG-004
  was approved 2026-12-16, implemented locally and redeployed by the student
  (`ecbc87c3…`): Q6 is now `{"books":[]}` on 5/5 search-evaluation trials, Q1–Q5 keep
  recall 1.00, and the out-of-domain recommendation returns
  `{"answer":"No relevant verified books found.","books":[]}`
  (`evidence/deployments/redeploy-06-remote.txt`, `evidence/search/search-eval-06.*`).
- T408 closed 2026-12-16 with a local browser pass: DB301 default `[1,2]`, `?all=true`
  `[1,2,6]`, rendered D1 price/stock matched direct SQL, Network bodies and screenshots in
  `evidence/browser/*t408*`.
- Repository pushed to `https://github.com/Dalar36/Online-Bookstore`: `main` at `85506c9`
  after the CHG-004/C-02/T408 commit (commits `6047237`, `87b27f4`, `b6a6964`,
  `0d5e7f8`, `12fb457`, `d803bf6`, `2cb8088`, `85506c9`), clean working tree at the
  2026-12-16T02:26Z capture, 315 tracked files, 0 tracked under `evidence/_inherited/`. CI
  runs `49534519859` (`main` @ `87b27f4`),
  `49534878053` (tag `v1.0.0`), `49538942278` (`main` @ `b6a6964`), `49559741648`
  (`main` @ `0d5e7f8`), `49692033962` (`main` @ `12fb457`), `49694174277`
  (`main` @ `d803bf6`), `49695764370` (`main` @ `2cb8088`) and `49701325441`
  (`main` @ `85506c9`) all `completed`/`success`;
  tag `v1.0.0` pushed and still at `87b27f4` (`evidence/deployments/github-ci-push-d803bf6.txt`;
  the seventh and eighth runs were verified in chat). No PR opened per approved decision.
- Not run: forced remote queue retry (AC-EVT-03; local fakes), deployed browser rendering
  of real AI cards (API-level checks ran), `wrangler dev --remote`, Time Travel restore,
  mobile/slow-network/screen-reader checks, Spec Kit re-init.
- Decisions taken 2026-12-16: CHG-004 approved (`0.6`), constitution `C-02` ratified,
  `T408` closed. CI run `49701325441` on `85506c9` is `success`; the redeploy re-check at
  `0.6` is recorded (§ deployment above). `core-b` tags `d4a09d0` (tag-push CI run
  `49711399483` green); `v1.0.0` stays at `87b27f4`.
- Student: Zhamsaranov Aldar, ID `2024077`, GitHub `https://github.com/Dalar36/Online-Bookstore`.
