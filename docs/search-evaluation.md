# Search evaluation

Run 2026-12-15 with `npm run eval:search` and
`SEARCH_EVAL_REMOTE=https://online-bookstore-2024077.2024077-f08.workers.dev`.
Raw output: `evidence/search/search-eval.txt` (+ `console.txt`), machine-readable
rows: `evidence/search/search-eval.json` (`generatedAt` 2026-12-15T13:22:41.202Z,
`failures: 0`, `RESULT: PASS`). All three modes ran: LIKE, FTS5 and vector.

The evaluation was re-run on 2026-12-16 after the student redeployed the approved
CHG-004 `MIN_SEMANTIC_SCORE=0.6`: raw output `evidence/search/search-eval-06.txt`
(+ `console-06.txt`), rows `search-eval-06.json` (`generatedAt`
2026-12-16T02:31:34.745Z, `failures: []`, `RESULT: PASS`). The 2026-12-15 run is
kept as the historical `0.5` baseline in the files above (a copy is also in
`search-eval-05.*`); §4 below reports the `0.6` numbers, which are the current
ones.

## 1. Method

- LIKE and FTS5 ran against an isolated local D1 with the six seeded books; the
  script copies `src`, `public`, `migrations` into a temp directory, applies the
  migrations and seeds it, so those measurements never touch the development
  database or the remote D1.
- Vector ran against our own deployed Worker
  (`https://online-bookstore-2024077.2024077-f08.workers.dev`, version
  `ac1e7c9c-a67f-46bc-99b2-b2768a2a197a`, restored read-only after the write
  window) with the populated demo Vectorize index: 6 vectors, IDs `1`–`6`
  (`evidence/deployments/write-window-index.txt`,
  `restore-vectorize-info.txt`). The script calls the real
  `GET /api/books/semantic?q=…` route with `VECTOR_DELAY_MS=7000` pacing so the
  real `AI_LIMITER` (10/60 s, namespace `2024077`) is not tripped; a 429 would be
  retried after 65 s.
- Three retrieval modes: `LIKE` (title/author substring), `FTS5` (`books_fts`,
  bm25 ordering), vector (real Workers AI embedding + Vectorize query + D1
  hydration; this run used the then-default `MIN_SEMANTIC_SCORE=0.5`, CHG-004 later
  raised the default to `0.6`).
- 6 fixed queries with a relevance set defined **before** the run, 5 trials each:
  30 timed requests per mode (90 total).
- Precision@3 and @5 use the fixed relevance set; recall@5 is computed the same
  way for the returned result (for the vector mode the script reports the same
  top-5 recall for the six-query set; Q6 has no relevant ids and is `n/a`).

| Query | Text | Expected ids | Why |
|---|---|---|---|
| Q1 | `database` | 1, 2 | two titles contain "Database" |
| Q2 | `alex kim` | 1, 6 | author of two books |
| Q3 | `sql` | 6 | one title contains "SQL" |
| Q4 | `normalization ERD` | 2 | concept in book 2's description, not its title |
| Q5 | `beginner relational database` | 1, 2 | intent query, no literal title match |
| Q6 | `zzznomatch` | — | negative control, no relevant row exists |

## 2. Results

Summary table from `evidence/search/search-eval.txt` (median of 5 trials per
query/mode; cold = trial 1; warm = median of trials 2–5):

