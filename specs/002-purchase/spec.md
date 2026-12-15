# Feature Specification: Atomic Purchase and Full-Text Search

**Feature Branch**: `feature/002-purchase`

**Created**: 2026-12-03

**Status**: Approved 2026-12-03.

**Input**: Lab 2 / Session 2 (Core A): FTS5 search, atomic purchase with Cloudflare D1 batch, stock integrity, idempotency by request key, transactional outbox, write guard, structured errors, React `PurchaseForm` / `OrderReceipt`, 20-trial concurrency evidence and negative controls. Approved constitution: `.specify/memory/constitution.md`. Approved predecessor: `specs/001-catalog-search/spec.md` (CHG-001 applied 2026-12-02).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Purchase a book and receive a real receipt (Priority: P1)

A customer selects a book, enters a quantity, and completes a simulated purchase. The Worker validates the request, D1 atomically creates the order, reduces stock, stores the purchase-time price, records the outbox event, and the browser shows the receipt and the refreshed inventory.

**Why this priority**: This is the Core A outcome; without a committed, atomic purchase the application is still a read-only catalog.

**Independent Test**: With a fresh local fixture (`books.id = 1`, `stock = 5`, `price_cents = 3000`, customer `1`), `POST /api/orders` with `qty = 2` returns `201`; direct SQL shows stock `3`, one order, one order item at `3000`, and one `order.created` event.

**Acceptance Scenarios**:

1. **Given** stock 5, **When** customer 1 buys 1 copy of book 1, **Then** HTTP 201 with a receipt and stock becomes 4.
2. **Given** a successful purchase, **When** the browser renders, **Then** the receipt shows the server values and the catalog is re-read from D1.
3. **Given** a client-supplied price different from D1, **When** the purchase is submitted, **Then** the stored `unit_price_cents` equals `books.price_cents` at purchase time, not the client value.

---

### User Story 2 - Retry safely without duplicate orders (Priority: P1)

A customer whose network failed can retry the same purchase. The browser reuses the original request key and payload, so the Worker returns the already committed receipt instead of creating a second order. Reusing the key for a different purchase is rejected.

**Why this priority**: A successful HTTP response does not prove that the browser received it; duplicate orders are a data-integrity failure.

**Independent Test**: Send the same body twice. Both responses contain the same `orderId`, the second is HTTP 200, and direct SQL still shows one order and one stock decrement. Change `qty` while keeping the key: HTTP 409 `IDEMPOTENCY_CONFLICT`.

**Acceptance Scenarios**:

1. **Given** a committed order with key `K`, **When** the same key and payload are sent again, **Then** HTTP 200 with the identical stored receipt and no new rows.
2. **Given** a committed order with key `K`, **When** the same key is sent with another book or quantity, **Then** HTTP 409 `IDEMPOTENCY_CONFLICT` and no mutation.
3. **Given** an ambiguous failure (network error or HTTP 500), **When** the customer retries, **Then** the browser reuses the exact key and payload.

---

### User Story 3 - Handle sold-out and invalid purchases (Priority: P1)

A customer attempting to buy more copies than exist receives a clear sold-out response, sees the current stock, and no partial data is written. Invalid customers, books, quantities or request keys are rejected before any mutation.

**Why this priority**: Inventory must never become negative and a rejected purchase must leave no trace.

**Independent Test**: Set `stock = 0` and buy 1 → HTTP 409 `INSUFFICIENT_STOCK`; SQL counts for orders, order items and events remain unchanged. Buy `qty = 0` or use customer `99999` → HTTP 400/404 with no mutation.

**Acceptance Scenarios**:

1. **Given** stock 0, **When** a purchase is attempted, **Then** HTTP 409 `INSUFFICIENT_STOCK`, stock stays 0 and no order/item/event is created.
2. **Given** `qty > stock`, **When** a purchase is attempted, **Then** HTTP 409 and no partial rows remain.
3. **Given** an unknown book or customer, **When** a purchase is attempted, **Then** HTTP 404 `BOOK_NOT_FOUND` / `CUSTOMER_NOT_FOUND` and no mutation.
4. **Given** `WRITES_ENABLED != "true"`, **When** any purchase is attempted, **Then** HTTP 403 `WRITES_DISABLED` and no mutation.

