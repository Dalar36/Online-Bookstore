// Shared SQL column lists for the authoritative books table.
//
// `BOOK_COLUMNS` is for queries with a single `books` table.
// `BOOK_COLUMNS_B` is for joins where `title`/`author` also exist in another
// table (for example books_fts); every column is qualified with `b.`.
export const BOOK_COLUMNS = `
  id,
  category_id AS categoryId,
  title,
  author,
  description,
  price_cents AS priceCents,
  stock
`;

export const BOOK_COLUMNS_B = `
  b.id,
  b.category_id AS categoryId,
  b.title,
  b.author,
  b.description,
  b.price_cents AS priceCents,
  b.stock
`;

export type BookRow = {
  id: number;
  categoryId: number;
  title: string;
  author: string;
  description: string;
  priceCents: number;
  stock: number;
};
