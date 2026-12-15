-- Lab 3 individual extension — University Textbook Store (M:N).
-- required qualifies the course/book relationship, not the book itself.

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
        CHECK (
            typeof(required) = 'integer'
            AND required IN (0, 1)
        ),
    PRIMARY KEY (course_id, book_id),
    FOREIGN KEY (course_id)
        REFERENCES courses(id),
    FOREIGN KEY (book_id)
        REFERENCES books(id)
);

CREATE INDEX idx_course_books_book
ON course_books(book_id);
