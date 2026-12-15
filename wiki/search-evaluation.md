# Search evaluation - LIKE and FTS5 (vector Not run)

Derived knowledge page. Authoritative output: `docs/search-evaluation.md`,
`evidence/search/search-eval.txt`, `evidence/search/search-eval.json`. Measured
2026-12-15 with `npm run eval:search`: 6 fixed queries × 5 trials × 2 methods =
60 timed requests. LIKE and FTS5 ran on an isolated local Worker + local D1.

## Results

| Method | Median | Range | Answers intent? |
|---|---|---|---|
| LIKE | 9.32 ms | 7.38–20.72 ms | title/author substring only |
| FTS5 | 8.88 ms | 7.03–11.96 ms | title/author tokens, bm25 ranking |
| vector | **Not run** | — | deployed demo index is empty (read-only policy) |

- Q1 `database` → 1, 2 for both methods.
- Q2 `alex kim` → 1, 6 for both.
- Q3 `sql` → 6 for both.
- Q4 `normalization ERD` → **nothing**: the words live in book 2's description, which
  neither lexical mode indexes.
- Q5 `beginner relational database` → **nothing**: an intent query with no literal match.
- Q6 `zzznomatch` (negative control) → **nothing** in both modes.

Query plans: `LIKE '%…%'` is `SCAN books` (no index can help a leading wildcard); FTS5
uses `SCAN books_fts VIRTUAL TABLE INDEX 0:M2`, a primary-key lookup into `books`, and a
temporary B-tree for the order. With six rows the absolute times are not scalability
evidence.

## Conclusions

1. Lexical retrieval is exact and cheap; FTS5 is slightly faster and much more stable.
   Neither answers Q4/Q5 — that gap is why the semantic path exists.
2. **Threshold question is open, not answered:** `MIN_SEMANTIC_SCORE=0.5` can only be
   judged with real Vectorize scores, and the vector column is Not run. No change is
   proposed before those numbers exist.
3. Prices and stock in any semantic result would come from D1 after hydration, never from
   the vector index (`design-decisions.md` DD-017, DD-021).

## Related

- [[test-results-and-lessons]] — executed suite results and lessons
- [[design-decisions]] — DD-008 (LIKE), DD-012 (FTS5), DD-017 (vector + D1)
- [[lab2-purchase]] — FTS5 implementation
- [[lab3-events-recommendation]] — semantic search and RAG implementation
