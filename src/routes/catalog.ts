import {apiError} from '../http';
import {BOOK_COLUMNS, type BookRow} from '../services/books';
import {searchFts} from '../services/search';

const MAX_QUERY_LENGTH = 100;

export async function getBooks(db: D1Database): Promise<Response> {
  const {results} = await db.prepare(`
    SELECT ${BOOK_COLUMNS}
    FROM books
    ORDER BY id
  `).all<BookRow>();
  return Response.json({books: results});
}

export async function getCategories(db: D1Database): Promise<Response> {
  const {results} = await db.prepare(`
    SELECT id, name
    FROM categories
    ORDER BY id
  `).all<{id: number; name: string}>();
  return Response.json({categories: results});
}

export async function getBook(db: D1Database, id: number): Promise<Response> {
  if (!Number.isSafeInteger(id) || id <= 0) {
    return apiError(400, 'INVALID_INPUT', 'Invalid book ID.');
  }
  const book = await db.prepare(`
    SELECT ${BOOK_COLUMNS}
    FROM books
    WHERE id = ?
  `).bind(id).first<BookRow>();
  if (!book) return apiError(404, 'BOOK_NOT_FOUND', 'Book not found.');
  return Response.json(book);
}

export async function searchBooks(
  db: D1Database,
  query: string | null,
  mode: string
): Promise<Response> {
  if (mode !== 'like' && mode !== 'fts') {
    return apiError(400, 'INVALID_INPUT', 'Search mode must be like or fts.');
  }
  // CHG-001 (approved 2026-12-02): surrounding whitespace is ignored before
  // validation, so an accidental leading/trailing space does not hide results
  // and a whitespace-only query is invalid input. Internal spaces are kept.
  const keyword = query === null ? null : query.trim();
  if (keyword === null || keyword.length === 0 || keyword.length > MAX_QUERY_LENGTH) {
    return apiError(400, 'INVALID_INPUT', 'Search query must contain 1-100 characters.');
  }
  if (mode === 'fts') {
    const books = await searchFts(db, keyword);
    return Response.json({books});
  }
  // Treat %, _ and the escape character itself as literal characters.
  const escaped = keyword.replace(/[!%_]/g, char => `!${char}`);
  const pattern = `%${escaped.toLowerCase()}%`;
  const {results} = await db.prepare(`
    SELECT ${BOOK_COLUMNS}
    FROM books
    WHERE LOWER(title) LIKE ? ESCAPE '!'
       OR LOWER(author) LIKE ? ESCAPE '!'
    ORDER BY id
    LIMIT 10
  `).bind(pattern, pattern).all<BookRow>();
  return Response.json({books: results});
}