| Query | Mode | Actual IDs | Cold ms | Median ms | Warm median ms | P@3 | P@5 | Recall@5 |
|---|---|---|---|---|---|---|---|---|
| Q1 `database` | like | 1, 2 | 11.79 | 10.42 | 10.04 | 0.67 | 0.40 | 1.00 |
| Q1 `database` | fts | 1, 2 | 7.84 | 7.84 | 8.34 | 0.67 | 0.40 | 1.00 |
| Q1 `database` | vector | 1, 2, 6, 5, 3 | 642.63 | 553.15 | 533.83 | 0.67 | 0.40 | 1.00 |
| Q2 `alex kim` | like | 1, 6 | 15.15 | 8.63 | 8.34 | 0.67 | 0.40 | 1.00 |
| Q2 `alex kim` | fts | 1, 6 | 4.95 | 5.61 | 6.36 | 0.67 | 0.40 | 1.00 |
| Q2 `alex kim` | vector | 6, 1, 2, 5 | 545.30 | 545.30 | 545.28 | 0.67 | 0.40 | 1.00 |
| Q3 `sql` | like | 6 | 5.43 | 5.47 | 5.53 | 0.33 | 0.20 | 1.00 |
| Q3 `sql` | fts | 6 | 5.55 | 5.21 | 5.12 | 0.33 | 0.20 | 1.00 |
| Q3 `sql` | vector | 1, 6, 2, 5 | 549.53 | 549.53 | 523.85 | 0.33 | 0.20 | 1.00 |
| Q4 `normalization ERD` | like | none | 5.29 | 5.29 | 5.61 | 0 | 0 | 0 |
| Q4 `normalization ERD` | fts | none | 4.53 | 5.44 | 5.86 | 0 | 0 | 0 |
| Q4 `normalization ERD` | vector | 2, 1, 6, 5, 3 | 525.19 | 518.33 | 511.17 | 0.33 | 0.20 | 1.00 |
| Q5 `beginner relational database` | like | none | 6.64 | 5.82 | 5.69 | 0 | 0 | 0 |
| Q5 `beginner relational database` | fts | none | 5.63 | 5.63 | 5.57 | 0 | 0 | 0 |
| Q5 `beginner relational database` | vector | 1, 2, 6, 5, 3 | 546.35 | 538.12 | 532.95 | 0.67 | 0.40 | 1.00 |
| Q6 `zzznomatch` | like | none | 4.81 | 5.32 | 5.44 | n/a | n/a | n/a |
| Q6 `zzznomatch` | fts | none | 5.82 | 5.68 | 5.14 | n/a | n/a | n/a |
| Q6 `zzznomatch` | vector | 5, 1, 6, 2, 4 | 579.45 | 544.25 | 543.64 | n/a | n/a | n/a |

Vector scores recorded in `evidence/search/search-eval.json` for the returned
ids (Q1–Q6):

| Query | Scores (id: score) |
|---|---|
| Q1 `database` | 1: 0.7660, 2: 0.6859, 6: 0.6197, 5: 0.5342, 3: 0.5024 |
| Q2 `alex kim` | 6: 0.7220, 1: 0.6570, 2: 0.5120, 5: 0.5108 |
| Q3 `sql` | 1: 0.7446, 6: 0.7279, 2: 0.6648, 5: 0.5515 |
| Q4 `normalization ERD` | 2: 0.7259, 1: 0.5477, 6: 0.5392, 5: 0.5320, 3: 0.5010 |
| Q5 `beginner relational database` | 1: 0.8178, 2: 0.6777, 6: 0.6251, 5: 0.5969, 3: 0.5167 |
| Q6 `zzznomatch` | 5: 0.5444, 1: 0.5382, 6: 0.5289, 2: 0.5182, 4: 0.5149 |

Overall per mode (from the aggregate lines of the same run):

| Mode | n | Median | Min | Max |
|---|---|---|---|---|
| LIKE | 30 | **5.72 ms** | 4.64 | 15.15 |
| FTS5 | 30 | **5.62 ms** | 4.28 | 11.29 |
| Vector | 30 | **543.64 ms** | 455.26 | 671.89 |

## 3. Query plans

From `evidence/search/search-eval.txt`:

- LIKE: `SCAN books` — full table scan, expected for `%substring%`.
- FTS5: `SCAN books_fts VIRTUAL TABLE INDEX 0:M2`, then
  `SEARCH b USING INTEGER PRIMARY KEY (rowid=?)`, then
  `USE TEMP B-TREE FOR ORDER BY` — the virtual-table index does the matching and
  the base table is touched only by primary key.

## 4. Re-run after CHG-004 (`0.6`, 2026-12-16)

Same script, same six queries and five trials, vector target the redeployed Worker
version `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`. Only the vector rows change,
because LIKE/FTS5 run on the isolated local D1 and the threshold applies to the
vector route.

| Query | Mode | Actual IDs | Cold ms | Median ms | Warm median ms | P@3 | P@5 | Recall@5 |
|---|---|---|---|---|---|---|---|---|
| Q1 `database` | vector | 1, 2, 6 | 747.47 | 568.17 | 543.94 | 0.67 | 0.40 | 1.00 |
| Q2 `alex kim` | vector | 6, 1 | 507.74 | 521.37 | 529.30 | 0.67 | 0.40 | 1.00 |
| Q3 `sql` | vector | 1, 6, 2 | 583.66 | 530.04 | 529.43 | 0.33 | 0.20 | 1.00 |
| Q4 `normalization ERD` | vector | 2 | 561.93 | 534.65 | 531.94 | 0.33 | 0.20 | 1.00 |
| Q5 `beginner relational database` | vector | 1, 2, 6 | 525.96 | 552.99 | 555.37 | 0.67 | 0.40 | 1.00 |
| Q6 `zzznomatch` | vector | none | 429.18 | 466.92 | 468.01 | n/a | n/a | n/a |

