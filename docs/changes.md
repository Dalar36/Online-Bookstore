# Changes

| CHG ID | Date | Original requirement | Observed issue | Proposed change / AC | Approval | Regression evidence |
|---|---|---|---|---|---|---|
| CHG-001 | 2026-12-01 | FR-SEARCH-07 (400 for missing/empty/long query) | padded query silently returned nothing; whitespace-only query accepted | trim before validation; AC-SEARCH-06/06b/06c | Approved 2026-12-02 | `evidence/api/api-search-whitespace-after.txt`, `api-search-whitespace-only-400.txt`, `api-search-alex-kim.txt` |
| CHG-002 | 2026-12-08 | draft `specs/004-individual-extension/spec.md` | no way to separate compulsory textbooks from optional reading | `course_books.required`, required-only default, `?all=true`, guarded `POST` | Approved 2026-12-08 | `evidence/api/api-course-1-books.txt`, `api-course-1-books-all.txt`, `evidence/tests/lab3-db-assertions.txt` |
| CHG-003 | 2026-12-08 | FR-RAG-07 pinned a generation model | the pinned model was deprecated by Cloudflare (error `5028`), observed on the sample deployment | switch to `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, accept several response envelopes | Approved 2026-12-08 | local fakes + 4 envelope unit tests; real deployed generation check 2026-12-15: `200` in 2439 ms, non-empty answer, book 1 D1 price/stock matched (`evidence/deployments/remote-ai-real.txt`) |
| CHG-004 | 2026-12-09 | FR-SEM-03 default `MIN_SEMANTIC_SCORE=0.5` | sample account showed an out-of-domain query above 0.5; our own deployed measurement confirms `zzznomatch` clears 0.5 (scores 0.5149–0.5444) | raise the default to 0.6 and add AC-SEM-03 | Approved 2026-12-16 | Implemented locally (`wrangler.jsonc`, `DEFAULT_MIN_SCORE`, unit/integration thresholds); measured basis `evidence/search/search-eval.json`, `evidence/deployments/remote-ai-real.txt`; a 0.6 cutoff removes Q6 while keeping every relevant expected id for Q1–Q5 |

## CHG-001 — Trim surrounding whitespace in keyword search

- **Original requirement**: FR-SEARCH-07 rejects a missing, empty or over-100-character
  query with HTTP 400 `INVALID_INPUT`. Surrounding whitespace was deliberately left
  unspecified so the change exercise could observe real behaviour.
- **Observed behaviour before the change** (sample baseline, kept only as history): a
  padded query returned `{"books":[]}` and `"  "` was accepted as a search. The pattern
  received the literal spaces, so a valid keyword typed with a stray space found nothing.
- **Proposed change**: trim leading and trailing whitespace before validation and before
  building the `LIKE` pattern; apply the 1–100 character rule to the trimmed value;
  keep internal spaces (`alex kim`).
- **Proposed requirement**: `FR-SEARCH-06` — surrounding whitespace is ignored; a query
  that becomes empty after trimming is rejected with 400 `INVALID_INPUT`.
- **Acceptance criteria**:

  | AC ID | Input / action | Expected result |
  |---|---|---|
  | AC-SEARCH-06 | `q=%20%20database%20%20` | same body as `q=database` |
  | AC-SEARCH-06b | `q=%20%20` | 400 `INVALID_INPUT` |
  | AC-SEARCH-06c | `q=alex%20kim` | returns books 1 and 6 |

- **Approval**: approved by the student on 2026-12-02.
- **Implemented**: `src/routes/catalog.ts` trims before validation and before building
  the pattern; `FR-SEARCH-06` and the three ACs were added to
  `specs/001-catalog-search/spec.md`; three integration tests added.
- **Verified here (2026-12-15)**:

  | Request | Result | Evidence |
  |---|---|---|
  | `q=%20%20database%20%20` | 200, ids `[1,2]` (same as `q=database`) | `evidence/api/api-search-whitespace-after.txt` |
  | `q=%20%20` | 400 `INVALID_INPUT` | `evidence/api/api-search-whitespace-only-400.txt` |
  | `q=alex%20kim` | 200, ids `[1,6]` | `evidence/api/api-search-alex-kim.txt` |

## CHG-002 — Required textbooks by default, optional books behind `?all=true`

- **Original requirement**: draft `specs/004-individual-extension/spec.md` —
  `GET /api/courses/:id/books` returns every linked textbook and `course_books` carries
  only `(course_id, book_id)`.
- **Issue**: a reading list must distinguish compulsory textbooks from optional
  background reading; with one membership table and no flag a student cannot tell them
  apart. Linking was also unspecified: an unguarded write path would modify data without
  approval or validation.
- **Proposed change**:
  1. add `course_books.required INTEGER NOT NULL DEFAULT 1 CHECK (required IN (0,1))`;
  2. `GET /api/courses/:id/books` returns required links only; `?all=true` returns every
     linked book; any other `all` value is 400 `INVALID_INPUT`;
  3. add `POST /api/courses/:id/books` (write-guarded, parameterized), 201 on a new link,
     409 `DUPLICATE_LINK` on the composite-key conflict, 404 `COURSE_NOT_FOUND` /
     `BOOK_NOT_FOUND` as applicable;
  4. React shows a "Show all textbooks" checkbox that sends `?all=true`.
- **Acceptance criteria**: AC-EXT-06 — `[1,2]` by default, `[1,2,6]` with `?all=true`,
  400 for `?all=yes`.

  | Request | Result here | Evidence |
  |---|---|---|
  | `GET /api/courses/1/books` | 200, required `[1,2]` | `evidence/api/api-course-1-books.txt` |
  | `GET /api/courses/1/books?all=true` | 200, all `[1,2,6]` | `evidence/api/api-course-1-books-all.txt` |
  | `POST /api/courses/1/books` with writes off | 403 `WRITES_DISABLED` | `evidence/tests/integration.txt` (phase A) |
  | duplicate link | 409 `DUPLICATE_LINK` | `evidence/api/lab3-api-check.txt` |
  | `GET /api/courses/99999/books` | 404 `COURSE_NOT_FOUND` | `evidence/api/api-course-99999-404.txt` |

- **Approval**: approved by the student on 2026-12-08; AC-EXT-06 added before
  implementation.
- **Implemented**: `migrations/0004_extension.sql`, `src/services/courses.ts`,
  `src/routes/courses.ts`, `client/components/ExtensionPanel.tsx`.

## CHG-003 — Generation model replaced after the Workers AI deprecation

- **Original requirement**: `FR-RAG-07` and the plan pinned generation to
  `@cf/meta/llama-3.1-8b-instruct`.
- **Issue**: on the **sample** deployment the real call failed with 503 and
  `wrangler tail` showed `5028 … deprecated on 2026-05-30`. The application code was
  correct; the pinned model no longer exists. We carry the same replacement, but the
  deprecation has not been reproduced on our own account — that requires our deployment.
- **Proposed change**: generation model becomes
  `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, the same Meta instruct family with the same
  `messages` → `response` contract. The prompt, defensive parsing, `MIN_SEMANTIC_SCORE`
  and the D1-only price/stock rule are unchanged. No new dependency or binding.
