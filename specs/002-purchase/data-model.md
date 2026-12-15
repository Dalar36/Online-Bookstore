# Data Model — Purchase, Stock, Idempotency, Outbox and FTS5

Feature: `002-purchase`. Migrations: `0001_initial.sql` (unchanged) and `0002_fts.sql` (new). Database: Cloudflare D1 (SQLite).

## ERD

```mermaid
erDiagram
    CATEGORIES ||--o{ BOOKS : classifies
    CUSTOMERS  ||--o{ ORDERS : places
    ORDERS     ||--|{ ORDER_ITEMS : contains
    BOOKS      ||--o{ ORDER_ITEMS : purchased_as
    ORDERS     ||--o{ ORDER_EVENTS : emits
    BOOKS      ||--o{ BOOKS_FTS : indexed_by
```

`books_fts` is a derived index, not a normalized business table: it has no independent facts, no foreign keys and no rows that cannot be rebuilt from `books`.

## Existing authoritative tables (unchanged)

| Table | Key constraints relevant to Lab 2 |
|---|---|
| `books` | `stock INTEGER NOT NULL CHECK (typeof(stock)='integer' AND stock >= 0)`; `price_cents >= 0` |
| `customers` | `id INTEGER PRIMARY KEY`; synthetic demo rows only |
| `orders` | `request_key TEXT NOT NULL UNIQUE`; `customer_id` FK |
| `order_items` | PK `(order_id, book_id)`; `quantity > 0`; `unit_price_cents >= 0`; FKs to `orders` and `books` |
| `order_events` | `UNIQUE (order_id, event_type)`; `order_id` FK; `published_at` / `processed_at` nullable |

No column is added to these tables in Lab 2. The purchase feature reuses the constraints created in Lab 1.

## New derived table: `books_fts`

```sql
CREATE VIRTUAL TABLE books_fts USING fts5(
    title,
    author,
    content = 'books',
    content_rowid = 'id'
);
```

| Property | Value |
|---|---|
| Type | FTS5 virtual table, external content |
| Indexed columns | `title`, `author` |
| Row identity | `rowid = books.id` |
| Source of truth | `books` |
| Rebuild | `INSERT INTO books_fts(books_fts) VALUES ('rebuild')` |
| Tokenizer | default `unicode61`; exact token match, no stemming or prefix wildcard |
| Price/stock | **not stored**; every query joins `books` |

### Synchronization triggers

| Trigger | Event | Action |
|---|---|---|
| `books_fts_ai` | `AFTER INSERT ON books` | insert `new.id`, `new.title`, `new.author` |
| `books_fts_ad` | `AFTER DELETE ON books` | FTS5 `delete` command with `old.id`, `old.title`, `old.author` |
| `books_fts_au` | `AFTER UPDATE OF id, title, author ON books` | delete the old entry, insert the new one |

`stock` and `price_cents` updates do not fire `books_fts_au`; the search query reads their current values from `books`.

### FTS query semantics

| Input | Builder output | Result |
|---|---|---|
| `database design` | `"database" AND "design"` | books containing both tokens |
| `database` | `"database"` | token match; `databases` is not matched |
| `!!!` | `''` | HTTP 200 `{books: []}` without `MATCH` |
| `" OR * NEAR` | `"OR" AND "NEAR"` | literal tokens, not FTS syntax |
| `Über` | `"Über"` | Unicode letter preserved |

## Purchase transaction

One `db.batch` per new order. D1 executes the batch atomically; any statement failure rolls back all four.

| # | Statement | Purpose | Failure mode |
|---|---|---|---|
| 1 | `INSERT INTO orders (customer_id, request_key) VALUES (?, ?)` | create the order; `UNIQUE(request_key)` rejects duplicates | duplicate key or missing customer → batch rollback |
| 2 | `UPDATE books SET stock = stock - ? WHERE id = ?` | decrement inventory; `CHECK(stock >= 0)` rejects overselling | negative stock → batch rollback |
| 3 | `INSERT INTO order_items (order_id, book_id, quantity, unit_price_cents) SELECT o.id, ?, ?, (SELECT price_cents FROM books WHERE id = ?) FROM orders o WHERE o.request_key = ?` | store quantity and purchase-time price | FK or CHECK failure → rollback |
| 4 | `INSERT INTO order_events (order_id, event_type) SELECT id, 'order.created' FROM orders WHERE request_key = ?` | transactional outbox | `UNIQUE(order_id, event_type)` failure → rollback |

The `UPDATE` intentionally has no `AND stock >= ?`: an update affecting zero rows is not an SQL error and would not roll back the batch. The `CHECK` is the integrity boundary.

### Receipt

| Field | Source |
|---|---|
| `orderId` | `orders.id` |
| `bookId` | `order_items.book_id` |
| `qty` | `order_items.quantity` |
| `unitPriceCents` | `order_items.unit_price_cents` (historical) |
| `totalCents` | `qty * unitPriceCents`, computed from stored values |

