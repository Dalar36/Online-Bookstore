# Lab checkpoints (see course plan §§8–15)

State of this working copy on 2026-12-15. `[x]` means it was executed here and the
evidence is listed in `evidence/INDEX.md`. `[ ]` means it was **not** executed and
must stay Not run until the student does it.

## Lab 0
- [x] Actual versions recorded: Node v22.23.5, npm 10.9.9, Wrangler 4.50.0, Vitest 3.2.4, Windows 10.0.19044 (`evidence/setup/tool-versions.txt`).
- [x] Clean `npm ci` (193 packages), `generate-types`, `typecheck` (0 errors), `build` (202.9 kb).
- [x] `.dev.vars` created locally from `.dev.vars.example` (`WRITES_ENABLED=true`); gitignored, never committed.
- [x] Local health `{"status":"ok","d1":1}` and React shell in the browser (`evidence/browser/catalog-full.jpeg`).
- [x] Proposal has student identity, GitHub URL and local path (`docs/proposal.md`), approved by the student on 2026-12-15.
- [ ] Spec Kit re-init on this machine — **Not run**: `.specify/` and `.agents/skills/` came with the copy and were not regenerated. Regenerate only if the course requires a fresh `specify init`.

## Lab 1 — catalog and SQL search
- [x] Migration `0001_initial.sql` applied unchanged; six tables with CHECK/FK constraints (`evidence/sql/schema.txt`).
- [x] Seed applied (`evidence/sql/lab1-seed.txt`).
- [x] Search ACs verified by integration tests and direct HTTP (`evidence/api/api-search-*.txt`).
- [x] React catalog, search, detail, empty and error states (`evidence/browser/catalog-full.jpeg`, `search-fts-full.jpeg`, `book-detail-full.jpeg`).
- [x] Extension draft and M:N relationship (`courses` — `course_books` — `books`).

## Lab 2 — FTS5, purchase, concurrency
- [x] FTS5 triggers, rebuild and no-stemming behaviour: 12 checks PASS (`evidence/tests/lab2-fts.txt`).
- [x] Atomic purchase, stock CHECK, outbox insert, write guard, error envelope (`evidence/api/lab2-orders.txt`, 29 PASS).
- [x] Idempotency: same key + payload → 200 same receipt; changed payload → 409 `IDEMPOTENCY_CONFLICT` (`evidence/api/lab3-local-checks.txt`).
- [x] 20 concurrency trials: one 201 + one 409 per trial, 0 negative stock (`evidence/tests/lab2-concurrency.txt`).
- [x] Negative control: without CHECK 20/20 oversell; with CHECK 0/20 negative stock but 20/20 orphan orders; safe path 20/20 (`evidence/tests/lab2-negative-control.json`).
- [x] D1 assertions: 112 PASS / 0 FAIL (`evidence/tests/lab2-db-assertions.txt`).

## Lab 3 — events, semantic search, RAG
- [x] Queue producer + consumer on the local simulator; real round-trip in the browser (`QUEUE bookstore-2024077-order-events 1/1` in `evidence/browser/dev-server-8790.log`).
- [x] Inbox idempotency and `sales_daily` projection (`evidence/tests/lab3-db-assertions.txt`, `evidence/browser/lab3-browser-db.txt`).
- [x] Scoped status endpoint: pending → processed; wrong/missing/unknown key → identical 404 (`evidence/api/lab3-local-checks.txt`).
- [x] Semantic search, RAG and rate limit verified **against deterministic fakes** only (`evidence/api/lab3-api-check.txt`, 35 PASS).
- [ ] Semantic search / RAG / 429 against real Workers AI + Vectorize — **Not run**: needs our own deployment.
- [ ] Scheduled cron drain on a real account — **Not run**: `wrangler dev` does not trigger scheduled events (stated by Wrangler itself in `dev-server-8790.log`).
- [x] Extension API and UI: required vs `?all=true`, duplicate link, unknown course (`evidence/api/api-course-*.txt`, `evidence/browser/course-*.jpeg`).

## Lab 4 — regression, evaluation, release
- [x] Full local regression: typecheck 0, build 202.9 kb, unit 27/27, UI 25/25, FTS 12 PASS, integration 22+45+38, D1 assertions 112+9 PASS (`evidence/INDEX.md`).
- [x] Traceability per AC (`docs/traceability.md`, 48 rows).
- [x] Search evaluation with 6 fixed queries × 5 trials (`docs/search-evaluation.md`); vector path Not run.
- [x] Spec convergence against the real schema (`docs/spec-convergence.md`, `evidence/sql/schema.txt`).
- [x] AI error analysis from our own failures (`docs/ai-error-analysis.md`).
- [x] Evidence index without inherited artifacts (`evidence/INDEX.md`).
- [ ] GitHub repository, push and a green CI run — **Not run**: the student creates the repository and pushes.
- [ ] Read-only deployment and remote smoke — **Not run**: student action.
- [ ] Time Travel bookmark on our own D1 — **Not run**: student action.

## Lab 5 — defense and release
- [ ] Five-minute defense, feedback, final tag — the student runs it after review.
- [ ] Final tag `v1.0.0` on the last green commit — **Not run** (no green CI run yet).
- [ ] Pull request — **No pull request was opened** and none is planned unless the course asks for one.