---

### User Story 4 - Search with FTS5 without breaking LIKE search (Priority: P2)

A customer can switch between the existing substring SQL search and a token-based full-text search. The FTS5 index is kept in sync by triggers, and prices and stock still come from the authoritative `books` table.

**Why this priority**: FTS5 is the Session 2 database feature, but it must not silently change the already approved search contract.

**Independent Test**: `GET /api/books/search?q=database` keeps the Lab 1 result; `...&mode=fts` returns the same seeded book via `MATCH`; after inserting, renaming and deleting a test book, the FTS results follow; changing only stock changes the returned stock without touching the index.

**Acceptance Scenarios**:

1. **Given** the seeded database, **When** the customer searches `database` in both modes, **Then** both return the expected book IDs and the FTS mode uses `books_fts MATCH`.
2. **Given** a newly inserted book, **When** it is searched in FTS mode, **Then** it is found without manual reindexing.
3. **Given** a renamed book, **When** the old token is searched, **Then** it no longer matches; the new token does.
4. **Given** a deleted book, **When** it is searched, **Then** it does not appear.
5. **Given** an unsupported `mode`, **When** search is requested, **Then** HTTP 400 `INVALID_INPUT`.
6. **Given** the UI mode selector, **When** the customer switches modes, **Then** the Worker receives the selected mode and the rendered IDs equal direct SQL for that mode.

---

### Edge Cases

- `qty` is `0`, negative, fractional, `NaN`, `Infinity` or outside the safe-integer range → HTTP 400 `INVALID_INPUT`, no mutation.
- `customerId` or `bookId` is not a positive safe integer → HTTP 400 `INVALID_INPUT`, no mutation.
- `requestKey` is missing, not a string, empty, longer than 128 characters, or has leading/trailing whitespace → HTTP 400 `INVALID_INPUT`.
- Body is malformed JSON, `null`, an array or a non-object → HTTP 400 `INVALID_INPUT`.
- `requestKey` already exists with a different payload → HTTP 409 `IDEMPOTENCY_CONFLICT`.
- Two requests with the same key race: the `UNIQUE` constraint rejects one batch; the post-rollback lookup returns the committed matching receipt (200) or a conflict (409).
- The last copy is bought concurrently by two customers: exactly one 201, one 409, final stock 0, one order/item/event.
- Stock is replenished between a failed batch and the diagnostic read: the response may be HTTP 500 instead of 409. Accepted limitation; the constraint still prevented overselling.
- The page is reloaded while a purchase outcome is unknown: the in-memory request key is lost. Accepted limitation; blind resubmission with a new key is forbidden by the UI, and persistent recovery is a separate future feature.
- A database failure inside the batch → whole batch rolls back; no order, item or event remains.
- FTS query contains only punctuation → HTTP 200 with `{"books":[]}` (no tokens to match).
- FTS query contains FTS syntax characters (`"`, `*`, `OR`, `NEAR`, `^`) → treated as literal text by tokenization, never as FTS syntax.
- `q` missing, empty or longer than 100 characters after trimming → HTTP 400 `INVALID_INPUT` in both modes (CHG-001 preserved).
- A book's price or stock changes → FTS results still return the current D1 values.
- An order contains exactly one book type; the composite primary key `(order_id, book_id)` enforces this.

## Requirements *(mandatory)*

### Functional Requirements — Purchase API

