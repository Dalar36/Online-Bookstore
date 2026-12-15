# Implementation Plan: University Textbook Store

**Feature**: `004-individual-extension`

**Status**: Draft — awaiting student approval. No task has been executed.

**Input**: Approved `specs/004-individual-extension/spec.md` (CHG-002, 2026-12-08) and the shared Lab 3 plan `specs/003-events-recommendation/plan.md`. This plan is the extension-specific slice; shared runner/config/evidence work stays in 003.

## 1. Design

```text
courses 1 ── * course_books * ── 1 books
                    │
                    └─ required ∈ {0,1}

GET  /api/courses                 → ordered course list
GET  /api/courses/:id/books       → required = 1 by default
GET  /api/courses/:id/books?all=true → every linked book
POST /api/courses/:id/books       → write-guarded link creation
```

`required` lives on the relationship because the same book can be required in one course and optional in another. Numeric course IDs and `code`/`title` names are kept from the approved Lab 1 draft.

## 2. Database

`migrations/0004_extension.sql`:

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
        CHECK (typeof(required) = 'integer' AND required IN (0, 1)),
    PRIMARY KEY (course_id, book_id),
    FOREIGN KEY (course_id) REFERENCES courses(id),
    FOREIGN KEY (book_id) REFERENCES books(id)
);

CREATE INDEX idx_course_books_book ON course_books(book_id);
```

`sql/seed-lab3.sql` uses `INSERT OR IGNORE` and seeds DB301, CS201 and AI401. Book 2 belongs to DB301 and CS201; book 6 is optional and has `stock = 0`.

## 3. API

| Route | Behavior |
|---|---|
| `GET /api/courses` | `{courses:[{id,code,title}]}` ordered by `id` |
| `GET /api/courses/:id/books` | join `course_books` + `books`, `required = 1`, order by `books.id`, current price/stock, add `required` |
| `GET /api/courses/:id/books?all=true` | same query with bound flag `(? = 1 OR cb.required = 1)`; other `all` values → 400 `INVALID_INPUT` |
| `POST /api/courses/:id/books` | body `{bookId:number, required?:boolean}`; write guard; bound insert; 201 link, 409 `DUPLICATE_LINK`, 404 `COURSE_NOT_FOUND`/`BOOK_NOT_FOUND` |

All IDs are positive safe integers; non-numeric path IDs → 400 `INVALID_INPUT`. Duplicate detection uses a parameterized existence read after a failed insert; D1 error text is never parsed.

## 4. React

`ExtensionPanel.tsx`:

- loads `/api/courses` on mount; selects the first course by default;
- loads required books for the selection;
- checkbox "Show all textbooks" refetches with `all=true`; `showAll` is in the effect dependency array and stale responses are ignored;
- loading, empty, error and no-selection states;
- each card shows title, author, current D1 price/stock, optional marker and opens the existing book detail.

Integrated in `client/App.tsx` with a new section/tab; existing catalog/search/purchase flows remain unchanged.

## 5. Tests

| Test | Cases |
|---|---|
| SQL/migration | PK rejects duplicate; FK rejects unknown course/book; `required` CHECK rejects 2 |
| `tests/integration/extension.test.ts` | AC-EXT-01 multiple books; AC-EXT-02 book in two courses; AC-EXT-03 duplicate 409 + one row; AC-EXT-04 default required set and D1 price/stock; AC-EXT-05 unknown 404; AC-EXT-06 `all=true`; empty course 200 `[]`; write-disabled 403 |
| `tests/ui/lab3.test.tsx` | course list, selection triggers API, required vs all, empty, error, price/stock rendering, detail callback |
| `scripts/assert-lab3-db.mjs` | no duplicate links, cross-course membership, rejected attempts leave no row |
| Browser | course selection and displayed IDs/price/stock compared with direct SQL |

At least two normal tests, one failure (duplicate/unknown) and one boundary (empty course) are executed for the extension, as required.

## 6. Evidence

- `evidence/sql/lab3-schema.txt` — `courses`/`course_books` schema and indexes.
- `evidence/api/lab3-extension.txt` — real responses for list, required, all, empty, 404, 409, 403.
- `evidence/tests/lab3-extension.txt` — real Vitest output.
- `evidence/tests/lab3-db-assertions.txt` — junction uniqueness and cross-course SQL.
- Browser screenshots/Network/DB comparison in `evidence/browser/`.
- Traceability rows AC-EXT-01…06 updated only after execution.

## 7. Risks

| Risk | Mitigation |
|---|---|
| Accidental all-books default | AC-EXT-04/06 tests assert exact ID sets for both modes |
| Duplicate link race | Junction PK is the final authority; API diagnoses with a parameterized read |
| Unknown FK leaking SQL errors | Pre-check + post-rollback diagnosis, 404 mapping |
| `required` semantics drift | CHECK constraint, UI label, CHG-002 recorded |
| Extension breaking Lab 2 purchase | Separate migration/table; regression suite before commit |

## 8. Done

- Migration and seed applied on isolated D1.
- All six ACs have a real local test and evidence; deployed rows stay `Not run`.
- React panel renders real D1 data.
- `0001_initial.sql` untouched.
