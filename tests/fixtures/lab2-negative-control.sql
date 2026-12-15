-- Lab 2 negative-control fixture: isolated data for the test-only Worker.
-- Never applied to the development database or to the application Worker.
INSERT INTO categories (id, name) VALUES (1, 'Negative Control');
INSERT INTO customers (id, demo_identifier) VALUES (1, 'negative-control');

-- 20 books with stock 1, one per trial.
INSERT INTO books (id, category_id, title, author, description, price_cents, stock)
VALUES
    (200, 1, 'Negative Control 01', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (201, 1, 'Negative Control 02', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (202, 1, 'Negative Control 03', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (203, 1, 'Negative Control 04', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (204, 1, 'Negative Control 05', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (205, 1, 'Negative Control 06', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (206, 1, 'Negative Control 07', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (207, 1, 'Negative Control 08', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (208, 1, 'Negative Control 09', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (209, 1, 'Negative Control 10', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (210, 1, 'Negative Control 11', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (211, 1, 'Negative Control 12', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (212, 1, 'Negative Control 13', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (213, 1, 'Negative Control 14', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (214, 1, 'Negative Control 15', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (215, 1, 'Negative Control 16', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (216, 1, 'Negative Control 17', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (217, 1, 'Negative Control 18', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (218, 1, 'Negative Control 19', 'Fault Author', 'Fault exercise only.', 1000, 1),
    (219, 1, 'Negative Control 20', 'Fault Author', 'Fault exercise only.', 1000, 1);
