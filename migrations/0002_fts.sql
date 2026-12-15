-- Lab 2 — FTS5 full-text index for book titles and authors.
--
-- The index is DERIVED from the authoritative books table. It never stores
-- price or stock; those are always read from books. It can be rebuilt at any
-- time with:
--   INSERT INTO books_fts(books_fts) VALUES ('rebuild');
--
-- D1 does not support `wrangler d1 export` for databases that contain virtual
-- tables. See specs/002-purchase/data-model.md for the backup strategy.

CREATE VIRTUAL TABLE books_fts USING fts5(
    title,
    author,
    content = 'books',
    content_rowid = 'id'
);

-- Keep the index synchronized when a book is created.
CREATE TRIGGER books_fts_ai
AFTER INSERT ON books
BEGIN
    INSERT INTO books_fts (rowid, title, author)
    VALUES (new.id, new.title, new.author);
END;

-- Remove the index entry when a book is deleted.
CREATE TRIGGER books_fts_ad
AFTER DELETE ON books
BEGIN
    INSERT INTO books_fts (books_fts, rowid, title, author)
    VALUES ('delete', old.id, old.title, old.author);
END;

-- Replace the index entry when the id, title or author changes. Stock and
-- price updates deliberately do not fire this trigger.
CREATE TRIGGER books_fts_au
AFTER UPDATE OF id, title, author ON books
BEGIN
    INSERT INTO books_fts (books_fts, rowid, title, author)
    VALUES ('delete', old.id, old.title, old.author);
    INSERT INTO books_fts (rowid, title, author)
    VALUES (new.id, new.title, new.author);
END;

-- Backfill books that existed before this migration.
INSERT INTO books_fts(books_fts) VALUES ('rebuild');
