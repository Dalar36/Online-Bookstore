-- Lab 1 integration fixture: isolated extra rows used only by tests.
-- Applied to the temporary integration database, never to the development DB.
-- Keyword "fixture" matches 12 rows, which is more than the approved LIMIT 10.
INSERT INTO books (id, category_id, title, author, description, price_cents, stock)
VALUES
    (101, 1, 'Fixture Book 01', 'Test Author', 'Limit fixture.', 1000, 1),
    (102, 1, 'Fixture Book 02', 'Test Author', 'Limit fixture.', 1000, 1),
    (103, 1, 'Fixture Book 03', 'Test Author', 'Limit fixture.', 1000, 1),
    (104, 1, 'Fixture Book 04', 'Test Author', 'Limit fixture.', 1000, 1),
    (105, 1, 'Fixture Book 05', 'Test Author', 'Limit fixture.', 1000, 1),
    (106, 1, 'Fixture Book 06', 'Test Author', 'Limit fixture.', 1000, 1),
    (107, 1, 'Fixture Book 07', 'Test Author', 'Limit fixture.', 1000, 1),
    (108, 1, 'Fixture Book 08', 'Test Author', 'Limit fixture.', 1000, 1),
    (109, 1, 'Fixture Book 09', 'Test Author', 'Limit fixture.', 1000, 1),
    (110, 1, 'Fixture Book 10', 'Test Author', 'Limit fixture.', 1000, 1),
    (111, 1, 'Fixture Book 11', 'Test Author', 'Limit fixture.', 1000, 1),
    (112, 1, 'Fixture Book 12', 'Test Author', 'Limit fixture.', 1000, 1);

-- Literal LIKE wildcard fixtures (T-09).
INSERT INTO books (id, category_id, title, author, description, price_cents, stock)
VALUES
    (120, 2, '100% SQL', 'Percent Author', 'Literal percent sign.', 2000, 2),
    (121, 2, '100 SQL', 'Percent Author', 'No percent sign.', 2000, 2),
    (122, 2, 'A_B pattern', 'Underscore Author', 'Literal underscore.', 2100, 2),
    (123, 2, 'AXB pattern', 'Underscore Author', 'No underscore.', 2100, 2),
    (124, 2, 'Wow! Book', 'Bang Author', 'Literal escape character.', 2200, 2);