`books.price_cents` is never used to build a receipt after the purchase; a later price change must not rewrite history.

## Idempotency state machine

```text
POST /api/orders (customerId, bookId, qty, requestKey)
        |
        +-- requestKey exists?
        |       +-- same customer/book/qty -> 200 + stored receipt (no write)
        |       +-- different payload      -> 409 IDEMPOTENCY_CONFLICT (no write)
        |
        +-- not found -> atomic batch
                +-- success -> 201 + receipt
                +-- failure -> rollback -> diagnose:
                        key exists?      -> 200 replay / 409 conflict
                        book exists?     -> else 404 BOOK_NOT_FOUND
                        customer exists? -> else 404 CUSTOMER_NOT_FOUND
                        stock < qty?     -> 409 INSUFFICIENT_STOCK
                        otherwise        -> 500 INTERNAL_ERROR
```

The lookup is a read, not the integrity mechanism. The `UNIQUE` constraint decides which concurrent request wins; the loser is diagnosed after rollback.

## Outbox

| Column | Lab 2 behavior |
|---|---|
| `event_type` | exactly `order.created` |
| `created_at` | default `CURRENT_TIMESTAMP` |
| `published_at` | `NULL`; publication is Lab 3 |
| `processed_at` | `NULL`; consumption is Lab 3 |

One order has exactly one `order.created` row because the insert is in the same batch and `UNIQUE(order_id, event_type)` forbids a duplicate. A committed order can therefore never lose its event; a rolled-back order leaves no event.

## Constraint matrix

| Invariant | Mechanism | Negative test |
|---|---|---|
| No negative stock | `CHECK (stock >= 0)` | `UPDATE books SET stock = -1` fails |
| No overselling | `CHECK` inside the batch | stock 0, buy 1 → 409; stock unchanged |
| No duplicate order | `UNIQUE (request_key)` | same key → 200 or 409, never a second order |
| No partial order | one `db.batch` | force a late failure → zero rows |
| No duplicate outbox event | `UNIQUE (order_id, event_type)` | second insert fails |
| Positive quantity | `CHECK (quantity > 0)` | `qty = 0` rejected before the batch |
| Valid references | foreign keys | unknown customer/book → 404, no rows |
| Integer money | `CHECK (typeof(...) = 'integer')` | float price/quantity rejected |
| One book per order | PK `(order_id, book_id)` | second item for the same order fails |

## Accepted limitations

1. **500 instead of 409 after replenishment**: the post-rollback diagnostic reads the *current* stock. If stock is replenished between the failed batch and the read, the service can return 500 `INTERNAL_ERROR`. Inventory integrity is unaffected.
2. **No recovery across page reload**: the request key lives in a React `useRef`. A reload loses it; persistent recovery needs an approved design and is out of scope.
3. **FTS5 and `wrangler d1 export`**: D1 export is not supported for databases containing virtual tables. Backups must use D1 Time Travel (remote, Lab 4) or drop `books_fts`, export, recreate and rebuild. The index is always reconstructible from `books`.
4. **Token semantics**: FTS5 matches tokens, not substrings. `database` does not match `databases`; `mode=like` remains available for substring search.
5. **No stemming/stop words**: the default tokenizer is used; English sample data defines the claimed scope.

## Test fixtures (isolated databases only)

| Fixture | Contents | Purpose |
|---|---|---|
| `sql/seed.sql` | 6 books, 3 categories, 2 customers | Lab 1 regression, FTS backfill |
| `tests/fixtures/lab2-purchase.sql` | books 101–108 with stock 5/0/3/2/1/2/1/3, books 110–129 stock 1, book 140 stock 2 | AC-ORDER, concurrency, FTS stock probe |
| `tests/fixtures/lab2-negative-control.sql` | category 1, customers 1–2, books 210–229 stock 1 | negative control A/B |
| schema for experiment A | generated at runtime by `scripts/negative-control.mjs` from `0001` with the stock `CHECK` removed; the script fails if the block is not found | experiment A only; never applied to the application database |

The fixtures are applied only to temporary databases created by the test scripts. The development database and the browser demo are not polluted.

## 3NF note

- The six business tables remain in 3NF. `order_items.unit_price_cents` is a historical fact, not a copy of the current `books.price_cents`.
- `books_fts` is a derived search index. It duplicates title/author tokens by design and is excluded from the normalization argument in the same way as any index.
- `order_events` is a queue/outbox table, not a normalized description of an order; its lifecycle columns are intentionally mutable.

## Money and NULL policy

- All money is integer cents. No floating-point storage; React divides by 100 only for display.
- `description` defaults to `''`; `published_at` and `processed_at` are nullable by design (`NULL` = not yet published/processed). All other business columns are `NOT NULL`.
