import {BOOK_COLUMNS_B, type BookRow} from './books';

// Build a safe FTS5 expression from user input. Only Unicode letters and
// digits survive tokenization; every token is quoted and the tokens are joined
// with AND. The result is bound as a parameter, so user input can never become
// raw FTS5 syntax (OR, NEAR, *, ^, quotes, column filters).
export function buildFtsQuery(input: string): string {
  const tokens = input.trim().match(/[\p{L}\p{N}]+/gu) ?? [];
  return tokens.map(token => `"${token}"`).join(' AND ');
}

export async function searchFts(db: D1Database, input: string): Promise<BookRow[]> {
  const query = buildFtsQuery(input);
  // A punctuation-only query has no tokens; return no matches without running
  // MATCH, which would otherwise receive an empty expression.
  if (!query) return [];
  const {results} = await db.prepare(`
    SELECT ${BOOK_COLUMNS_B}
    FROM books_fts
    JOIN books b ON b.id = books_fts.rowid
    WHERE books_fts MATCH ?
    ORDER BY bm25(books_fts), b.id
    LIMIT 10
  `).bind(query).all<BookRow>();
  return results;
}
