# Lab 1 - catalog and keyword search (source note)

Derived page. Authoritative outputs live in `evidence/tests/`, `evidence/api/`,
`evidence/sql/` and `evidence/browser/`; the requirement is
`specs/001-catalog-search/spec.md`.

## Schema (`migrations/0001_initial.sql`, never edited)

Six tables: `categories`, `books`, `customers`, `orders`, `order_items`,
`order_events`.

- `books.category_id → categories(id)`; `price_cents` and `stock` are
  `INTEGER NOT NULL` with `typeof(...)='integer'` and `>= 0` CHECKs.
- `order_items` is the M:N junction `(orders, books)` with `quantity > 0` and immutable
  `unit_price_cents`.
- `order_events` has `UNIQUE (order_id, event_type)`; nullable `published_at` /
  `processed_at` encode outbox state.
- Indexes: `idx_books_category`, `idx_orders_customer`, `idx_order_items_book`.

## API (`src/routes/catalog.ts`)

| Endpoint | Behaviour |
|---|---|
| `GET /api/categories` | `{categories:[{id,name}]}` ordered by id |
| `GET /api/books` | `{books:[Book]}` ordered by id, real price/stock |
| `GET /api/books/:id` | `Book`; 404 `BOOK_NOT_FOUND`; 400 `INVALID_INPUT` |
| `GET /api/books/search?q=` | parameterized `LIKE` on title/author, `%`/`_`/`!` escaped, `LIMIT 10`; 400 `INVALID_INPUT` for missing/empty/>100 chars |

Search text is never interpolated; the pattern is bound twice. `EXPLAIN QUERY PLAN`
confirms `SCAN books` for the leading-wildcard `LIKE`, which is expected and is why
Session 2 introduces FTS5.

## React (`client/`)

`App` owns catalog/search mode and selection; `KeywordSearch` submits to the Worker (no
client-side filtering); `BookCatalog`/`BookCard` render the API result; `BookDetail`
fetches by id with `AbortController` and has its own loading/error states. A failed
request clears the list so stale results are never shown as current.

## Actual results (2026-12-15)

- Typecheck 0 errors; build 202.9 kb; unit 28/28; UI 25/25; integration 22/22 + 45/45 +
  38/38.
- Schema: `0001`–`0004` applied; all foreign keys resolve (`evidence/sql/schema.txt`).
- Search: `database` → ids `[1,2]` in both `like` and `fts`; `DATABASE` → identical body;
  `unknownxyz` → `{"books":[]}`; missing/long/whitespace-only → 400.
- Browser: 6 D1 books (book 6 sold out), FTS search → 2 cards, detail shows `$39.00` /
  `In stock: 5` (before the demo purchase).

## Change control

CHG-001 (trim surrounding whitespace) was approved and implemented: `"  database  "`
now equals `database`, `"  "` returns 400 `INVALID_INPUT`, `"alex kim"` keeps its
internal space. Record: `docs/changes.md`; evidence:
`evidence/api/api-search-whitespace-after.txt`, `api-search-whitespace-only-400.txt`,
`api-search-alex-kim.txt`.

## Links
- [[test-results-and-lessons]]
- [[design-decisions]]
- [[log]]
