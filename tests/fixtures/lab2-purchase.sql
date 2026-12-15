-- Lab 2 integration fixture: isolated rows used only by the temporary test DB.
-- Never applied to the development database.
--
-- 140-146: one book per purchase scenario so tests do not interfere.
-- 150-169: 20 distinct books with stock 1 for the concurrency trials.
INSERT INTO books (id, category_id, title, author, description, price_cents, stock)
VALUES
    (140, 1, 'Purchase Target A', 'Lab Two Author', 'Success and replay target.', 2500, 5),
    (141, 1, 'Purchase Target B', 'Lab Two Author', 'Price authority target.', 1500, 3),
    (142, 1, 'Purchase Target Sold Out', 'Lab Two Author', 'No stock available.', 999, 0),
    (143, 1, 'Purchase Target C', 'Lab Two Author', 'Insufficient stock target.', 1200, 2),
    (144, 1, 'Purchase Target D', 'Lab Two Author', 'Unknown customer target.', 1100, 1),
    (145, 1, 'Purchase Target E', 'Lab Two Author', 'Unknown book target.', 1100, 1),
    (146, 1, 'Purchase Target F', 'Lab Two Author', 'Invalid input target.', 1100, 1),
    (147, 1, 'Purchase Target G', 'Lab Two Author', 'Idempotency conflict target.', 1300, 2),
    (148, 1, 'Purchase Target H', 'Lab Two Author', 'Second success target.', 1400, 2);

INSERT INTO books (id, category_id, title, author, description, price_cents, stock)
VALUES
    (150, 1, 'Concurrency Book 01', 'Lab Two Author', 'One copy only.', 1000, 1),
    (151, 1, 'Concurrency Book 02', 'Lab Two Author', 'One copy only.', 1000, 1),
    (152, 1, 'Concurrency Book 03', 'Lab Two Author', 'One copy only.', 1000, 1),
    (153, 1, 'Concurrency Book 04', 'Lab Two Author', 'One copy only.', 1000, 1),
    (154, 1, 'Concurrency Book 05', 'Lab Two Author', 'One copy only.', 1000, 1),
    (155, 1, 'Concurrency Book 06', 'Lab Two Author', 'One copy only.', 1000, 1),
    (156, 1, 'Concurrency Book 07', 'Lab Two Author', 'One copy only.', 1000, 1),
    (157, 1, 'Concurrency Book 08', 'Lab Two Author', 'One copy only.', 1000, 1),
    (158, 1, 'Concurrency Book 09', 'Lab Two Author', 'One copy only.', 1000, 1),
    (159, 1, 'Concurrency Book 10', 'Lab Two Author', 'One copy only.', 1000, 1),
    (160, 1, 'Concurrency Book 11', 'Lab Two Author', 'One copy only.', 1000, 1),
    (161, 1, 'Concurrency Book 12', 'Lab Two Author', 'One copy only.', 1000, 1),
    (162, 1, 'Concurrency Book 13', 'Lab Two Author', 'One copy only.', 1000, 1),
    (163, 1, 'Concurrency Book 14', 'Lab Two Author', 'One copy only.', 1000, 1),
    (164, 1, 'Concurrency Book 15', 'Lab Two Author', 'One copy only.', 1000, 1),
    (165, 1, 'Concurrency Book 16', 'Lab Two Author', 'One copy only.', 1000, 1),
    (166, 1, 'Concurrency Book 17', 'Lab Two Author', 'One copy only.', 1000, 1),
    (167, 1, 'Concurrency Book 18', 'Lab Two Author', 'One copy only.', 1000, 1),
    (168, 1, 'Concurrency Book 19', 'Lab Two Author', 'One copy only.', 1000, 1),
    (169, 1, 'Concurrency Book 20', 'Lab Two Author', 'One copy only.', 1000, 1);
