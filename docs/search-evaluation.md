# Search evaluation

Run 2026-12-15 with `npm run eval:search`. Raw output:
`evidence/search/search-eval.txt`, machine-readable rows:
`evidence/search/search-eval.json`. Vector path: **Not run** (see §5).

## 1. Method

- Isolated local D1 with the six seeded books; the script copies `src`, `public`,
  `migrations` into a temp directory, applies the migrations and seeds it, so the
  measurements never touch the development database.
- Three retrieval modes: `LIKE` (title/author substring), `FTS5` (`books_fts`,
  bm25 ordering), vector (skipped here).
- 6 fixed queries with a relevance set defined **before** the run, 5 trials each,
  30 timed requests per mode.
- Precision@3 and @5 use the fixed relevance set; recall@5 is the share of the
  relevant ids that appear anywhere in the result.

| Query | Text | Expected ids | Why |
|---|---|---|---|
| Q1 | `database` | 1, 2 | two titles contain "Database" |
| Q2 | `alex kim` | 1, 6 | author of two books |
| Q3 | `sql` | 6 | one title contains "SQL" |
| Q4 | `normalization ERD` | 2 | concept in book 2's description, not its title |
| Q5 | `beginner relational database` | 1, 2 | intent query, no literal title match |
| Q6 | `zzznomatch` | — | negative control, no relevant row exists |

## 2. Results

| Query | Mode | Result ids | Cold ms | Median ms | P@3 | P@5 | Recall@5 |
|---|---|---|---|---|---|---|---|
| Q1 `database` | LIKE | 1, 2 | 22.59 | 12.95 | 0.67 | 0.40 | 1.00 |
| Q1 `database` | FTS5 | 1, 2 | 13.01 | 11.38 | 0.67 | 0.40 | 1.00 |
| Q2 `alex kim` | LIKE | 1, 6 | 12.09 | 10.34 | 0.67 | 0.40 | 1.00 |
| Q2 `alex kim` | FTS5 | 1, 6 | 9.58 | 9.73 | 0.67 | 0.40 | 1.00 |
| Q3 `sql` | LIKE | 6 | 9.62 | 9.31 | 0.33 | 0.20 | 1.00 |
| Q3 `sql` | FTS5 | 6 | 10.46 | 8.98 | 0.33 | 0.20 | 1.00 |
| Q4 `normalization ERD` | LIKE | none | 9.24 | 9.24 | 0 | 0 | 0 |
| Q4 `normalization ERD` | FTS5 | none | 8.61 | 9.85 | 0 | 0 | 0 |
| Q5 `beginner relational database` | LIKE | none | 7.85 | 8.91 | 0 | 0 | 0 |
| Q5 `beginner relational database` | FTS5 | none | 9.87 | 9.51 | 0 | 0 | 0 |
| Q6 `zzznomatch` | LIKE | none | 10.36 | 9.96 | n/a | n/a | n/a |
| Q6 `zzznomatch` | FTS5 | none | 10.11 | 8.91 | n/a | n/a | n/a |

Overall per mode (from the same run):

| Mode | n | Median | Min | Max |
|---|---|---|---|---|
| LIKE | 30 | **9.32 ms** | 7.38 | 20.72 |
| FTS5 | 30 | **8.88 ms** | 7.03 | 11.96 |
| Vector | 0 | **Not run** | — | — |

(The per-query table above is the summary of the same run; the aggregate line
`like: n=30, median 9.32` / `fts: n=30, median 8.88` in
`evidence/search/console.txt` is what the table aggregates.)

## 3. Query plans

From `evidence/search/search-eval.txt`:

- LIKE: `SCAN books` — full table scan, expected for `%substring%`.
- FTS5: `SCAN books_fts VIRTUAL TABLE INDEX 0:M2`, then
  `SEARCH b USING INTEGER PRIMARY KEY (rowid=?)`, then
  `USE TEMP B-TREE FOR ORDER BY` — the virtual-table index does the matching and
  the base table is touched only by primary key.

## 4. Findings

1. For literal queries (Q1–Q3) both modes return the correct ids; FTS5 is slightly
   faster and much more stable (max 11.96 ms vs 20.72 ms for LIKE), because LIKE
   cannot use an index.
2. Q4 and Q5 are the honest limitation of both modes: `normalization ERD` lives in
   the description and `beginner relational database` is an intent query, so
   substring/FTS retrieval returns nothing. That is exactly the gap the vector path
   is meant to close, and it is why the semantic path exists at all.
3. Q6 confirms the negative control: an unknown token returns an empty list in both
   modes instead of an error.
4. P@3/P@5 look low only because the relevance sets are tiny (1–2 ids) while the
   cutoff is fixed at 3/5; recall is 1.00 whenever the relevant ids are found.

## 5. Not run

- **Vector mode: Not run.** The Worker is now deployed read-only
  (`https://online-bookstore-2024077.2024077-f08.workers.dev`), but its demo Vectorize
  index is empty because indexing is disabled by the read-only policy, so there are no
  vectors to rank and no scores to report. The script still requires `SEARCH_EVAL_REMOTE`
  explicitly and has no default URL: while re-running this evaluation we found the sample
  script had the previous author's deployed Worker hard-coded as a fallback, and a first
  run silently measured *that* Worker. That run was discarded, the default was removed,
  and the script prints `vector: Not run - no deployment of our own` while the variable is
  unset (see `docs/ai-error-analysis.md`, entry 1).
- Cold-start for vector, real Workers AI latency, real Vectorize scores and search-route
  429 pacing: **Not run**. The real rate limiter was measured on the deployed semantic
  route instead (`evidence/deployments/remote-rate-limit-clean.txt`).