- **FR-ORDER-01**: The system MUST expose `POST /api/orders` accepting `{"customerId":number,"bookId":number,"qty":number,"requestKey":string}` and returning HTTP 201 with `{"orderId","bookId","qty","unitPriceCents","totalCents"}` for a new order, and HTTP 200 with the same stored receipt for an idempotent replay.
- **FR-ORDER-02**: The write guard MUST run before body parsing, validation or database access. If `WRITES_ENABLED !== "true"`, the response MUST be HTTP 403 `WRITES_DISABLED` with no D1 mutation.
- **FR-ORDER-03**: `customerId`, `bookId` and `qty` MUST be positive safe integers; `requestKey` MUST be a string of 1–128 characters with no leading or trailing whitespace; malformed JSON, arrays and non-objects MUST be rejected with HTTP 400 `INVALID_INPUT` before any write.
- **FR-ORDER-04**: Idempotency MUST be enforced by `orders.request_key UNIQUE`. Before writing, the service MUST look up the key: same customer, book and quantity → HTTP 200 with the stored receipt; different payload → HTTP 409 `IDEMPOTENCY_CONFLICT`.
- **FR-ORDER-05**: A new purchase MUST execute as one atomic D1 batch containing, in order: (1) `INSERT INTO orders`, (2) `UPDATE books SET stock = stock - ? WHERE id = ?`, (3) `INSERT INTO order_items` with `unit_price_cents` selected from `books.price_cents`, (4) `INSERT INTO order_events` with `event_type = 'order.created'`. Any failure MUST roll back the whole batch.
- **FR-ORDER-06**: Stock MUST never become negative. The `CHECK (stock >= 0)` constraint is the enforcement mechanism: the batch MUST NOT rely on an `UPDATE` affecting zero rows, because zero rows is not an SQL error. Quantity MUST be validated before the batch.
- **FR-ORDER-07**: Every successful order MUST create exactly one `order.created` outbox row in the same transaction. `UNIQUE (order_id, event_type)` prevents duplicates.
- **FR-ORDER-08**: After a batch failure the service MUST diagnose with parameterized reads in this order: (1) does the request key exist? → replay or conflict; (2) does the book exist? → else `BOOK_NOT_FOUND`; (3) does the customer exist? → else `CUSTOMER_NOT_FOUND`; (4) is `stock < qty`? → `INSUFFICIENT_STOCK`; (5) otherwise log server-side and return HTTP 500 `INTERNAL_ERROR`. D1 error strings MUST NOT be parsed.
- **FR-ORDER-09**: Every non-2xx API response MUST use `{"error":{"code","message"}}`. `INSUFFICIENT_STOCK` and `IDEMPOTENCY_CONFLICT` MUST be distinct codes. Responses MUST NOT contain SQL text, D1 internals, stack traces or request keys.
- **FR-ORDER-10**: The purchase price MUST be read from `books.price_cents` inside the transaction; a client-supplied price MUST be ignored. `order_items.unit_price_cents` is an immutable historical fact.
- **FR-ORDER-11**: The purchase MUST NOT create multiple book types in one order; the existing composite primary key `(order_id, book_id)` is the enforcement.

### Functional Requirements — FTS5

- **FR-FTS-01**: `migrations/0002_fts.sql` MUST create `books_fts` as an FTS5 external-content table over `books.title` and `books.author`, with `content = 'books'` and `content_rowid = 'id'`. `0001_initial.sql` MUST NOT be edited.
- **FR-FTS-02**: The migration MUST create `AFTER INSERT`, `AFTER DELETE` and `AFTER UPDATE OF id, title, author` triggers that keep the index synchronized, and MUST backfill existing rows with `INSERT INTO books_fts(books_fts) VALUES ('rebuild')`.
- **FR-FTS-03**: Search MUST accept `mode=like|fts`; missing `mode` means `like`. Any other value MUST return HTTP 400 `INVALID_INPUT`.
- **FR-FTS-04**: `mode=like` MUST preserve the approved Lab 1 behavior: trimmed `q`, 1–100 characters, escaped `LIKE` with `ESCAPE`, case-insensitive for English sample data, `ORDER BY id`, `LIMIT 10`.
- **FR-FTS-05**: `mode=fts` MUST build a safe query from `q`: tokenize on Unicode letters and digits, wrap each token in double quotes and join with `AND`. Empty token lists MUST return an empty result without executing `MATCH`. User input MUST NEVER be interpreted as raw FTS5 syntax.
- **FR-FTS-06**: FTS results MUST join `books_fts` to `books` so `price_cents` and `stock` are authoritative, MUST return at most 10 books, and MUST order by `bm25(books_fts)` then `id`. Every user value MUST be bound as a parameter.
- **FR-FTS-07**: The FTS index is derived and rebuildable from `books`. The migration MUST NOT alter the six authoritative tables. The D1 export limitation for databases containing virtual tables MUST be documented in `data-model.md`.

