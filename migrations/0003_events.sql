-- Lab 3 — transactional outbox consumption and the sales projection.
-- D1 remains authoritative for orders, items and inventory. sales_daily is a
-- rebuildable read model; processed_events is the inbox idempotency boundary.

PRAGMA foreign_keys = ON;

CREATE TABLE processed_events (
    event_id INTEGER PRIMARY KEY
        REFERENCES order_events(id),
    processed_at TEXT NOT NULL
        DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sales_daily (
    day TEXT NOT NULL,
    book_id INTEGER NOT NULL
        REFERENCES books(id),
    qty_sold INTEGER NOT NULL
        CHECK (
            typeof(qty_sold) = 'integer'
            AND qty_sold >= 0
        ),
    PRIMARY KEY (day, book_id)
);

-- The drain looks only for unpublished outbox rows, in id order.
CREATE INDEX idx_order_events_unpublished
ON order_events(published_at)
WHERE published_at IS NULL;
