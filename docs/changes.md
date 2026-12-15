# Changes

| CHG ID | Date | Original requirement | Observed issue | Proposed change / AC | Approval | Regression evidence |
|---|---|---|---|---|---|---|
| CHG-001 | 2026-12-01 | FR-SEARCH-07 (400 for missing/empty/long query) | padded query silently returned nothing; whitespace-only query accepted | trim before validation; AC-SEARCH-06/06b/06c | Approved 2026-12-02 | `evidence/api/api-search-whitespace-after.txt`, `api-search-whitespace-only-400.txt`, `api-search-alex-kim.txt` |
| CHG-002 | 2026-12-08 | draft `specs/004-individual-extension/spec.md` | no way to separate compulsory textbooks from optional reading | `course_books.required`, required-only default, `?all=true`, guarded `POST` | Approved 2026-12-08 | `evidence/api/api-course-1-books.txt`, `api-course-1-books-all.txt`, `evidence/tests/lab3-db-assertions.txt` |
| CHG-003 | 2026-12-08 | FR-RAG-07 pinned a generation model | the pinned model was deprecated by Cloudflare (error `5028`), observed on the sample deployment | switch to `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, accept several response envelopes | Approved 2026-12-08 | local fakes + 4 envelope unit tests; real-model check **Not run** here |
| CHG-004 | 2026-12-09 | FR-SEM-03 default `MIN_SEMANTIC_SCORE=0.5` | sample account showed an out-of-domain query above 0.5 | raise the default to 0.6 **after** our own measurement | **Pending** — not implemented | **Not run** — vector path not measured in this copy |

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
  `priceCents`/`stock` equal the current D1 rows. **Not run here.**
- **Approval**: approved by the student on 2026-12-08.
- **Implemented**: `src/services/recommendation.ts` (`GENERATION_MODEL`,
  `extractModelOutput`, `max_tokens: 512`, `temperature: 0.2`),
  `tests/unit/recommendation.test.ts` (4 envelope tests), spec FR-RAG-07 and plan.
- **Local verification**: unit 27/27 includes the four envelope tests; the AI path itself
  returns `503 DEPENDENCY_UNAVAILABLE` locally (`evidence/api/lab3-ai-unavailable.txt`).

## CHG-004 — Semantic similarity threshold (proposed, not implemented)

- **Original requirement**: FR-SEM-03 sets `MIN_SEMANTIC_SCORE` to a default of `0.5`
  (configurable). AC-SEM-01 requires ranked existing D1 records; it does not define what
  happens when nothing is relevant.
- **Observation that motivated the draft**: on the sample account's demo index the
  negative-control query `zzznomatch` returned five books with scores 0.5149–0.5444, and
  a 0.6 threshold would have kept every relevant hit while removing those five.
- **Why it is still pending here**: our search evaluation measured LIKE and FTS5 only.
  The vector column is **Not run**: the deployment is live read-only
  (`online-bookstore-2024077.2024077-f08.workers.dev`) and its demo Vectorize index is
  empty, so there is no measured score distribution to justify a new default. Changing the
  threshold on borrowed numbers would be exactly the kind of claim this submission avoids.
- **Proposed change (to evaluate after deployment)**: raise the default
  `MIN_SEMANTIC_SCORE` to `0.6` for the demo deployment (an environment variable, no code
  constant) and record in the spec that the default is index-specific and must be
  re-calibrated when the embedding model or corpus changes.
- **Proposed ACs**: AC-SEM-03 `?q=zzznomatch` → 200 `{"books":[]}`; AC-SEM-04
  out-of-domain recommendation → explicit no-match answer without a generation call.
- **API / DB / UI impact**: none beyond the threshold value.
- **Approval**: **Pending — draft only. No spec, config or code has been changed.**
- **Evidence**: `docs/search-evaluation.md` §5, `docs/spec-convergence.md` §3.3.
