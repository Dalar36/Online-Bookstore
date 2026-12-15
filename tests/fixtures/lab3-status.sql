-- Deterministic status fixtures for the isolated Lab 3 database.
-- Order 900 is committed and published but not consumed → pending.
-- Order 901 is committed, published and consumed → processed.

INSERT OR IGNORE INTO orders (id, customer_id, request_key, created_at)
VALUES
    (900, 1, 'lab3-status-pending', '2026-12-08 10:00:00'),
    (901, 1, 'lab3-status-processed', '2026-12-08 10:05:00');

INSERT OR IGNORE INTO order_items (order_id, book_id, quantity, unit_price_cents)
VALUES
    (900, 1, 2, 3900),
    (901, 2, 1, 3200);

INSERT OR IGNORE INTO order_events (id, order_id, event_type, created_at, published_at, processed_at)
VALUES
    (900, 900, 'order.created', '2026-12-08 10:00:00', '2026-12-08 10:00:01', NULL),
    (901, 901, 'order.created', '2026-12-08 10:05:00', '2026-12-08 10:05:01', '2026-12-08 10:05:02');

INSERT OR IGNORE INTO processed_events (event_id, processed_at)
VALUES (901, '2026-12-08 10:05:02');

INSERT OR IGNORE INTO sales_daily (day, book_id, qty_sold)
VALUES ('2026-12-08', 2, 1);
