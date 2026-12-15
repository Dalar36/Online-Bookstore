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

## Current state (2026-12-15)

- Local: 157 tests green (27 unit, 25 UI, 105 integration), FTS5 12 checks PASS,
  build 202.9 kb, typecheck 0 errors.
- Deployed read-only on 2026-12-15 at `https://online-bookstore-2024077.2024077-f08.workers.dev`
  (version `9b4183b8…`): remote smoke, real rate limit (11 × 200 then 429 on a 12-call
  burst) and the Time Travel bookmark are recorded in `evidence/deployments/`. Real ranked
  semantic/RAG answers, CHG-003 generation, forced retry and deployed cron drain are
  **Not run** — the demo index is empty and writes are disabled.
- Repository pushed to `https://github.com/Dalar36/Online-Bookstore`: `main` at `87b27f4`
  (commits `6047237`, `87b27f4`), 273 tracked files, 0 tracked under `evidence/_inherited/`.
  CI runs `49534519859` (`main`) and `49534878053` (tag `v1.0.0`) both `success`; tag
  `v1.0.0` pushed (`evidence/deployments/github-ci.txt`).
- Open: ranked real semantic/RAG answers, CHG-003 generation check, forced remote retry,
  deployed cron drain (need a deliberate write window); CHG-004 threshold decision.
- Student: Zhamsaranov Aldar, ID `2024077`, GitHub `https://github.com/Dalar36/Online-Bookstore`.
