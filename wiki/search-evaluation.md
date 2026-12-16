# Search evaluation - LIKE, FTS5 and vector (all three measured)

Derived knowledge page. Authoritative output: `docs/search-evaluation.md`,
`evidence/search/search-eval.txt`, `evidence/search/search-eval.json`. Measured
2026-12-15 with `npm run eval:search` and
`SEARCH_EVAL_REMOTE=https://online-bookstore-2024077.2024077-f08.workers.dev`:
6 fixed queries × 5 trials × 3 methods = 90 timed requests; `generatedAt
2026-12-15T13:22:41.202Z`, `failures: 0`, `RESULT: PASS`. LIKE and FTS5 ran on an
isolated local Worker + local D1; vector ran against our own deployed Worker (restored
read-only version `ac1e7c9c-a67f-46bc-99b2-b2768a2a197a`) with the populated 6-vector
demo index, paced so the real `AI_LIMITER` was not tripped.

## Results

| Method | n | Median | Range | Answers intent? |
|---|---|---|---|---|
| LIKE | 30 | 5.72 ms | 4.64–15.15 ms | title/author substring only |
| FTS5 | 30 | 5.62 ms | 4.28–11.29 ms | title/author tokens, bm25 ranking |
| vector | 30 | 543.64 ms | 455.26–671.89 ms | real Workers AI embedding + Vectorize + D1 hydration; this run used the then-default threshold 0.5 (CHG-004 later set 0.6) |

- Q1 `database` → 1, 2 for lexical modes; vector `1,2,6,5,3` (scores 0.7660 … 0.5024).
- Q2 `alex kim` → 1, 6 for lexical modes; vector `6,1,2,5` (0.7220, 0.6570, 0.5120, 0.5108).
- Q3 `sql` → 6 for lexical modes; vector `1,6,2,5` (0.7446, 0.7279, 0.6648, 0.5515).
- Q4 `normalization ERD` → **nothing** lexically (words live in book 2's description);
  vector ranks book 2 first at `0.7259` then `1,6,5,3` — the semantic gap closed.
- Q5 `beginner relational database` → **nothing** lexically; vector ranks `1,2,6,5,3`
  with `0.8178, 0.6777, 0.6251, 0.5969, 0.5167`.
- Q6 `zzznomatch` (negative control) → **nothing** in both lexical modes; vector returns
  five unrelated books `5,1,6,2,4` at scores `0.5444, 0.5382, 0.5289, 0.5182, 0.5149`
  because the threshold is `0.5`.

Vector recall@5 is 1.00 on Q1–Q5; P@3/P@5 look low because the fixed relevance sets are
tiny (1–2 ids). Query plans: `LIKE '%…%'` is `SCAN books` (no index can help a leading
wildcard); FTS5 uses `SCAN books_fts VIRTUAL TABLE INDEX 0:M2`, a primary-key lookup into
`books`, and a temporary B-tree for the order. With six rows the absolute lexical times
are not scalability evidence.

## Re-run at `0.6` (2026-12-16)

After the student redeployed the approved CHG-004 default (version
`ecbc87c3-3346-4c4f-b0d2-44a37d976f10`), the same script produced
`evidence/search/search-eval-06.txt`/`.json` (`generatedAt
2026-12-16T02:31:34.745Z`, `failures: []`, `RESULT: PASS`): LIKE median **8.03 ms**,
FTS5 **7.57 ms**, vector **529.03 ms** (n=30 each). Vector results: Q1 `1,2,6`,
Q2 `6,1`, Q3 `1,6,2`, Q4 `2`, Q5 `1,2,6`, Q6 **empty on 5/5 trials**; Q1-Q5 recall 1.00.
The historical `0.5` run remains in `search-eval.txt`/`.json` (copy `search-eval-05.*`).

## Conclusions

1. Lexical retrieval is exact, cheap and slightly faster/more stable in FTS5. Neither
   answers Q4/Q5 — that gap is why the semantic path exists; the vector path answered
   both with the relevant book(s) at the top, at roughly two orders of magnitude more
   latency (network + embedding + Vectorize).
2. **Threshold question is measured and decided:** at the run's default
   `MIN_SEMANTIC_SCORE=0.5` the negative control returned five irrelevant books. A `0.6`
   cutoff makes Q6 empty while keeping every relevant expected id for Q1–Q5 (lowest
   relevant score is book 1 in Q2 at `0.6570`). CHG-004 was approved on 2026-12-16; the
   config, code default, spec and tests now use `0.6`, and the local boundary tests pass.
   The student redeployed it on 2026-12-16; the remote re-run above confirms Q6 empty
   on 5/5 trials and Q1-Q5 recall 1.00.
3. Prices and stock in any semantic result come from D1 after hydration, never from the
   vector index (`design-decisions.md` DD-017, DD-021); the deployed AI check confirmed
   16/16 hydrated cards matched `/api/books/:id` (`evidence/deployments/remote-ai-real.txt`).

## Related

- [[test-results-and-lessons]] — executed suite results and lessons
- [[design-decisions]] — DD-008 (LIKE), DD-012 (FTS5), DD-017 (vector + D1), DD-021 (deployed demo index)
- [[lab2-purchase]] — FTS5 implementation
- [[lab3-events-recommendation]] — semantic search and RAG implementation
