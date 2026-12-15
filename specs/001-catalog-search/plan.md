# Implementation Plan — Catalog and Keyword Search

**Feature**: `001-catalog-search` | **Branch**: `feature/lab1-catalog-search` | **Date**: 2026-12-01
**Spec**: `specs/001-catalog-search/spec.md` | **Data model**: `specs/001-catalog-search/data-model.md`

## Summary

Add the first real database-backed slice of the Online Bookstore to the existing Starter: a six-table normalized D1 schema, synthetic seed data, four read-only Worker endpoints (catalog, categories, detail, keyword search) using parameterized SQL, and a React catalog with search, detail and explicit loading/empty/error states.

No purchase, stock mutation, FTS5, Queue, Vectorize or AI work is included.

## Technical Context

- Runtime: Cloudflare Worker (TypeScript), static assets bound as `ASSETS`, D1 binding `DB`.
- Client: React 19 + TSX bundled by esbuild into `public/assets/app.js` (gitignored build artifact).
- Tests: Vitest 3.2.4 — `unit` (node), `ui` (jsdom + Testing Library), `integration` (HTTP against an isolated local Worker).
- Toolchain: Node v26.13.1 (deviation from `engines` recorded in `wiki/design-decisions.md` DD-005), Wrangler 4.50.0, local D1 only.
- Existing Starter contracts preserved: `/api/health`, JSON API 404, error envelope, `WRITES_ENABLED` guard, separate tsconfig projects, `public/index.html` shell.

## Constitution Check

| Principle | How this plan complies |
|---|---|
| I. Database integrity | Constraints declared in SQL (CHECK, UNIQUE, FK, composite PK); verified with negative inserts |
| II. 3NF | Six tables, junction table for M:N, historical unit price kept separate |
| III. Measurable ACs | AC-SEARCH-01..05 and AC-UI-01..03 mapped to concrete tests |
| IV. Secure SQL | Every value bound; user `%`/`_` escaped with `ESCAPE '!'`; no interpolation |
| V. Transaction integrity | No mutations in this lab; `request_key` and outbox tables prepared for Lab 2 |
| VI. Full-stack consistency | React renders only API data; priceCents formatting is display-only |
| VII. Evidence | `evidence/sql`, `evidence/tests`, `evidence/browser` + wiki update |
| VIII. Living specs | CHG-001 exercised after baseline behaviour is observed |
| IX. Safe development | Synthetic data, local-only, no remote calls |

## Project Structure

Files to add or change (all inside this repository):

```text
migrations/0001_initial.sql          NEW   six tables + indexes
sql/seed.sql                         EDIT  3 categories, 6 books, 2 demo customers
src/routes/catalog.ts                NEW   apiError, BOOK_COLUMNS, getBooks, getCategories, getBook, searchBooks
src/index.ts                         EDIT  route wiring; keep health/404/write guard/assets
src/http.ts                          EDIT  reuse existing apiError; add nothing unnecessary
client/types.ts                      EDIT  Category/Book already present; confirm optional fields
client/api.ts                        EDIT  add AbortSignal to getBooks/getBook; keep envelope handling
client/components/BookCard.tsx       NEW
client/components/BookCatalog.tsx    NEW
client/components/KeywordSearch.tsx  NEW
client/components/BookDetail.tsx     NEW
client/App.tsx                       EDIT  catalog + search + detail state machine
public/styles.css                    EDIT  grid, cards, states
tests/integration/catalog.test.ts    NEW   AC-SEARCH-01..05 + AC-UI-02 ID parity
tests/integration/fixtures/limit.sql NEW   12+ matching books for AC-SEARCH-04
tests/ui/catalog.test.tsx            NEW   AC-UI-01..03, T-10..T-12
specs/001-catalog-search/*           NEW   spec, plan, data-model, tasks
docs/changes.md                      EDIT  CHG-001 record
docs/traceability.md                 EDIT  AC → file → test → evidence
```

Not touched: `client/main.tsx`, `public/index.html` (already correct), `vitest*.config.ts`, `.github/workflows/ci.yml`.

## Phase 0 — Decisions

