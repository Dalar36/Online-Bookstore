-- T408 direct-SQL cross-check for the university-textbook panel.
-- Read-only queries against the local D1 database.
SELECT c.id, c.code, c.title, cb.book_id, cb.required
FROM courses c
JOIN course_books cb ON cb.course_id = c.id
WHERE c.id = 1
ORDER BY cb.book_id;

SELECT b.id, b.title, b.price_cents, b.stock
FROM courses c
JOIN course_books cb ON cb.course_id = c.id
JOIN books b ON b.id = cb.book_id
WHERE c.id = 1 AND cb.required = 1
ORDER BY b.id;

SELECT b.id, b.title, b.price_cents, b.stock, cb.required
FROM courses c
JOIN course_books cb ON cb.course_id = c.id
JOIN books b ON b.id = cb.book_id
WHERE c.id = 1
ORDER BY b.id;

SELECT c.id, c.code, COUNT(cb.book_id) AS linked_books
FROM courses c
LEFT JOIN course_books cb ON cb.course_id = c.id
GROUP BY c.id, c.code
ORDER BY c.id;
