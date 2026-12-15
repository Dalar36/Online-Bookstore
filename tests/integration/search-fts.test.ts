import {describe, expect, it} from 'vitest';
import {recordResult} from '../helpers/lab2-results';

const BASE = process.env.TEST_BASE_URL;
if (!BASE) throw new Error('Run npm run test:integration (isolated local Worker).');

type BookJson = {id: number; stock: number};
type BooksBody = {books: BookJson[]};

async function search(query: string, mode?: string): Promise<{status: number; body: BooksBody & {error?: {code?: string}}}> {
  const params = new URLSearchParams({q: query});
  if (mode !== undefined) params.set('mode', mode);
  const response = await fetch(`${BASE}/api/books/search?${params.toString()}`);
  return {status: response.status, body: await response.json() as BooksBody & {error?: {code?: string}}};
}

describe('AC-FTS-01 / 06 — FTS5 search and LIKE regression', () => {
  it('keeps mode=like as the default and returns the same ids', async () => {
    const result = await search('database');
    expect(result.status).toBe(200);
    expect(result.body.books.map(book => book.id)).toEqual([1, 2]);
  });

  it('returns the same result set in full-text mode', async () => {
    const like = await search('database', 'like');
    const fts = await search('database', 'fts');
    expect(fts.status).toBe(200);
    expect(fts.body.books.map(book => book.id).sort((a, b) => a - b))
      .toEqual(like.body.books.map(book => book.id).sort((a, b) => a - b));
  });

  it('matches author tokens in full-text mode', async () => {
    const result = await search('alex', 'fts');
    expect(result.status).toBe(200);
    expect(result.body.books.map(book => book.id).sort((a, b) => a - b)).toEqual([1, 6]);
  });

  it('does not stem: databases does not match database', async () => {
    const result = await search('databases', 'fts');
    expect(result.status).toBe(200);
    expect(result.body.books).toEqual([]);
  });

  it('treats a punctuation-only query as an empty result, not an error', async () => {
    const result = await search('!!!', 'fts');
    expect(result.status).toBe(200);
    expect(result.body).toEqual({books: []});
  });

  it('rejects an unknown mode with INVALID_INPUT', async () => {
    const result = await search('database', 'bogus');
    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({error: {code: 'INVALID_INPUT'}});
  });

  it('rejects an empty query in both modes', async () => {
    for (const mode of ['like', 'fts']) {
      const result = await search('   ', mode);
      expect(result.status).toBe(400);
      expect(result.body).toMatchObject({error: {code: 'INVALID_INPUT'}});
    }
  });
});

describe('AC-FTS-05 — the index reads current stock from books', () => {
  it('reflects a purchase stock change without rebuilding the index', async () => {
    const requestKey = `fts-stock-${crypto.randomUUID()}`;
    const purchase = await fetch(`${BASE}/api/orders`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({customerId: 1, bookId: 1, qty: 1, requestKey})
    });
    expect(purchase.status).toBe(201);
    const receipt = await purchase.json() as {orderId: number};
    recordResult({suite: 'search-fts', requestKey, bookId: 1, qty: 1, status: 201, orderId: receipt.orderId});

    const result = await search('database', 'fts');
    expect(result.status).toBe(200);
    const book = result.body.books.find(item => item.id === 1);
    expect(book).toBeDefined();
    expect(book?.stock).toBe(4);
  });
});
