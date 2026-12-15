# Project proposal — Lab 0/Lab 1

Status: **Approved by the student on 2026-12-15.**

- Student ID: `2024077`
- Student name: Zhamsaranov Aldar
- GitHub URL / actual absolute repository path: `https://github.com/Dalar36/Online-Bookstore` / `C:\Users\zhams\Ayusha\online-bookstore-STUDENT`
- Problem and intended users: a small online bookstore for Database Theory students and staff. Customers browse and search a catalog whose prices and stock are authoritative in Cloudflare D1; the React client only displays what the Worker returns.
- Selected extension and why it needs a new entity/relationship: **University Textbook Store**. A book can be required by several courses and a course uses several books, which is a many-to-many relationship and therefore needs a junction table (`course_books`) rather than a column on `books`.
- Proposed ERD/cardinality: `courses(id, code UNIQUE, title)` 1:N `course_books` N:1 `books(id)`; composite primary key `(course_id, book_id)`; foreign keys to `courses` and `books`. Draft: `specs/004-individual-extension/spec.md`.
- User story: As a student, I want to select my course and see its assigned books with real prices and stock, so that I know exactly what to buy.
- AC-EXT-01 (measurable): `GET /api/courses` returns HTTP 200 with every seeded course, ordered by `id`.
- AC-EXT-02 (measurable): `GET /api/courses/1/books` returns exactly the books joined through `course_books` for course 1, ordered by `books.id`.
- AC-EXT-03 (failure/boundary): a duplicate `(course_id, book_id)` insert is rejected by the composite primary key, and `GET /api/courses/99999/books` returns HTTP 404 `COURSE_NOT_FOUND`.
- Expected SQL and visible React interaction: a join `courses → course_books → books`; a course selector that reloads the catalog grid for the selected course and shows loading, empty and error states.
- Out of scope: enrolment, student accounts, semesters, instructors, purchases and stock changes, remote deployment.
- Actual environment evidence and approval: identity and local verification are re-run from scratch in this copy; results are recorded in `evidence/setup/`, `evidence/tests/`, `evidence/sql/` and `evidence/INDEX.md`. Numbers are filled only after the commands actually run — anything not executed stays **Not run**.
