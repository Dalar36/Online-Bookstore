# Individual extension draft — Lab 1

Status: **implemented** (spec `specs/004-individual-extension/spec.md`, CHG-002). This note keeps the original Lab 1 design reasoning; the implemented schema, API and UI are described in `wiki/sources/lab3-events-recommendation.md`.

- **Problem / users**: university students need the books required for a specific course; bookstore staff need to assign one book to many courses without duplicating catalog rows.
- **New entity or relationship and why needed**: `courses` plus the junction table `course_books`. A book can be used by several courses and a course uses several books — a real M:N relationship that cannot live in a column on `books` without violating 1NF.
- **Draft ERD / cardinality / constraints**: `courses(id, code UNIQUE, title)` 1:N `course_books` N:1 `books(id)`; `PRIMARY KEY (course_id, book_id)`; foreign keys to both parents.
- **User story**: As a student, I want to pick my course and see its books with real prices and stock, so that I know what to buy.
- **Two normal ACs**: AC-EXT-01 course list from D1 ordered by id; AC-EXT-02 course books joined through `course_books` ordered by `books.id`.
- **One failure/boundary AC**: AC-EXT-03 duplicate assignment rejected by the composite primary key, and an unknown course returns 404 `COURSE_NOT_FOUND`.
- **SQL, API and React interaction**: `GET /api/courses`, `GET /api/courses/:id/books`; React course selector + reuse of `BookCatalog`.
- **Out of scope**: enrolment, student accounts, semesters, instructors, purchase changes, remote deployment.

Open questions are listed at the end of `specs/004-individual-extension/spec.md` (`required` flag, numeric id vs course code in the URL).
