# Feature Specification: University Textbook Store (individual extension)

**Feature Branch**: `feature/003-events-recommendation`

**Created**: 2026-12-01

**Status**: Approved 2026-12-08. Supersedes the Lab 1 draft; CHG-002 adds the `required` flag, required-only default, `?all=true` and AC-EXT-06.

**Input**: Approved Lab 1 schema and the student's chosen extension: per-course textbook lists. Lab 3 §11 Steps 6–7 and the student's CHG-002 approval.

## Why this extension

The common schema answers "what books exist" and "what is in stock". A university bookstore must also answer "which books does this course require?". One book is often used by several courses, so the relationship is genuinely many-to-many and needs an explicit junction table rather than a column on `books`. The `required` attribute belongs on the relationship, not on the book: the same book can be required in one course and optional in another.

## User Scenarios & Testing

### User Story 1 - See the courses (Priority: P1)

A student opens the extension page and sees the courses the bookstore supports.

**Independent Test**: `GET /api/courses` returns every row of `courses` ordered by `id`.

**Acceptance Scenarios**:

1. **Given** seeded courses, **When** the list is requested, **Then** each course appears with its code and title.
2. **Given** no courses, **When** the list is requested, **Then** HTTP 200 with `{"courses":[]}`.

### User Story 2 - See the required textbooks for one course (Priority: P1)

A student selects a course and sees its required textbooks with current D1 price and stock. A checkbox requests all linked textbooks, including optional ones.

**Independent Test**: `GET /api/courses/1/books` returns exactly the required books joined through `course_books`; `?all=true` returns every linked book; both are ordered by `books.id`.

**Acceptance Scenarios**:

1. **Given** a course with three linked books, two required, **When** its books are requested without a parameter, **Then** exactly the two required books are returned.
2. **Given** the same course, **When** `?all=true` is requested, **Then** all three linked books are returned in `books.id` order.
3. **Given** a course with no links, **When** its books are requested, **Then** HTTP 200 `{"books":[]}` and the UI shows an empty state.
4. **Given** a book with current D1 price and stock, **When** the course books are rendered, **Then** the displayed values equal the current D1 row.

### User Story 3 - Reject invalid or duplicate assignments (Priority: P2)

An administrator cannot assign the same book to the same course twice, and cannot assign a book or course that does not exist.

**Independent Test**: Insert the same `(course_id, book_id)` pair twice → the database rejects the second insert; insert with an unknown `course_id` or `book_id` → foreign key rejects it; the API maps these to distinct responses.

**Acceptance Scenarios**:

1. **Given** an existing assignment, **When** the same link is inserted again, **Then** the composite primary key rejects it and the API returns HTTP 409 `DUPLICATE_LINK` with no second row.
2. **Given** an unknown course, **When** books are requested, **Then** HTTP 404 `COURSE_NOT_FOUND`.
3. **Given** an unknown book or course in a link request, **When** the link is created, **Then** HTTP 404 `BOOK_NOT_FOUND`/`COURSE_NOT_FOUND` and no row.
4. **Given** `WRITES_ENABLED != "true"`, **When** a link is created, **Then** HTTP 403 `WRITES_DISABLED` and no row.

## Requirements

- **FR-EXT-01**: Migration `0004_extension.sql` MUST add `courses(id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, title TEXT NOT NULL)`.
- **FR-EXT-02**: The migration MUST add `course_books(course_id INTEGER NOT NULL REFERENCES courses(id), book_id INTEGER NOT NULL REFERENCES books(id), required INTEGER NOT NULL DEFAULT 1 CHECK (required IN (0,1)), PRIMARY KEY (course_id, book_id))`.
- **FR-EXT-03**: `GET /api/courses` MUST return `{"courses":[{id,code,title}]}` ordered by `id`.
- **FR-EXT-04**: `GET /api/courses/:id/books` MUST join through `course_books`, return the same `Book` shape as Lab 1 plus `required`, ordered by `books.id`, default to `required = 1`, and return HTTP 404 `COURSE_NOT_FOUND` for an unknown course and HTTP 400 `INVALID_INPUT` for a non-numeric id.
- **FR-EXT-05**: `GET /api/courses/:id/books?all=true` MUST return every linked book; any other value of `all` is HTTP 400 `INVALID_INPUT`.
- **FR-EXT-06**: `POST /api/courses/:id/books` MUST accept `{bookId:number, required?:boolean}`, be guarded by `WRITES_ENABLED`, use bound parameters, return 201 with the created link, 409 `DUPLICATE_LINK` on an existing pair, and 404 for an unknown course or book.
- **FR-EXT-07**: The React client MUST show the course list, the selected course's required books, a "Show all textbooks" checkbox that sends `all=true`, and loading, empty and error states.
- **FR-EXT-08**: `sql/seed-lab3.sql` (or an approved equivalent) MUST seed at least two courses and demonstrate one book linked to two courses and at least one optional book. Re-running the seed MUST NOT create duplicate links.

## Acceptance Criteria

| AC ID | Input / action | Expected result |
|---|---|---|
| AC-EXT-01 | one course with several linked books | all linked books are returned for that course |
| AC-EXT-02 | one book linked to two courses | the book appears in each course result |
| AC-EXT-03 | duplicate `(course_id, book_id)` link | rejected by the primary key; API 409 `DUPLICATE_LINK`; one row |
| AC-EXT-04 | `GET /api/courses/:id/books` | exactly the required linked books, `books.id` order, current D1 fields |
| AC-EXT-05 | unknown course | HTTP 404 `COURSE_NOT_FOUND` |
| AC-EXT-06 | `?all=true` / default | `all=true` returns every linked textbook; default returns required only |

## Data model

| Table | Column | Constraints |
|---|---|---|
| courses | id | INTEGER PRIMARY KEY |
| courses | code | TEXT NOT NULL UNIQUE |
| courses | title | TEXT NOT NULL |
| course_books | course_id | INTEGER NOT NULL, FK → `courses(id)` |
| course_books | book_id | INTEGER NOT NULL, FK → `books(id)` |
| course_books | required | INTEGER NOT NULL DEFAULT 1, CHECK (`required IN (0,1)`) |
| course_books | — | PRIMARY KEY (`course_id`, `book_id`) |

Cardinality: one course has many books; one book can belong to many courses (M:N through `course_books`). `required` qualifies the relationship.

## Out of scope

- Course enrolment, student accounts, semesters, instructors.
- Purchase changes; the extension reuses the existing catalog prices and stock.
- Admin UI; linking is demonstrated through the guarded API and SQL tests.
- Remote deployment evidence is recorded only after the student runs it.

## CHG-002

The Lab 1 draft had no `required` column, three ACs and an all-books default. CHG-002 (approved 2026-12-08) adds the flag, changes the default result scope to required-only, adds `?all=true`/AC-EXT-06, and adds the guarded link endpoint. AC-EXT-04 is rescoped accordingly.
