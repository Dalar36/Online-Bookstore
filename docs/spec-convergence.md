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

Source of truth per acceptance criterion: `docs/traceability.md` (49 rows).

| Spec | Status | AC rows | Executed here | Rows with a Not-run caveat |
|---|---|---|---|---|
| `001-catalog-search` | Approved 2026-12-01, CHG-001 2026-12-02 | 11 | 11 | 0 |
| `002-purchase` | Approved 2026-12-03 | 18 | 18 | 0 |
| `003-events-recommendation` | Approved 2026-12-08 | 13 | 13 | remaining Not-run parts: `AC-UI-07` live AI card in a deployed browser, `AC-EVT-03` forced remote retry; `AC-EVT-01/02/04/05`, `AC-SEM-01/02`, `AC-RAG-01/02`, `AC-SEC-01` now cite executed real-account evidence from the write window and restored read-only deployment |
| `004-individual-extension` | Approved 2026-12-08, CHG-002 | 6 | 6 | 0 |
| **Total** | | **48** | **48** | **Remaining Not run items are limited to deployed browser rendering of real AI cards and forced remote queue retry; none is a failed AC** |

Every row names the spec section, the SQL object, the code path, the test and the
actual result. Rows whose check ran against deterministic fakes say "local fakes";
rows that also ran on the real account cite `evidence/deployments/` (write window,
cron drain, restored read-only smoke, real semantic/recommendation, populated rate-limit
burst) and `evidence/search/`; anything not executable there still says **Not run** and
never claims a remote result.

Spot checks against the approved text (not only the matrix):

| Requirement | Code location | Observed here |
|---|---|---|
| `mode=like` stays the default (FR-FTS-04) | `src/index.ts` `?? 'like'`; `src/routes/catalog.ts` | A request without `mode` returns the Lab 1 substring behaviour (`evidence/api/api-search-missing-400.txt` shows the validation path; LIKE/FTS bodies are byte-identical) |
| Error envelope `{error:{code,message}}` | `src/http.ts` `apiError` | Every 4xx/5xx test and curl capture asserts the envelope |
| Status endpoint needs `X-Request-Key` and leaks nothing | `src/services/status.ts`, `src/routes/orders.ts` | wrong, missing, unknown order and malformed key → identical 404 `ORDER_NOT_FOUND` (`evidence/api/lab3-local-checks.txt`) |
| Rate limit before AI work | `src/index.ts` `AI_PATHS` + `enforceAiRateLimit` | 429 `RATE_LIMITED` with no embedding/generation call (fake binding in `evidence/api/lab3-api-check.txt`) |
| Price/stock never from AI or Vectorize | `src/services/retrieval.ts` `hydrateBooks`, `src/services/recommendation.ts` post-validation hydration | Fake-provider responses carry ids only; local hydration tests use D1 rows (`tests/integration/semantic.test.ts`, `tests/integration/rag.test.ts`); deployed real semantic + recommendation responses matched `/api/books/:id` D1 reads on 16 of 16 cards (`evidence/deployments/remote-ai-real.txt`) |
| Required textbooks by default, `?all=true` opt-in | `src/services/courses.ts`, `client/components/ExtensionPanel.tsx` | `[1,2]` vs `[1,2,6]` (`evidence/api/api-course-1-books.txt` vs `api-course-1-books-all.txt`); T408 browser pass 2026-12-16: Network bodies for both scopes, UI cards with D1 price/stock, direct-SQL cross-check `[1,2]` / `[1,2,6]` (`evidence/browser/network-courses-t408.txt`, `lab3-courses-t408.txt`, `course-db301-required-t408.jpeg`, `course-db301-all-t408.jpeg`) |
| A missing queue producer is a controlled failure | `src/services/outbox.ts` `hasOrderQueue` | `DependencyError`, order still committed (`tests/unit/outbox.test.ts`) |

## 3. Divergences still open

### 3.1 Process items (text is fine; the action is the student's)

| ID | Item | Reality | Action |
|---|---|---|---|
| C-01 | `docs/proposal.md` status | Identity is filled and the student approved the proposal on 2026-12-15 | Resolved |
| C-02 | `.specify/memory/constitution.md` | Ratified by the student on 2026-12-16 (`Status: Ratified 2026-12-16 by Zhamsaranov Aldar (2024077)`, `Ratified: 2026-12-16`) | Resolved |
| C-03 | `specs/003-events-recommendation/tasks.md` T302 and `plan.md` | Carried the sample project's account ID, D1 ID, email and Vectorize name. Corrected on 2026-12-15 with the student's approval: identifiers replaced by a pointer to `evidence/deployments/whoami.txt`; T302 is checked **done**, T338 is **partially executed** (real write-window, Queue, cron drain, restored AI and vector evaluation executed; forced remote retry remains **Not run**) and T342 **partially done**, requirements unchanged | Resolved |

### 3.2 Evidence gaps (not specification conflicts)

