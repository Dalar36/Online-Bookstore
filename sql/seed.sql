-- Lab 1 synthetic seed data. Apply once to a fresh local database:
--   npm run db:local
--   npm run seed:local
-- All books, authors and customers are fictional educational data.

INSERT INTO categories (id, name)
VALUES
    (1, 'Database'),
    (2, 'Programming'),
    (3, 'Artificial Intelligence');

INSERT INTO books (
    id,
    category_id,
    title,
    author,
    description,
    price_cents,
    stock
)
VALUES
    (
        1, 1,
        'Database Systems',
        'Alex Kim',
        'Introduction to relational databases.',
        3900, 5
    ),
    (
        2, 1,
        'Database Design',
        'Sarah Lee',
        'Learn ERD and normalization.',
        3200, 3
    ),
    (
        3, 2,
        'React Basics',
        'John Park',
        'Learn React components and state.',
        2900, 8
    ),
    (
        4, 2,
        'TypeScript Essentials',
        'Anna Smith',
        'Learn typed application development.',
        3500, 7
    ),
    (
        5, 3,
        'Introduction to AI',
        'David Brown',
        'Fundamentals of artificial intelligence.',
        4500, 4
    ),
    (
        6, 1,
        'Advanced SQL',
        'Alex Kim',
        'Learn advanced SQL queries.',
        4200, 0
    );

INSERT INTO customers (id, demo_identifier)
VALUES
    (1, 'demo-student-001'),
    (2, 'demo-student-002');