1. **Search SQL shape**: `LOWER(title) LIKE ? ESCAPE '!' OR LOWER(author) LIKE ? ESCAPE '!'`, pattern `%<escaped-lowercased-query>%`, `ORDER BY id LIMIT 10`. Two bound parameters; query text is constant.
2. **Escaping**: replace `!`, `%`, `_` with a leading `!` before wrapping in `%`. `!` itself is escaped first so the escape character round-trips.
3. **Route order**: exact `/api/books/search` and `/api/books/semantic` are matched before the `^/api/books/\d+$` dynamic detail route. `/api/books/search` must never be interpreted as a book ID.
4. **Response naming**: DB `snake_case` → API `camelCase` via SQL aliases (`price_cents AS priceCents`), so the client does not transform field names.
5. **Detail response shape**: return the book object directly (matches the Starter's `getBook` client helper `json<Book>`), while list/search endpoints return `{books:[…]}` and categories return `{categories:[…]}`.
6. **Empty query**: `null`, `''` or length > 100 → 400 `INVALID_INPUT`. Whitespace-only and trimmed behaviour is deliberately **not** implemented before CHG-001, so the change exercise observes a real behaviour.
7. **AC-SEARCH-04 fixture**: the seed has only two `database` books, so `LIMIT 10` cannot be proven with it. A separate fixture inserts 12+ matching rows into an isolated test database only; the normal catalog is not polluted.
8. **Runtime validation**: keep TypeScript types at compile time; validate the query parameter and book ID at the API boundary. Full JSON schema validation is not required for this lab.

## Phase 1 — Design

### API contract (read-only)

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/api/categories` | 200 `{categories:[{id,name}]}` | 500 `INTERNAL_ERROR` |
| GET | `/api/books` | 200 `{books:[Book]}` | 500 |
| GET | `/api/books/:id` | 200 `Book` | 400 `INVALID_INPUT`, 404 `BOOK_NOT_FOUND`, 500 |
| GET | `/api/books/search?q=` | 200 `{books:[Book]}` (≤10) | 400 `INVALID_INPUT`, 500 |

`Book` = `{id, categoryId, title, author, description, priceCents, stock}`.

### React state machine

`App` owns `books`, `loading`, `error`, `mode` (`Catalog` | `Search Results`), `selectedId`.
`KeywordSearch` is a controlled, submit-only form (input disabled while busy) — no client-side filtering.
`BookDetail` fetches by ID with `AbortController` and renders its own loading/error states.
A failed request clears the results so stale books are never shown as current.

### UI states

| State | UI |
|---|---|
| Initial load | `Loading books…` (`role="status"`) |
| Catalog success | count + grid of cards |
| Search success | count + matching cards |
| No match | `No books found.` |
| Failure | error text (`role="alert"`), no cards |
| Selected book | detail section with close button |

## Phase 2 — Verification strategy

1. Apply migration and seed to a fresh local D1.
2. Execute SQL practice queries (SELECT, JOIN, GROUP BY, keyword search, `EXPLAIN QUERY PLAN`, constraint violations) and save output.
3. Run API curls for every AC and save responses.
4. Run `npm run typecheck`, `npm run build`, `npm run test:unit`, `npm run test:ui`, `npm run test:integration`.
5. Browser: search `database`, `DATABASE`, `unknownxyz`, open details, capture screenshots and the Network panel.
6. Compare D1 IDs ↔ API IDs ↔ rendered IDs and record in `docs/traceability.md`.
7. CHG-001: observe padded/whitespace-only behaviour, record the change request, obtain approval, then implement trim + regression tests.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Seed cannot prove `LIMIT 10` | dedicated 12-book fixture in an isolated test DB |
| Re-running `seed.sql` fails on PK | apply once to a fresh DB; document reset procedure |
| Route shadowing (`search` parsed as ID) | exact-path match before regex; integration test asserts it |
| Stale search response overwrites newer one | submit-locked form + `AbortController` on detail/catalog |
| `%`/`_` in user input change result set | escape + `ESCAPE '!'`; explicit test T-09 |
| Node 26 deviation breaks tooling | every phase re-runs typecheck/build/tests; fall back to Node 22 if a failure appears |

## Out of scope

Purchase and stock mutation, FTS5, Durable Objects, Queues, Vectorize, Workers AI, individual extension implementation, authentication, remote deployment.
