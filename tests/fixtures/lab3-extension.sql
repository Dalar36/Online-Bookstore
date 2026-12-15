-- Extension fixtures: course 4 (seed) is empty; course 98 has only an optional
-- link, so the default required-only view is empty while ?all=true returns it.
INSERT OR IGNORE INTO courses (id, code, title)
VALUES (98, 'EMPTY2', 'Boundary Empty Course');

-- A deliberately optional link used by the extension tests.
INSERT OR IGNORE INTO course_books (course_id, book_id, required)
VALUES (98, 1, 0);
