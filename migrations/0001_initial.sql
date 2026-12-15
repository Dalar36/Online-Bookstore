-- Lab 1 — initial relational schema for the Online Bookstore.
-- Six common tables; purchases, FTS5 and extensions are later labs.
-- Money is stored as integer cents. D1 is the authoritative store.

PRAGMA foreign_keys = ON;

CREATE TABLE categories (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE books (
    id INTEGER PRIMARY KEY,
    category_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price_cents INTEGER NOT NULL
        CHECK (
            typeof(price_cents) = 'integer'
            AND price_cents >= 0
        ),
    stock INTEGER NOT NULL DEFAULT 0
        CHECK (
            typeof(stock) = 'integer'
            AND stock >= 0
        ),
    FOREIGN KEY (category_id)
        REFERENCES categories(id)
);

CREATE TABLE customers (
    id INTEGER PRIMARY KEY,
    demo_identifier TEXT NOT NULL UNIQUE
);

CREATE TABLE orders (
    id INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    request_key TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
        DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id)
        REFERENCES customers(id)
);

-- Many-to-many between orders and books.
-- unit_price_cents is the purchase-time fact and is never recalculated
-- from the current books.price_cents.
CREATE TABLE order_items (
    order_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL
        CHECK (
            typeof(quantity) = 'integer'
            AND quantity > 0
        ),
    unit_price_cents INTEGER NOT NULL
        CHECK (
            typeof(unit_price_cents) = 'integer'
            AND unit_price_cents >= 0
        ),
    PRIMARY KEY (order_id, book_id),
    FOREIGN KEY (order_id)
        REFERENCES orders(id),
    FOREIGN KEY (book_id)
        REFERENCES books(id)
);

-- NULL published_at / processed_at means "not yet published / processed".
CREATE TABLE order_events (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    created_at TEXT NOT NULL
        DEFAULT CURRENT_TIMESTAMP,
    published_at TEXT,
    processed_at TEXT,
    UNIQUE (order_id, event_type),
    FOREIGN KEY (order_id)
        REFERENCES orders(id)
);

CREATE INDEX idx_books_category
ON books(category_id);

CREATE INDEX idx_orders_customer
ON orders(customer_id);

CREATE INDEX idx_order_items_book
ON order_items(book_id);