- **Acceptance criteria**: AC-RAG-01..03 keep their meaning; the real-account run must
  produce a non-empty `answer` whose `bookId` values belong to the retrieved set and whose
  `priceCents`/`stock` equal the current D1 rows.
- **Approval**: approved by the student on 2026-12-08.
- **Implemented**: `src/services/recommendation.ts` (`GENERATION_MODEL`,
  `extractModelOutput`, `max_tokens: 512`, `temperature: 0.2`),
  `tests/unit/recommendation.test.ts` (4 envelope tests), spec FR-RAG-07 and plan.
- **Local verification**: unit 28/28 now includes the four envelope tests (the suite had
  27 tests when this change landed); the AI path itself
  returns `503 DEPENDENCY_UNAVAILABLE` locally (`evidence/api/lab3-ai-unavailable.txt`).
- **Real-account verification (2026-12-15, populated demo index, restored read-only
  deployment `ac1e7c9c-a67f-46bc-99b2-b2768a2a197a`)**: `POST /api/recommendations` with
  `{"question":"Which book is best for a beginner in relational databases?"}` returned
  `200` in 2439 ms: `answer` `"For a beginner in relational databases, an introductory
  book is recommended."`, `books` = one entry, book 1 (`priceCents 3900`, `stock 4`).
  `/api/books/1` re-read from D1 reported `priceCents 3900`, `stock 4` → `MATCH`
  (`evidence/deployments/remote-ai-real.txt`). The call reached the replacement model and
  returned normally, so the deprecated-model failure did not occur on our account; the
  `5028` incident itself was only observed on the sample account.