Overall per mode in the `0.6` run:

| Mode | n | Median | Min | Max |
|---|---|---|---|---|
| LIKE | 30 | **8.03 ms** | 6.75 | 15.78 |
| FTS5 | 30 | **7.57 ms** | 6.77 | 10.33 |
| Vector | 30 | **529.03 ms** | 429.18 | 849.71 |

Every relevant expected id is still returned (Q1–Q5 recall 1.00), the extra
below-threshold candidates disappear (Q1 `5,3`, Q2 `2,5`, Q3 `5`, Q4 `1,6,5,3`,
Q5 `5,3` are gone), and Q6 is empty on all five trials. The complete lexical rows
are unchanged from §2 and are in `evidence/search/search-eval-06.txt`.

## 5. Findings

1. **Literal queries (Q1–Q3).** Both lexical modes return the expected ids; FTS5
   is slightly faster and much more stable (max 11.29 ms vs 15.15 ms for LIKE),
   because LIKE cannot use an index. The vector mode also returns every relevant
   id within the top results (Q1 `1,2`; Q2 `6,1`; Q3 `6` at rank 2), with recall
   1.00, but it returns extra candidates above the run's 0.5 threshold and costs about
   two orders of magnitude more latency.
2. **Semantic gap (Q4, Q5).** `normalization ERD` lives in book 2's description
   and `beginner relational database` has no literal title match, so LIKE and
   FTS5 return nothing. The real vector path ranks book 2 first for Q4
   (0.7259) and books 1 and 2 first for Q5 (0.8178, 0.6777) — this is the gap the
   semantic path exists to close.
3. **Negative control (Q6).** LIKE and FTS5 return empty for `zzznomatch`. The
   vector path at the run's default `MIN_SEMANTIC_SCORE=0.5` returned five
   unrelated books with scores 0.5149–0.5444 (`evidence/search/search-eval.json`;
   the same query through the deployed API in `remote-ai-real.txt` returned five
   books, 0.5149–0.5444). A threshold of `0.6` makes Q6 empty while keeping
   **every** relevant expected id for Q1–Q5 (the lowest relevant score is book 1
   for Q2 at 0.6570); extraneous above-threshold hits would remain in Q1/Q3/Q5.
   That measurement led to **CHG-004**, approved by the student on 2026-12-16:
   `0.6` is now the config, code and deployed default (Worker version
   `ecbc87c3-3346-4c4f-b0d2-44a37d976f10`); the local unit/integration suites
   prove the boundary, and the §4 re-run returns Q6 empty on 5/5 trials while
   keeping every relevant Q1–Q5 id.
4. **Precision numbers.** P@3/P@5 look low because the relevance sets are tiny
   (1–2 ids) while the cutoff is fixed at 3/5; recall is 1.00 whenever the
   relevant ids are found. Vector precision at this threshold is limited by the
   six-book corpus, not a claim about a larger corpus.
5. **Latency.** The vector median of 543.64 ms includes a real Workers AI
   embedding, Vectorize query and D1 hydration over the network, padded by the
   7 s pace between calls; it is not a load test. The lexical medians come from a
   six-row local D1 and are not scalability evidence either.
6. **Price and stock.** Search evaluation measures ranking only; the separate
   deployed AI-route check (`evidence/deployments/remote-ai-real.txt`) confirms
   the returned books' `priceCents`/`stock` match `/api/books/:id` reads from D1
   (16 checks, all `MATCH`, including book 1 stock 4 after the real order); the
   `0.6` redeploy re-check added 3/3 hydrated ids `MATCH`
   (`redeploy-06-remote.txt`).

## 6. Scope and not run

- The script requires `SEARCH_EVAL_REMOTE` explicitly and has no default URL;
  the sample script's hard-coded fallback was removed and the contaminated
  early run discarded (see `docs/ai-error-analysis.md`, entry 1). This run set
  `SEARCH_EVAL_REMOTE` to our own deployment and the log prints that URL and
  `remote health: HTTP 200 {"status":"ok","d1":1}`.
- Concurrent vector queries, large-corpus performance, a controlled long-idle
  cold-start experiment, and mobile/throttled client timings: **Not run**.
- The vector column measures the deployed Worker from this machine; it is not a
  browser measurement (deployed browser AI cards are **Not run**, see
  `docs/browser-test-report.md`).
