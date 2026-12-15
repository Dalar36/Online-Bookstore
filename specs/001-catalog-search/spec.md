# Feature Specification: Catalog and Keyword Search

**Feature Branch**: `feature/lab1-catalog-search`

**Created**: 2026-12-01

**Status**: Approved 2026-12-01 (Checkpoint 2); CHG-001 applied 2026-12-02.

**Input**: Lab 1 / Session 1 requirements: browse D1 books, retrieve categories, view a book, search by title or author in SQL, show real prices and stock in React, handle loading/empty/error states. Approved constitution: `.specify/memory/constitution.md`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Browse the catalog (Priority: P1)

A customer opens the application and immediately sees the books that currently exist in the D1 database, with title, author, price and available stock.

**Why this priority**: Without a real catalog there is no database-backed product; every other story depends on it.

**Independent Test**: Load the page with the local Worker and seeded D1. The rendered cards must match `SELECT id, title, author, price_cents, stock FROM books ORDER BY id`.

**Acceptance Scenarios**:

1. **Given** a seeded D1 database, **When** the customer opens `/`, **Then** the catalog lists every seeded book with its real price and stock.
2. **Given** a book with `stock = 0`, **When** the catalog renders, **Then** the book is still listed and clearly marked as sold out.

---

### User Story 2 - Search by title or author (Priority: P1)

A customer types a keyword and receives only the books whose title or author contains that keyword, matched by the database.

**Why this priority**: Search is the core laboratory outcome and the evidence that React does not replace SQL.

**Independent Test**: `GET /api/books/search?q=database` returns the same IDs as the equivalent direct SQL query.

**Acceptance Scenarios**:

1. **Given** the seeded books, **When** the customer searches `database`, **Then** exactly the books whose title or author contains `database` are returned, ordered by `id`.
2. **Given** the same keyword in upper case (`DATABASE`), **When** the customer searches, **Then** the result is identical to the lower-case result.
3. **Given** a keyword with no match, **When** the customer searches, **Then** HTTP 200 with `{"books": []}` and the UI shows an empty state.

---

### User Story 3 - View current price and stock (Priority: P2)

A customer sees the price in dollars and the available quantity for each book, taken from D1.

**Why this priority**: It demonstrates that prices and inventory are authoritative data, not UI decoration.

**Independent Test**: Change a `price_cents` value in local D1, reload, and confirm the new value appears without code changes.

**Acceptance Scenarios**:

1. **Given** a stored `price_cents` value, **When** a card renders, **Then** the displayed price equals `price_cents / 100` formatted with two decimals.

---

### User Story 4 - View book details (Priority: P2)

A customer selects a book and sees its full description, price and stock.

**Why this priority**: Introduces a second read path (by primary key) and the 404/400 error contract.

**Independent Test**: `GET /api/books/1` returns the book; `GET /api/books/99999` returns 404; `GET /api/books/abc` returns 400.

**Acceptance Scenarios**:

1. **Given** an existing book ID, **When** the detail is requested, **Then** HTTP 200 with the book object.
2. **Given** an unknown numeric ID, **When** the detail is requested, **Then** HTTP 404 `BOOK_NOT_FOUND`.
3. **Given** a non-numeric ID, **When** the detail is requested, **Then** HTTP 400 `INVALID_INPUT`.

---

### User Story 5 - Understand empty and error states (Priority: P3)

A customer always knows whether the application is loading, has no results, or failed.

**Why this priority**: Prevents a failed request from looking like an empty catalog — a correctness issue, not cosmetics.

**Independent Test**: Simulate a rejected `fetch` in a UI test; the error message must appear and no book cards may render.

**Acceptance Scenarios**:

1. **Given** a pending request, **When** the page renders, **Then** an accessible loading message is shown.
2. **Given** a failed request, **When** the request settles, **Then** an accessible error message is shown and no stale results are presented as current.

---

### Edge Cases

