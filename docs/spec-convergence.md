# Specification convergence — Lab 4

Checked 2026-12-15 in this working copy. Purpose: show that the approved specs, the
physical schema, the Worker/React code, the tests and the recorded evidence describe
the same system, and list every place where they still disagree.

Inputs: `specs/001-catalog-search/`, `specs/002-purchase/`,
`specs/003-events-recommendation/`, `specs/004-individual-extension/`,
`migrations/0001…0004`, `src/`, `client/`, `tests/`, `docs/traceability.md`,
`docs/search-evaluation.md`, `evidence/`.

## 1. Schema convergence

Command: `wrangler d1 execute DB --local` against the database built by
`npm run db:local` + `npm run seed:local`; dumped `sqlite_master`, `d1_migrations`
and `PRAGMA foreign_key_list` for every business table. Evidence:
`evidence/sql/schema.txt` (plus `evidence/sql/lab1-migrations.txt`,
`evidence/sql/lab1-seed.txt`).

| Check required by Lab 4 | Result | Detail |
|---|---|---|
| Migrations applied in order | **PASS** | `d1_migrations`: `0001_initial.sql`, `0002_fts.sql`, `0003_events.sql`, `0004_extension.sql` |
| Foreign keys created in the correct order | **PASS** | `orders → customers`, `order_items → orders/books`, `order_events → orders`, `processed_events → order_events`, `sales_daily → books`, `course_books → courses/books`; every parent table exists by the time the child is created |
| FTS5 migration applied | **PASS** | `books_fts` plus the four shadow tables and triggers `books_fts_ai`, `books_fts_ad`, `books_fts_au` |
| Queue consumer tables exist | **PASS** | `processed_events`, `sales_daily`, partial index `idx_order_events_unpublished` |
| Individual extension migration included | **PASS** | `courses`, `course_books` (`required` CHECK 0/1), `idx_course_books_book` |
| Statements that unexpectedly delete business data | **PASS (none)** | Only the `'delete'` commands inside the FTS5 triggers (`0002_fts.sql`). No `DROP`, `DELETE FROM` or `TRUNCATE` on a business table in any migration |
| `0001_initial.sql` untouched | **PASS** | File hash unchanged since the copy was made; all change is in `0002`–`0004` |

Schema verdict: the physical schema matches the approved data models.

## 2. Requirement convergence

Source of truth per acceptance criterion: `docs/traceability.md` (48 rows).

| Spec | Status | AC rows | Executed here | Rows with a Not-run caveat |
|---|---|---|---|---|
| `001-catalog-search` | Approved 2026-12-01, CHG-001 2026-12-02 | 11 | 11 | 0 |
| `002-purchase` | Approved 2026-12-03 | 18 | 18 | 0 |
| `003-events-recommendation` | Approved 2026-12-08 | 13 | 13 | remote caveats: `AC-UI-07` live AI cards, `AC-EVT-03` forced retry, `AC-EVT-04` deployed cron drain, `AC-SEM-01/02` ranked real-vector results, `AC-RAG-01/02` real generation answer (demo index empty, writes disabled). `AC-SEC-01` real burst executed on the deployment: 11 × 200 then 429 |
| `004-individual-extension` | Approved 2026-12-08, CHG-002 | 6 | 6 | 0 |
| **Total** | | **48** | **48** | **Remote Not run items are limited to live AI cards, forced retry, deployed cron drain and ranked/generated answers from a non-empty real index; none is a failed AC** |

Every row names the spec section, the SQL object, the code path, the test and the
actual result. Rows whose check ran against deterministic fakes say "local fakes";
rows whose check ran on the read-only deployment cite `evidence/deployments/`; anything
not executable there still says **Not run** and never claims a remote result.

Spot checks against the approved text (not only the matrix):

| Requirement | Code location | Observed here |
|---|---|---|
| `mode=like` stays the default (FR-FTS-04) | `src/index.ts` `?? 'like'`; `src/routes/catalog.ts` | A request without `mode` returns the Lab 1 substring behaviour (`evidence/api/api-search-missing-400.txt` shows the validation path; LIKE/FTS bodies are byte-identical) |
| Error envelope `{error:{code,message}}` | `src/http.ts` `apiError` | Every 4xx/5xx test and curl capture asserts the envelope |
| Status endpoint needs `X-Request-Key` and leaks nothing | `src/services/status.ts`, `src/routes/orders.ts` | wrong, missing, unknown order and malformed key → identical 404 `ORDER_NOT_FOUND` (`evidence/api/lab3-local-checks.txt`) |
| Rate limit before AI work | `src/index.ts` `AI_PATHS` + `enforceAiRateLimit` | 429 `RATE_LIMITED` with no embedding/generation call (fake binding in `evidence/api/lab3-api-check.txt`) |
| Price/stock never from AI or Vectorize | `src/services/retrieval.ts` `hydrateBooks`, `src/services/recommendation.ts` post-validation hydration | Fake-provider responses carry ids only; the hydrated values come from D1 rows (`tests/integration/semantic.test.ts`, `tests/integration/rag.test.ts`) |
| Required textbooks by default, `?all=true` opt-in | `src/services/courses.ts`, `client/components/ExtensionPanel.tsx` | `[1,2]` vs `[1,2,6]` (`evidence/api/api-course-1-books.txt` vs `api-course-1-books-all.txt`); the checkbox path is captured in `evidence/browser/course-db301-all.jpeg` |
| A missing queue producer is a controlled failure | `src/services/outbox.ts` `hasOrderQueue` | `DependencyError`, order still committed (`tests/unit/outbox.test.ts`) |