### Functional Requirements — React UI

- **FR-UI-04**: `PurchaseForm` MUST provide a controlled positive-integer quantity, a synthetic demo customer, an estimated total derived from the book's `priceCents`, a pending state, and an accessible status/error region.
- **FR-UI-05**: `PurchaseForm` MUST generate a request key with `crypto.randomUUID()`, preserve the key and payload in a `useRef`, reuse them on ambiguous failure or HTTP 500, and generate a new key only after success or a definitive rejection. Quantity changes and navigation away MUST be blocked while a request is pending or unresolved.
- **FR-UI-06**: Error handling MUST distinguish `INVALID_INPUT`, `WRITES_DISABLED`, `BOOK_NOT_FOUND`, `CUSTOMER_NOT_FOUND`, `INSUFFICIENT_STOCK`, `IDEMPOTENCY_CONFLICT` and an uncertain outcome; on `INSUFFICIENT_STOCK` the inventory MUST be re-read.
- **FR-UI-07**: `OrderReceipt` MUST display `orderId`, `bookId`, `qty`, `unitPriceCents` and `totalCents` from the server response; the client MUST NOT recompute the authoritative total.
- **FR-UI-08**: After a successful purchase or a stock conflict, the application MUST re-read inventory from `GET /api/books` (or the selected book detail) so the displayed stock matches D1.
- **FR-UI-09**: `KeywordSearch` MUST expose a `SQL / Full-text` mode selector, send `mode` to the Worker, and keep the existing loading, empty and error states. All Lab 1 features MUST remain intact.

### Key Entities

- **books_fts**: derived FTS5 index of `title` and `author`; `rowid = books.id`; rebuildable; never a source of price or stock.
- **orders**: one purchase intent per `request_key`; `request_key` is globally unique.
- **order_items**: exactly one row per order in this lab; `quantity > 0`; `unit_price_cents` captured at purchase time; composite primary key `(order_id, book_id)`.
- **order_events**: transactional outbox; one `order.created` row per order; `published_at` / `processed_at` remain `NULL` in Lab 2 (Queue publication is Lab 3).
- **books.stock**: authoritative inventory, protected by `CHECK (typeof(stock) = 'integer' AND stock >= 0)`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-ORDER-01**: Every `AC-ORDER-01…09` is backed by an executed integration test and a direct D1 assertion; none is claimed from inspection.
- **SC-ORDER-02**: 20/20 safe concurrency trials produce exactly one 201, one 409, final stock 0, one order, one item and one event per trial, with unique request keys.
- **SC-ORDER-03**: Negative control A (no CHECK, no batch) detects overselling in at least one trial; B (CHECK, no batch) never oversells but can leave a partial order; C (the real endpoint, CHECK + batch) has zero overselling and zero partial writes. Actual counts are recorded, even if they differ from the expectation.
- **SC-FTS-01**: FTS synchronization tests for insert, update, delete, backfill and stock-only update pass; all Lab 1 `AC-SEARCH-01…06c` tests still pass with `mode=like`.
- **SC-UI-01**: A browser purchase shows the server receipt and refreshed stock; sold-out and key-conflict messages are distinguishable.
- **SC-EVID-01**: Typecheck, build, unit, UI and integration suites pass locally; `docs/traceability.md`, `wiki/` and `evidence/` record actual output and the commit SHA. Unrun checks are labeled `Not run`.

### Acceptance Criteria

