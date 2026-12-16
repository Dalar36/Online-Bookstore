# Lab 2 - atomic purchase and full-text search (source note)

Derived page. Authoritative outputs live in `evidence/tests/`, `evidence/api/`,
`evidence/sql/`, `evidence/browser/` and `docs/negative-control-report.md`;
requirements live in `specs/002-purchase/spec.md`.

## Approved scope

- `mode=like` remains the default search path (Lab 1 behaviour unchanged); `mode=fts` is
  opt-in.
- The UI has a `SQL (substring)` / `Full-text (FTS5)` selector and sends the chosen mode
  to the Worker.
- `POST /api/orders` performs one atomic purchase and returns the server receipt; the
  client displays only server values.
- Concurrency evidence is 20 independent trials, one book with `stock=1` per trial.
- The negative control is a test-only fault exercise (A: no CHECK and no batch;
  B: CHECK restored, still no batch; C: the real endpoint).

## Schema (`migrations/0002_fts.sql`)

- `books_fts` is an FTS5 external-content table over `books.title` and `books.author`; it
  stores no duplicate price/stock, so reads join `books` for current values.
- Triggers `books_fts_ai`, `books_fts_ad`, `books_fts_au` keep the index in sync; the
  trigger body uses `delete` with the old row values.
- A `rebuild` backfill indexes pre-existing rows. `0001_initial.sql` was not edited; its
  `CHECK (stock >= 0)`, `orders.request_key UNIQUE` and
  `order_events UNIQUE(order_id, event_type)` are the integrity mechanisms used by Lab 2.
- FTS5 tables are not supported by `wrangler d1 export`; recovery is a rebuild from
  `books` (and Time Travel for Lab 4).

## Worker

- `src/services/search.ts` tokenizes `[\p{L}\p{N}]+`, quotes every token, joins with
  `AND`, binds the expression to `MATCH` and orders by `bm25(books_fts), b.id`; an empty
  token list returns `{books:[]}` without running `MATCH`. All `books` columns are
  qualified `b.`.
- `src/routes/orders.ts` checks `WRITES_ENABLED === 'true'` before parsing the body,
  validates a JSON object with positive safe integers and a 1–128 character request key.
- `src/services/purchase.ts` runs one `db.batch`: insert `orders` → decrement
  `books.stock` (no `AND stock >= ?`, so `CHECK (stock >= 0)` is the guard) → insert
  `order_items` with `price_cents` from a subquery → insert the `order.created` outbox
  row.
- A failed batch is diagnosed by parameterized post-rollback reads in a fixed order:
  request key → book → customer → `stock < qty` → 500. D1 error text is never parsed.
- Errors use `{error:{code,message}}`: `INVALID_INPUT`, `BOOK_NOT_FOUND`,
  `CUSTOMER_NOT_FOUND`, `INSUFFICIENT_STOCK`, `IDEMPOTENCY_CONFLICT`, `WRITES_DISABLED`.
- Accepted limitation: if stock is replenished between a failed batch and the diagnosis
  reads, the request returns 500 instead of 409.

## React

`PurchaseForm` keeps the request key and payload across retries, so an uncertain 500 is
retried with the same key and cannot duplicate the order. `OrderReceipt` renders the
server `orderId`, `bookId`, `qty`, `unitPriceCents`, `totalCents`. `App` refreshes the
catalog and detail after a purchase and keeps the receipt visible (the detail panel is
not unmounted).

## Actual results (2026-12-15)

| Check | Result | Evidence |
|---|---|---|
| Typecheck | exit 0 (src, client, tests) | `evidence/setup/typecheck.txt` |
| Build | `app.js` 202.9 kb | `evidence/setup/build.txt` |
| Unit | 28/28 (6 files) | `evidence/tests/unit.txt` |
| UI | 25/25 (4 files) | `evidence/tests/ui.txt` |
| FTS5 | 12 checks PASS: backfill, insert, rename, delete, stock-only update, rebuild, no stemming | `evidence/tests/lab2-fts.txt` |
| Integration | phase A 22/22 (`WRITES_ENABLED=false`), phase B 45/45 (`true`) | `evidence/tests/integration.txt` |
| D1 assertions | 112 PASS / 0 FAIL over 82 recorded outcomes | `evidence/tests/lab2-db-assertions.txt` |
| Concurrency | 20 committed, 20 rejected, 20 replays, 20 books sold out, 0 negative | `evidence/tests/lab2-concurrency.txt`, `.json` |
| Negative control | A 20/20 oversell, B 0/20 negative but 20/20 orphan orders, C 20/20 safe | `evidence/tests/lab2-negative-control.json` |
| Direct HTTP | `npm run api:check` 29 PASS | `evidence/api/lab2-orders.txt` |
| Browser | FTS search, purchase order #1 ($39.00), stock 5→4, sold-out 409 alert | `evidence/browser/order-pending.jpeg`, `sold-out-error.jpeg`, `network-local.txt` |

Direct D1 proof after the browser journey: order #1 (book 1, qty 1, 3900) with one
`order.created` row, stock 5 → 4, book 6 stays 0
(`evidence/browser/lab3-browser-db.txt`).

## Review answer

Which SQL constraint prevents two people from purchasing the last copy?
`CHECK (stock >= 0)` on `books.stock`. The unbatched unsafe variant cannot oversell once
that CHECK exists, but it can still leave an orphan order row; the single `db.batch` is
what prevents the partial write.

## Links
- [[test-results-and-lessons]]
- [[design-decisions]]
- [[log]]
- [[lab1-catalog-search]]