| ID | Gap | Impact | Owner |
|---|---|---|---|
| C-04 | GitHub repository, push and CI | Resolved 2026-12-16: `https://github.com/Dalar36/Online-Bookstore`, `main` at `85506c9e2512efde41c4286e040cf8dee7412448` after the CHG-004/C-02/T408 commit (commits `6047237`, `87b27f4`, `b6a6964`, `0d5e7f8`, `12fb457`, `d803bf6`, `2cb8088`, `85506c9`), CI runs `49534519859` (`main` @ `87b27f4`), `49534878053` (tag `v1.0.0` @ `87b27f4`), `49538942278` (`main` @ `b6a6964`), `49559741648` (`main` @ `0d5e7f8`), `49692033962` (`main` @ `12fb457`), `49694174277` (`main` @ `d803bf6`), `49695764370` (`main` @ `2cb8088`) and `49701325441` (`main` @ `85506c9`) all `completed`/`success`, tag `v1.0.0` pushed and unchanged; 315 tracked files at the latest snapshot, 0 under `evidence/_inherited/` (`evidence/deployments/github-ci-push-d803bf6.txt` for the six-run snapshot; the seventh and eighth runs were verified in chat and are not re-recorded because documentation was frozen). No PR opened per approved decision; commits on `main` rather than a feature branch | Resolved |
| C-05 | Deployment and remote checks | Resolved 2026-12-15: deliberate write window (version `213cfb54-44ee-4c94-9d9f-e08f15df6599`) populated the demo index (`{"indexed":6}`, 6 vectors) and executed a real order #1 with Queue round-trip (`pending` → `processed`), remote D1 proof and a controlled deployed `*/5` cron drain; student restored read-only (version `ac1e7c9c-a67f-46bc-99b2-b2768a2a197a`, `WRITES_ENABLED=false`, `AI_INDEXING_ENABLED=false`) and the restored smoke, real semantic/recommendation answers, remote search evaluation and populated rate-limit burst are recorded in `evidence/deployments/` and `evidence/search/`. **Still Not run**: forced remote queue retry, deployed browser rendering of real AI cards. The limiter allowed 11 requests vs configured 10 (recorded as observed) | Resolved except remaining Not-run items listed in traceability |
| C-06 | Time Travel bookmark | Captured 2026-12-15: pre-window `00000004-00000000-00005142-6e5b33925f7d2c1411878d8e6d4c5978` (`evidence/deployments/time-travel.txt`) and final after write/restore `0000000e-00000000-00005142-1e7a670f477d4f03188a28c01bafbc78` (`evidence/deployments/time-travel-final.txt`); restore not attempted by design | Resolved |
| C-07 | `wrangler dev --remote` not attempted | Not needed while local `dev` works; the real-account checks belong to the deployment | Student (optional) |
| C-08 | Mobile viewport, slow network, screen-reader checks | Not executed | Student (optional, PDF deliverable) |

### 3.3 Threshold question: measured and approved (CHG-004)

The original default `MIN_SEMANTIC_SCORE=0.5` was judged against real Vectorize scores
on 2026-12-15 (`docs/search-evaluation.md`; `evidence/search/search-eval.txt`/`.json`;
`SEARCH_EVAL_REMOTE` pointed at our Worker). Out-of-domain `zzznomatch` cleared 0.5:
five books at `0.5149–0.5444`, also seen through the deployed semantic route
(`evidence/deployments/remote-ai-real.txt`). In the same measured run a `0.6` cutoff
would make Q6 empty while keeping every relevant expected id for Q1–Q5 (lowest relevant
score `0.6570`, book 1 in Q2). The student approved **CHG-004** on 2026-12-16: the
default is now `0.6` in `wrangler.jsonc` and `src/services/retrieval.ts`, the spec
records `0.6` and the new AC-SEM-03, and local unit/integration runs prove that scores
`0.55`/`0.59` are dropped while `0.6`/`0.657` are kept. The student redeployed the `0.6`
default on 2026-12-16 (version `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`,
`redeploy-06-status.txt`), and the remote re-check now returns `{"books":[]}` for
`zzznomatch` while Q1-Q5 keep every expected id (`redeploy-06-remote.txt`,
`evidence/search/search-eval-06.*`); the same check also executed the previously unrun
out-of-domain recommendation.

## 4. Verdict

- **Implementation converges** with the approved specs: schema `0001`→`0004` applies
  cleanly, 49 of 49 AC rows have an executed result (local and/or real-account where
  applicable), and the spot checks above match the spec text. AC-SEM-03 was added by
  CHG-004 and is covered by the local threshold tests.
- **Remaining Not-run parts are narrow and named**: `AC-EVT-03` forced remote queue
  retry (local fakes prove the committed-event and retry paths; the real Queue round-trip
  and controlled cron drain ran but did not inject a failure) and `AC-UI-07`/`AC-RAG-02`
  deployed *browser* rendering of real AI cards (the deployed APIs and D1 hydration were
  executed and matched). None is a failed AC.
- **Observed discrepancy recorded, not changed**: the simple `AI_LIMITER` configured
  `limit: 10` allowed 11 requests before `429` on both the earlier empty-index burst and
  the populated-index burst after ≥125 s idle (`remote-rate-limit-clean.txt`,
  `remote-rate-limit-populated.txt`); rejection stayed fast (12 ms populated, 48–66 ms
  empty) and no AI work ran after rejection.
- **Submission readiness** is reached in this copy: the local code, spec, tests and docs
  implement CHG-004 (`MIN_SEMANTIC_SCORE=0.6`), the student redeployed it (version
  `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`), the remote Q6/recommendation/search re-check is
  recorded, the constitution is ratified (C-02), and T408 is closed with browser + Network
  + direct-SQL evidence. CI run `49701325441` on `85506c9` is `success`; this documentation
  update commit triggers the ninth run, reported in chat. The tag decision is recorded:
  `v1.0.0` stays at `87b27f4`, and a `core-b` tag may be added on the final commit with an
  honest T338 message.
  Optional/not attempted: `wrangler dev --remote`, mobile/slow-network/screen-reader
  checks, Time Travel restore, Spec Kit re-init, forced remote retry.
