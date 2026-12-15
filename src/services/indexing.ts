import {DependencyError} from '../http';
import {BOOK_COLUMNS, type BookRow} from './books';
import {embedText} from './embeddings';

const UPSERT_BATCH = 50;

// Development-only index rebuild. Reads D1 books, embeds title/author/
// description and upserts String(book.id). Price/stock are never embedded.
export async function reindexBooks(env: Env): Promise<number> {
  const {results} = await env.DB.prepare(`
    SELECT ${BOOK_COLUMNS}
    FROM books
    ORDER BY id
  `).all<BookRow>();
  if (results.length === 0) return 0;

  const vectorize = env.VECTORIZE as unknown as {
    upsert(records: {id: string; values: number[]}[]): Promise<unknown>;
  };

  let indexed = 0;
  for (let offset = 0; offset < results.length; offset += UPSERT_BATCH) {
    const batch = results.slice(offset, offset + UPSERT_BATCH);
    const records: {id: string; values: number[]}[] = [];
    for (const book of batch) {
      const text = [book.title, book.author, book.description].join('. ');
      const values = await embedText(env, text);
      records.push({id: String(book.id), values});
    }
    try {
      await vectorize.upsert(records);
    } catch (error) {
      console.error('Vectorize upsert failed', error instanceof Error ? error.message : 'unknown');
      throw new DependencyError('Vector indexing is unavailable.');
    }
    indexed += records.length;
  }
  return indexed;
}