## 3. Divergences still open

### 3.1 Process items (text is fine; the action is the student's)

| ID | Item | Reality | Action |
|---|---|---|---|
| C-01 | `docs/proposal.md` status | Identity is filled and the student approved the proposal on 2026-12-15 | Resolved |
| C-02 | `.specify/memory/constitution.md` | Still carries the starter's "Proposed — awaiting student approval" line | Student ratifies it or keeps the line as an open item |
| C-03 | `specs/003-events-recommendation/tasks.md` T302 and `plan.md` | Carried the sample project's account ID, D1 ID, email and Vectorize name. Corrected on 2026-12-15 with the student's approval: identifiers replaced by a pointer to `evidence/deployments/whoami.txt`; T302 is now checked **done** (resources + read-only deploy recorded in `evidence/deployments/`), T338 is **partially executed** and T342 **partially done**, requirements unchanged | Resolved |

### 3.2 Evidence gaps (not specification conflicts)

| ID | Gap | Impact | Owner |
|---|---|---|---|
| C-04 | GitHub repository, push and CI | Resolved 2026-12-15: `https://github.com/Dalar36/Online-Bookstore`, `main` at `87b27f4`, CI runs `49534519859` (`main`) and `49534878053` (tag `v1.0.0`) both `success`, tag `v1.0.0` pushed; 273 tracked files, 0 under `evidence/_inherited/` (`evidence/deployments/github-ci.txt`). No PR opened per approved decision; commits on `main` rather than a feature branch | Resolved |
| C-05 | Deployment is live read-only (`online-bookstore-2024077.2024077-f08.workers.dev`, version `9b4183b8…`). Done: remote smoke, real 429, real semantic/recommendation no-match on the empty index, Time Travel bookmark (`evidence/deployments/`). **Not run**: real ranked semantic/RAG answers, CHG-003 generation check, forced remote retry, deployed cron drain | Read-only deployment with `WRITES_ENABLED=false` and `AI_INDEXING_ENABLED=false`; these need a deliberate write window the student has not opened | Student |
| C-06 | Time Travel bookmark | Captured 2026-12-15: `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978` (`evidence/deployments/time-travel.txt`); restore not attempted by design | Resolved |
| C-07 | `wrangler dev --remote` not attempted | Not needed while local `dev` works; the real-account checks belong to the deployment | Student (optional) |
| C-08 | Mobile viewport, slow network, screen-reader checks | Not executed | Student (optional, PDF deliverable) |

### 3.3 Threshold question that cannot be answered yet

The approved default `MIN_SEMANTIC_SCORE=0.5` can only be judged against real
Vectorize scores. Our evaluation measured LIKE and FTS5 only; the vector path is
**Not run** because `SEARCH_EVAL_REMOTE` is unset. Raising or lowering the threshold
without those numbers would be guesswork, so no change is proposed now. After the
deployment, a re-run of `npm run eval:search` with `SEARCH_EVAL_REMOTE` set will show
whether out-of-domain queries clear 0.5; if they do, that becomes a change request
with the measured scores attached.

## 4. Verdict

- **Implementation converges** with the approved specs on everything that can be
  executed locally: schema `0001`→`0004` applies cleanly, 48 of 48 AC rows have an
  executed result, and the spot checks above match the spec text.
- **Five AC rows are only partially evidenced** (`AC-UI-07`, `AC-EVT-03`,
  `AC-EVT-04`, `AC-SEM-01/02`, `AC-SEC-01`) because the real account work is not
  done. They are marked **Not run** for that part, not PASS.
- **Submission readiness** depends on the student's items: repository and CI (C-04),
  deployment and remote evidence (C-05), Time Travel (C-06), plus the approval items
  C-01, C-02 and the text-only spec correction C-03. Until then this report does not
  claim a complete Lab 4 submission.
