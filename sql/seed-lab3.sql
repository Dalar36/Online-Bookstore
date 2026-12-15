-- Lab 3 extension seed. Synthetic educational data only.
-- INSERT OR IGNORE keeps re-runs idempotent.
-- Book 2 belongs to two courses; book 6 is optional and out of stock.

INSERT OR IGNORE INTO courses (id, code, title)
VALUES
    (1, 'DB301', 'Database Theory'),
    (2, 'CS201', 'Application Development'),
    (3, 'AI401', 'Applied AI'),
    (4, 'EMPTY', 'No Textbooks Yet');

INSERT OR IGNORE INTO course_books (course_id, book_id, required)
VALUES
    (1, 1, 1),
    (1, 2, 1),
    (1, 6, 0),
    (2, 2, 1),
    (2, 3, 1),
    (2, 4, 1),
    (3, 5, 1);
