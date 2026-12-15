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
- Not deployed, no repository, no CI run: every remote claim is `Not run` in
  `docs/traceability.md` and `docs/deployment-report.md`.
- Student: Zhamsaranov Aldar, ID `2024077`, GitHub `https://github.com/Dalar36/Online-Bookstore`.