| AC ID | Input / Action | Expected Result |
|---|---|---|
| AC-ORDER-01 | stock 5, buy 1 | stock 4; one order and one order item |
| AC-ORDER-02 | stock 0, buy 1 | HTTP 409; no order created |
| AC-ORDER-03 | two concurrent purchases at stock 1 | exactly one 201, one 409; stock 0 |
| AC-ORDER-04 | same key + payload twice | same receipt (second HTTP 200), one order; changed payload → HTTP 409 |
| AC-ORDER-05 | successful order | exactly one `order.created` outbox row |
| AC-ORDER-06 | rejected purchase | no order, order item or event rows |
| AC-ORDER-07 | invalid quantity, customer or book | rejected with HTTP 400/404; no mutation |
| AC-ORDER-08 | `WRITES_ENABLED != "true"` | HTTP 403 `WRITES_DISABLED`; no rows; stock unchanged |
| AC-ORDER-09 | every non-2xx response | error envelope; distinct stock/key codes; no SQL or D1 internals |
| AC-UI-04 | successful purchase | real receipt and refreshed inventory |
| AC-UI-05 | sold-out / ambiguous failure / key conflict | stock error shown and stock refreshed; retry reuses key and does not duplicate; conflict shown distinctly |
| AC-FTS-01 | migration + backfill | pre-existing books are searchable through `mode=fts` |
| AC-FTS-02 | insert a book | immediately searchable through `mode=fts` |
| AC-FTS-03 | rename a book | old token no longer matches; new token matches |
| AC-FTS-04 | delete a book | no longer appears in search |
| AC-FTS-05 | update only stock | search returns the new stock and current price from `books` |
| AC-FTS-06 | `mode=like` regression and unknown mode | Lab 1 AC-SEARCH-01…06c unchanged; unknown mode → HTTP 400 |
| AC-SEARCH-07 | UI mode selector | Worker receives selected mode; rendered IDs equal direct SQL for that mode |

## Clarifications

| Question | Approved policy for this version |
|---|---|
| Can one order contain multiple book types? | No. One book type per order. |
| Allowed quantities? | Positive safe integers only. |
| Does the browser supply the price? | No. D1 `books.price_cents` is authoritative. |
| Are real payments required? | No. Simulated purchases only. |
| Same key with a different payload? | HTTP 409 `IDEMPOTENCY_CONFLICT`. |
| Real customer accounts? | No. Synthetic demo customers only. |
| Queues in Lab 2? | No. Outbox rows only; publication is Lab 3. |
| Durable Objects? | Optional and not implemented; D1 constraints and batch remain mandatory. |
| Default search mode? | `like`; FTS5 is opt-in via `mode=fts` (approved 2026-12-03). |
| UI search mode selector? | Included: `SQL / Full-text` (approved 2026-12-03). |
| FTS token semantics? | Exact token match, no stemming or prefix wildcard; documented. |
| Punctuation-only FTS query? | HTTP 200 with an empty list (consistent with “no match”). |
| Request key format? | Browser UUID via `crypto.randomUUID()`; 1–128 chars; no surrounding whitespace. |
| Concurrency evidence? | 20 distinct fixture books with stock 1, one per trial (approved 2026-12-03). |
| Negative control? | Separate barrier Worker for A/B; C is the real endpoint; 20 trials each (approved 2026-12-03). |
| Unknown API path/method? | Existing HTTP 404 `NOT_FOUND` envelope; no new 405 behavior in this lab. |

## Out of Scope

- Queue publication/consumption, Workers AI, Vectorize, embeddings, semantic search, RAG (Lab 3).
- Persistent recovery of an unresolved request key across page reload (separate future feature).
- Multi-book orders, real payments, authentication, real customer data.
- Durable Objects coordination.
- Remote D1, deployment, Time Travel restore (student action, Lab 4).
- Implementation of the individual extension (`004-individual-extension`).
- Changing `0001_initial.sql`, the approved Lab 1 search contract, or the error envelope.

## Assumptions

- The student runs the local Worker with a local D1, the approved migrations and synthetic seed data.
- D1 serializes writes to one database; the concurrency test still proves that the constraints and batch produce the required outcome, and the negative control proves the test can detect an unsafe implementation.
- English sample data defines the tokenization/case scope; multilingual stemming is not claimed.
- `WRITES_ENABLED` is `"false"` in the committed config and `"true"` only in the gitignored local `.dev.vars` and the isolated test fixture.
- The existing `/api/health`, static assets, catalog, categories, detail, search and error envelope are preserved.
- A rare HTTP 500 instead of 409 is acceptable when stock is replenished between a failed batch and its diagnostic read; this is documented and does not violate inventory integrity.