- **Executed on the redeployed Worker**: after the student redeployed `0.6` (version
  `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`), the out-of-domain question
  `How do I bake sourdough bread at home?` returned
  `200 {"answer":"No relevant verified books found.","books":[]}`
  (`evidence/deployments/redeploy-06-remote.txt`).

## CHG-004 — Semantic similarity threshold (approved 2026-12-16)

- **Original requirement**: FR-SEM-03 set `MIN_SEMANTIC_SCORE` to a default of `0.5`
  (configurable). AC-SEM-01 requires ranked existing D1 records; it does not define what
  happens when nothing is relevant.
- **Observation that motivated the change**: on the sample account's demo index the
  negative-control query `zzznomatch` returned five books with scores 0.5149–0.5444, and
  a 0.6 threshold would have kept every relevant hit while removing those five.
- **Our own measurement (2026-12-15, populated demo index, real Workers AI + Vectorize)**:
  the full search evaluation ran with `SEARCH_EVAL_REMOTE` pointing at our Worker; the
  negative-control query `zzznomatch` returned five books with scores `0.5149–0.5444`
  (`evidence/search/search-eval.json`), and the deployed API's semantic Q6 check returned
  the same five books with `0.5149–0.5444` (`evidence/deployments/remote-ai-real.txt`).
  In the same measured run, a `0.6` cutoff would have made Q6 empty while keeping every
  relevant expected id for Q1–Q5: the lowest relevant score is book 1 for Q2 at `0.6570`
  (Q1 `1:0.7660`, Q2 `6:0.7220`/`1:0.6570`, Q3 `6:0.7279` at rank 2, Q4 `2:0.7259`,
  Q5 `1:0.8178`/`2:0.6777`). Extraneous above-threshold hits in Q1/Q3/Q5 would remain.
  The complete score table and the LIKE/FTS5/vector medians (`5.72 / 5.62 / 543.64 ms`,
  n=30 each, 0 failures) are in `docs/search-evaluation.md`.
- **Decision (2026-12-16)**: the student approved raising the default to `0.6`. The
  change is implemented in `wrangler.jsonc` (`MIN_SEMANTIC_SCORE`) and
  `src/services/retrieval.ts` (`DEFAULT_MIN_SCORE`, used only when the env value is
  missing or invalid), with the spec default updated to `0.6` and a new AC-SEM-03.
- **Implemented change**: `MIN_SEMANTIC_SCORE=0.6`; malformed/absent env values fall back
  to `0.6`; a negative-control semantic query returns `200 {"books":[]}` at the new
  default. The value is index-specific and must be re-calibrated when the embedding model
  or corpus changes.
- **Implemented ACs**: AC-SEM-03 `?q=zzznomatch` → 200 `{"books":[]}`; the existing
  AC-RAG-03 already covers the out-of-domain recommendation no-match without generation.
- **API / DB / UI impact**: none beyond the threshold value.
- **Approval**: **Approved by the student on 2026-12-16.**
- **Evidence**: local unit/integration suites (threshold boundary, 0.55/0.59 dropped,
  0.6/0.657 kept), `docs/search-evaluation.md` §§2–4, `evidence/search/search-eval.json`,
  `evidence/search/search-eval-06.json`, `evidence/deployments/remote-ai-real.txt`,
  `evidence/deployments/redeploy-06-remote.txt`, `docs/spec-convergence.md` §3.3; the
  remote re-check on the redeployed Worker (`ecbc87c3…`) confirms Q6 empty on 5/5 trials.