- `q` parameter missing, empty or longer than 100 characters → HTTP 400 `INVALID_INPUT`.
- Query containing `%` or `_` → treated as literal characters, not wildcards.
- Query with only surrounding spaces → **trimmed before validation and search** (CHG-001, approved 2026-12-02). A query of only spaces is rejected with HTTP 400 `INVALID_INPUT`.
- More than 10 matching books → exactly 10 returned, ordered by `id`.
- A book may match in both title and author → it appears once.
- Categories with no books → the category list is unaffected; catalog simply has no such books.
- Non-English case folding → out of scope; only English sample data is claimed.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-SEARCH-01**: The system MUST return the full catalog from D1 through `GET /api/books` as `{"books":[{"id","categoryId","title","author","description","priceCents","stock"}]}` ordered by `id` ascending.
- **FR-SEARCH-02**: The system MUST return categories through `GET /api/categories` as `{"categories":[{"id","name"}]}` ordered by `id`.
- **FR-SEARCH-03**: The system MUST return one book through `GET /api/books/:id`, HTTP 404 `BOOK_NOT_FOUND` when absent and HTTP 400 `INVALID_INPUT` when the ID is not a positive integer.
- **FR-SEARCH-04**: The system MUST search `books.title` and `books.author` using a parameterized SQL `LIKE` with escaped user wildcards, case-insensitive for English sample data (`LOWER(...)`).
- **FR-SEARCH-05**: Search MUST return at most 10 books ordered by `id` ascending, with each `id` appearing once; no match MUST be HTTP 200 with an empty array.
- **FR-SEARCH-06**: The system MUST ignore leading and trailing whitespace in the keyword and apply the 1–100 character rule to the trimmed value. A keyword that becomes empty after trimming MUST be rejected with HTTP 400 `INVALID_INPUT`. Internal spaces are preserved (`alex kim`). *(Added by CHG-001, approved 2026-12-02.)*
- **FR-SEARCH-07**: The system MUST reject a missing, empty or over-100-character query with HTTP 400 `INVALID_INPUT`.
- **FR-UI-01**: The React application MUST fetch the catalog from the Worker on mount and render it with `BookCatalog` and `BookCard`.
- **FR-UI-02**: `KeywordSearch` MUST submit the query to the Worker; client-side filtering of already-loaded books MUST NOT be used as the search implementation.
- **FR-UI-03**: `BookDetail` MUST request the selected book from the Worker and render loading, error and success states.
- **FR-UI-04**: Every request that can be superseded MUST be abortable or ignored so a stale response cannot replace a newer result.
- **FR-API-01**: Every non-2xx API response MUST use the envelope `{"error":{"code","message"}}`; unexpected failures return HTTP 500 `INTERNAL_ERROR` without SQL text or stack traces.
- **FR-DB-01**: The migration MUST create the six common tables (`categories`, `books`, `customers`, `orders`, `order_items`, `order_events`) with the constraints defined in `data-model.md`; this lab does not implement purchases.

### Key Entities

- **categories**: book classification, `name` unique. One category has many books (1:N).
- **books**: title, author, description, `price_cents` (integer ≥ 0), `stock` (integer ≥ 0), foreign key to `categories`. Current selling price only.
- **customers**: synthetic demo identifiers only; no real personal data.
- **orders**: one purchase intent; `request_key` unique for future idempotency.
- **order_items**: junction between `orders` and `books` with `quantity > 0` and immutable `unit_price_cents`; composite primary key `(order_id, book_id)`.
- **order_events**: one row per `(order_id, event_type)` with publish/process timestamps.

`orders`, `order_items` and `order_events` are created in Lab 1 but not used by any endpoint until Lab 2.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For `database`, the IDs shown in the browser equal the IDs returned by `GET /api/books/search?q=database` and by the equivalent direct SQL query.
- **SC-002**: Every AC in the table below is backed by an executed automated test or a recorded SQL/browser observation; none is claimed without evidence.
- **SC-003**: A search for a keyword that matches nothing renders `No books found` while the catalog still contains books — proving empty ≠ error.
- **SC-004**: Typecheck, build, unit, UI and integration suites pass on the student's host, with actual counts recorded.

### Acceptance Criteria

| AC ID | Input / Action | Expected Result |
|---|---|---|
| AC-SEARCH-01 | `q=database` | HTTP 200; books whose title or author contains `database` |
| AC-SEARCH-02 | `q=DATABASE` | Same response body as AC-SEARCH-01 |
| AC-SEARCH-03 | `q=unknownxyz` | HTTP 200, `{"books":[]}` |
| AC-SEARCH-04 | >10 matching books (dedicated fixture) | Exactly 10 results, first 10 in `id` order |
| AC-SEARCH-05 | missing/empty query | HTTP 400 `INVALID_INPUT` |
| AC-SEARCH-06 | `q=%20%20database%20%20` | HTTP 200; identical body to `q=database` (CHG-001) |
| AC-SEARCH-06b | `q=%20%20` (whitespace only) | HTTP 400 `INVALID_INPUT` (CHG-001) |
| AC-SEARCH-06c | `q=alex%20kim` (internal space) | Internal space preserved; books 1 and 6 (CHG-001) |
| AC-UI-01 | open catalog | Real D1 books rendered through the API |
| AC-UI-02 | submit search | Worker request issued; result IDs equal direct SQL |
| AC-UI-03 | detail, loading, empty, error | All states visible and distinguishable |

## Clarifications

| Question | Approved policy for this version |
|---|---|
| Searchable fields | `title`, `author` |
| Case sensitivity | Case-insensitive for English sample data |
| Matching type | Literal substring (`LIKE '%…%'` with escaped `%`, `_`) |
| Maximum results | 10 |
| Sort order | `id` ascending |
| Duplicate results | Each book `id` at most once |
| Maximum query length | 100 characters |
| No matches | HTTP 200 with `books: []` |
| Missing/empty query | HTTP 400 `INVALID_INPUT` |
| Surrounding whitespace | Trimmed before validation and search (CHG-001, approved 2026-12-02) |
| Unicode case folding | Out of scope; not claimed |

## Out of Scope

- Purchase, stock mutation, idempotency, outbox (Lab 2).
- FTS5, Durable Objects, Queues, Vectorize, Workers AI (Labs 2–3).
- Individual extension implementation (draft specification only).
- Authentication, real payments, real customer data.
- Remote D1 and deployment.

## Assumptions

- The student runs the local Worker with a local D1 and the approved seed data.
- `sql/seed.sql` is applied once to a fresh local database; repeated application may raise primary-key errors.
- English seed data is sufficient to demonstrate case-insensitive matching.
- The Starter's existing `/api/health`, static asset handling, error envelope and `WRITES_ENABLED` guard are preserved.
