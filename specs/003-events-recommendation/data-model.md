# Data Model: Events, Sales Aggregate, Semantic Metadata and Courses

**Feature**: `003-events-recommendation`

**Status**: Draft — awaiting approval. No table below exists until its migration is actually applied.

**Authority**: `books`, `orders`, `order_items` and `order_events` remain the authoritative D1 records. `sales_daily` is a rebuildable projection. Vectorize records and model output are derived, non-authoritative data.

## 1. Relationship overview

```text
categories 1 ── * books 1 ── * order_items * ── 1 orders * ── 1 customers
                     │                              │
                     │                              └── 1 * order_events
                     │                                        │
                     │                                        └── 0..1 processed_events
                     │
                     └── * sales_daily
                     │
                     └── * course_books * ── 1 courses

Vectorize record: id = String(books.id), values = 384-float embedding (derived)
Model output:       { answer, recommendations:[{bookId, reason}] } (untrusted)
```

## 2. Migration `0003_events.sql`

```sql
PRAGMA foreign_keys = ON;

-- Inbox: one row per consumed order event. The primary key is the
-- idempotency boundary: a duplicate delivery fails here and rolls back
-- the whole consumer batch.
CREATE TABLE processed_events (
    event_id INTEGER PRIMARY KEY
        REFERENCES order_events(id),
    processed_at TEXT NOT NULL
        DEFAULT CURRENT_TIMESTAMP
);

-- Materialized day/book sales projection. Rebuildable from orders and
-- order_items; never used as the source of truth for order history.
CREATE TABLE sales_daily (
    day TEXT NOT NULL,
    book_id INTEGER NOT NULL
        REFERENCES books(id),
    qty_sold INTEGER NOT NULL
        CHECK (
            typeof(qty_sold) = 'integer'
            AND qty_sold >= 0
        ),
    PRIMARY KEY (day, book_id)
);

-- Bounded drain lookup for unpublished outbox rows.
CREATE INDEX idx_order_events_unpublished
ON order_events(published_at)
WHERE published_at IS NULL;
```

No change to `0001_initial.sql`.

## 3. Migration `0004_extension.sql`

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE courses (
    id INTEGER PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL
);

CREATE TABLE course_books (
    course_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    required INTEGER NOT NULL DEFAULT 1
        CHECK (
            typeof(required) = 'integer'
            AND required IN (0, 1)
        ),
    PRIMARY KEY (course_id, book_id),
    FOREIGN KEY (course_id)
        REFERENCES courses(id),
    FOREIGN KEY (book_id)
        REFERENCES books(id)
);

CREATE INDEX idx_course_books_book
ON course_books(book_id);
```

The junction primary key enforces "one link per course/book". `required` qualifies the link, not the book: the same book may be required in one course and optional in another.

## 4. Seed data `sql/seed-lab3.sql`

Uses `INSERT OR IGNORE` so re-running does not duplicate courses or links.

| Course | Books | Required |
|---|---|---|
| `DB301` Database Theory | 1 Database Systems, 2 Database Design | yes |
| `DB301` Database Theory | 6 Advanced SQL (stock 0) | no |
| `CS201` Application Development | 3 React Basics, 4 TypeScript Essentials | yes |
| `CS201` Application Development | 2 Database Design | yes |
| `AI401` Applied AI | 5 Introduction to AI | yes |

This demonstrates AC-EXT-01 (course 1 has three links), AC-EXT-02 (book 2 appears in courses 1 and 2), AC-EXT-04 (course 1 default returns 1,2), AC-EXT-06 (`all=true` returns 1,2,6), and a zero-stock RAG case (book 6).

## 5. Invariants

| Invariant | Enforced by |
|---|---|
| Stock never negative | Existing `books.stock CHECK (stock >= 0)` |
| One `order.created` per order | Existing `order_events UNIQUE(order_id, event_type)` |
| Event consumed at most once | `processed_events.event_id` primary key |
| Aggregate never negative | `sales_daily.qty_sold CHECK (qty_sold >= 0)` |
| One sales row per day/book | `sales_daily PRIMARY KEY (day, book_id)` |
| One link per course/book | `course_books PRIMARY KEY (course_id, book_id)` |
| `required` is only 0/1 | `course_books.required CHECK` |
| Course code unique | `courses.code UNIQUE` |
| Unknown course/book rejected | Foreign keys |
| Price/stock in API | Current `books` row, never Vectorize/model |

## 6. Outbox and inbox state transitions

```text
order committed
  └─ order_events row: published_at NULL, processed_at NULL
       ├─ send OK  → published_at = CURRENT_TIMESTAMP
       ├─ send fail → stays NULL; cron drain retries
       └─ consume:
            ├─ inbox insert + aggregate + processed_at in one batch → processed
            ├─ duplicate (inbox PK conflict) → batch rollback → acknowledged duplicate
            └─ other failure → retry; processed_at stays NULL
