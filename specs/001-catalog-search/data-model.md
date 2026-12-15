# Data Model — Six-Table Relational Core

Feature: `001-catalog-search`. Migration: `migrations/0001_initial.sql`. Database: Cloudflare D1 (SQLite).

## ERD

```mermaid
erDiagram
    CATEGORIES ||--o{ BOOKS : classifies
    CUSTOMERS  ||--o{ ORDERS : places
    ORDERS     ||--|{ ORDER_ITEMS : contains
    BOOKS      ||--o{ ORDER_ITEMS : purchased_as
    ORDERS     ||--o{ ORDER_EVENTS : emits
```

Cardinality:

- `categories` 1:N `books` — one category classifies many books; each book belongs to exactly one category.
- `customers` 1:N `orders` — one synthetic customer places many orders; each order belongs to one customer.
- `orders` M:N `books` through `order_items` — one order contains many books; one book appears in many orders.
- `orders` 1:N `order_events` — each committed order emits events; `(order_id, event_type)` is unique.

## Tables

### categories

| Column | Type | Constraints |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| name | TEXT | NOT NULL, UNIQUE |

### books

| Column | Type | Constraints |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| category_id | INTEGER | NOT NULL, FK → `categories(id)` |
| title | TEXT | NOT NULL |
| author | TEXT | NOT NULL |
| description | TEXT | NOT NULL, DEFAULT `''` |
| price_cents | INTEGER | NOT NULL, CHECK `typeof(price_cents)='integer' AND price_cents >= 0` |
| stock | INTEGER | NOT NULL, DEFAULT 0, CHECK `typeof(stock)='integer' AND stock >= 0` |

### customers

| Column | Type | Constraints |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| demo_identifier | TEXT | NOT NULL, UNIQUE |

### orders

| Column | Type | Constraints |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| customer_id | INTEGER | NOT NULL, FK → `customers(id)` |
| request_key | TEXT | NOT NULL, UNIQUE (idempotency key for Lab 2) |
| created_at | TEXT | NOT NULL, DEFAULT `CURRENT_TIMESTAMP` |

### order_items

| Column | Type | Constraints |
|---|---|---|
| order_id | INTEGER | NOT NULL, FK → `orders(id)` |
| book_id | INTEGER | NOT NULL, FK → `books(id)` |
| quantity | INTEGER | NOT NULL, CHECK `typeof(quantity)='integer' AND quantity > 0` |
| unit_price_cents | INTEGER | NOT NULL, CHECK `typeof(unit_price_cents)='integer' AND unit_price_cents >= 0` |
| — | — | PRIMARY KEY (`order_id`, `book_id`) |

### order_events

| Column | Type | Constraints |
|---|---|---|
| id | INTEGER | PRIMARY KEY |
| order_id | INTEGER | NOT NULL, FK → `orders(id)` |
| event_type | TEXT | NOT NULL |
| created_at | TEXT | NOT NULL, DEFAULT `CURRENT_TIMESTAMP` |
| published_at | TEXT | NULL until published |
| processed_at | TEXT | NULL until processed |
| — | — | UNIQUE (`order_id`, `event_type`) |

### Indexes

| Index | Columns | Reason |
|---|---|---|
| `idx_books_category` | `books(category_id)` | category filtering and the category JOIN |
| `idx_orders_customer` | `orders(customer_id)` | order history per customer |
| `idx_order_items_book` | `order_items(book_id)` | which orders contain a book |

`books.title` and `books.author` are deliberately **not** indexed for substring search: a leading-wildcard `LIKE '%…%'` cannot use a B-tree index effectively. Session 2 introduces FTS5; Lab 1 only records the query plan.

## Normalization argument (3NF)

- **1NF**: every column holds one atomic value. No comma-separated book IDs, no repeating groups.
- **2NF**: the only composite key is `order_items(order_id, book_id)`. `quantity` and `unit_price_cents` depend on the whole key, not on a part of it.
- **3NF**: no non-key attribute determines another non-key attribute. Category names live only in `categories`; book titles and authors live only in `books`; an order's customer is referenced by `customer_id`, not by copying customer data into `orders`.
- **Historical price**: `order_items.unit_price_cents` is a purchase-time fact. It is intentionally not derived from `books.price_cents`, so changing the catalog price cannot rewrite the past. This is not a 3NF violation because it is a different attribute (historical fact vs current price), not a copy of the same fact.
- **Materialized projections**: none in Lab 1. `sales_daily` in Lab 3 must be documented as a rebuildable projection.

## NULL policy

`description` defaults to the empty string rather than NULL to keep API types non-nullable. `published_at` and `processed_at` are nullable **by design**: NULL means "not yet published/processed". All other business columns are `NOT NULL`.

## Money

All amounts are integer cents (`price_cents`, `unit_price_cents`). No floating-point storage. The API exposes `priceCents`; React divides by 100 only for display.

## Seed data (informative)

`sql/seed.sql` inserts 3 categories and 6 synthetic books: Database Systems (3900, 5), Database Design (3200, 3), React Basics (2900, 8), TypeScript Essentials (3500, 7), Introduction to AI (4500, 4), Advanced SQL (4200, 0), plus two demo customers. `Advanced SQL` has `stock = 0` to demonstrate the sold-out state.