```

`published_at` and `processed_at` are timestamps, not booleans. `NULL` means "not yet". A crash between send and mark produces a duplicate message; the inbox makes it harmless.

## 7. Aggregate rebuild and verification

Rebuild (documented recovery path):

```sql
DELETE FROM sales_daily;

INSERT INTO sales_daily (day, book_id, qty_sold)
SELECT DATE(o.created_at), oi.book_id, SUM(oi.quantity)
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
JOIN order_events e ON e.order_id = o.id
JOIN processed_events pe ON pe.event_id = e.id
WHERE e.event_type = 'order.created'
GROUP BY DATE(o.created_at), oi.book_id;
```

Equality check used by `scripts/assert-lab3-db.mjs`:

```sql
SELECT
  d.day, d.book_id, d.qty_sold,
  a.qty_sold AS expected
FROM sales_daily d
LEFT JOIN (
  SELECT DATE(o.created_at) AS day, oi.book_id, SUM(oi.quantity) AS qty_sold
  FROM orders o
  JOIN order_items oi ON oi.order_id = o.id
  JOIN order_events e ON e.order_id = o.id
  JOIN processed_events pe ON pe.event_id = e.id
  WHERE e.event_type = 'order.created'
  GROUP BY DATE(o.created_at), oi.book_id
) a ON a.day = d.day AND a.book_id = d.book_id
WHERE a.qty_sold IS NULL OR a.qty_sold <> d.qty_sold;
```

Zero rows = aggregate matches processed committed items. The test also proves that a duplicate delivery does not double the value.

## 8. Status query

```sql
SELECT
  CASE WHEN pe.event_id IS NOT NULL THEN 'processed' ELSE 'pending' END AS status
FROM orders o
JOIN order_events e
  ON e.order_id = o.id AND e.event_type = 'order.created'
LEFT JOIN processed_events pe
  ON pe.event_id = e.id
WHERE o.id = ?
  AND o.request_key = ?;
```

No row → the route returns the same 404 as a missing order, regardless of whether the order exists with a different key.

## 9. Vector record model

| Field | Value | Notes |
|---|---|---|
| `id` | `String(books.id)` | Vectorize IDs are strings; parse with `^[1-9]\d*$` + safe integer |
| `values` | 384 floats | `@cf/baai/bge-small-en-v1.5`; verify dimension before creating an index |
| metadata | none required | Do not store price/stock as authoritative metadata |
| `score` | query-time cosine similarity | Filtered by `MIN_SEMANTIC_SCORE` (default 0.6, CHG-004) |

Lifecycle:

| D1 change | Vector operation | Read-time behavior |
|---|---|---|
| New book | Reindex (embed + upsert) | Absent until indexed |
| Title/author/description change | Reindex | Old text until reindexed |
| Price change | None | Current D1 price returned |
| Stock change | None | Current D1 stock returned |
| Book deleted | Best-effort delete, otherwise stale | Stale ID filtered by D1 hydration |

## 10. Recommendation payload

```json
{
  "answer": "string, labelled as an AI suggestion in the UI",
  "books": [
    {"id": 2, "title": "Database Design", "author": "Sarah Lee",
     "description": "...", "priceCents": 3200, "stock": 3}
  ]
}
```

`priceCents` and `stock` are copied only from a post-validation D1 read. Model output contributes only a validated `bookId` and a reason used in the prompt/answer, never commercial fields.

## 11. Fixtures

| Fixture | Purpose |
|---|---|
| `tests/fixtures/lab3-events.sql` | One committed order qty 2 with event 101; another order for publish-failure; empty aggregate/inbox tables |
| `tests/fixtures/lab3-extension.sql` | Courses/links including duplicate-attempt and empty-course cases |
| `sql/seed-lab3.sql` | Demo course catalogue for browser and integration runs |

Fixtures use explicit IDs in a dedicated range and are applied only to isolated local databases.
