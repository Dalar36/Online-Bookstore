import {describe, expect, it} from 'vitest';

const BASE = process.env.TEST_BASE_URL;
if (!BASE) throw new Error('Run npm run test:integration (isolated local Worker).');

type BookJson = {
  id: number;
  categoryId: number;
  title: string;
  author: string;
  description: string;
  priceCents: number;
  stock: number;
};

type BooksBody = {books: BookJson[]};

const search = async (query: string) => {
  const response = await fetch(`${BASE}/api/books/search?q=${encodeURIComponent(query)}`);
  return {response, body: await response.json() as BooksBody};
};

describe('AC-SEARCH — keyword search contract', () => {
  it('AC-SEARCH-01: q=database returns the matching title/author books', async () => {
    const {response, body} = await search('database');
    expect(response.status).toBe(200);
    expect(body.books.map(book => book.id)).toEqual([1, 2]);
  });

  it('AC-SEARCH-02: upper case DATABASE returns the identical body', async () => {
    const lower = await search('database');
    const upper = await search('DATABASE');
    expect(upper.response.status).toBe(200);
    expect(upper.body).toEqual(lower.body);
  });

  it('AC-SEARCH-03: an unmatched keyword returns HTTP 200 and an empty list', async () => {
    const {response, body} = await search('unknownxyz');
    expect(response.status).toBe(200);
    expect(body).toEqual({books: []});
  });

  it('AC-SEARCH-04: 12 matching books are limited to the first 10 by id', async () => {
    const {response, body} = await search('fixture');
    expect(response.status).toBe(200);
    expect(body.books).toHaveLength(10);
    expect(body.books.map(book => book.id)).toEqual([101, 102, 103, 104, 105, 106, 107, 108, 109, 110]);
  });

  it('AC-SEARCH-05: empty, missing and over-long queries return HTTP 400', async () => {
    for (const url of [
      `${BASE}/api/books/search?q=`,
      `${BASE}/api/books/search`,
      `${BASE}/api/books/search?q=${'a'.repeat(101)}`
    ]) {
      const response = await fetch(url);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({error: {code: 'INVALID_INPUT'}});
    }
  });

  it('AC-SEARCH-06: surrounding whitespace is trimmed (CHG-001)', async () => {
    const padded = await search('  database  ');
    const plain = await search('database');
    expect(padded.response.status).toBe(200);
    expect(padded.body).toEqual(plain.body);
    expect(padded.body.books.map(book => book.id)).toEqual([1, 2]);
  });

  it('AC-SEARCH-06b: a whitespace-only query is rejected (CHG-001)', async () => {
    const {response, body} = await search('   ');
    expect(response.status).toBe(400);
    expect(body).toMatchObject({error: {code: 'INVALID_INPUT'}});
  });

  it('AC-SEARCH-06c: internal spaces are preserved (CHG-001)', async () => {
    const {response, body} = await search('alex kim');
    expect(response.status).toBe(200);
    expect(body.books.map(book => book.id)).toEqual([1, 6]);
  });

  it('T-09: %, _ and ! are literal characters, not wildcards', async () => {
    expect((await search('100%')).body.books.map(book => book.id)).toEqual([120]);
    expect((await search('A_B')).body.books.map(book => book.id)).toEqual([122]);
    expect((await search('wow!')).body.books.map(book => book.id)).toEqual([124]);
  });

  it('matches title or author, so an author-only keyword works', async () => {
    expect((await search('Alex Kim')).body.books.map(book => book.id)).toEqual([1, 6]);
  });

  it('the exact search route is not parsed as a book id', async () => {
    const {response, body} = await search('1');
    expect(response.status).toBe(200);
    expect(Array.isArray(body.books)).toBe(true);
  });
});

describe('Catalog read endpoints', () => {
  it('returns the three categories ordered by id', async () => {
    const response = await fetch(`${BASE}/api/categories`);
    expect(response.status).toBe(200);
    const body = await response.json() as {categories: {id: number; name: string}[]};
    expect(body.categories.map(category => category.id)).toEqual([1, 2, 3]);
  });

  it('returns the seeded catalog with camelCase fields and real prices', async () => {
    const response = await fetch(`${BASE}/api/books`);
    expect(response.status).toBe(200);
    const body = await response.json() as BooksBody;
    const seeded = body.books.filter(book => book.id <= 6);
    expect(seeded.map(book => book.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(seeded[0]).toMatchObject({id: 1, title: 'Database Systems', priceCents: 3900, stock: 5});
    expect(seeded[5]).toMatchObject({id: 6, title: 'Advanced SQL', stock: 0});
  });

  it('returns one book by id', async () => {
    const response = await fetch(`${BASE}/api/books/1`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({id: 1, priceCents: 3900});
  });

  it('returns 404 for an unknown book and 400 for a non-numeric id', async () => {
    const missing = await fetch(`${BASE}/api/books/99999`);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({error: {code: 'BOOK_NOT_FOUND'}});

    const invalid = await fetch(`${BASE}/api/books/abc`);
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({error: {code: 'INVALID_INPUT'}});
  });
});

describe('AC-UI-02 — API result equals direct SQL result', () => {
  it('returns the same ids as the recorded D1 query for database', async () => {
    // Recorded in evidence/sql/lab1-search.txt:
    // SELECT id FROM books WHERE LOWER(title) LIKE '%database%'
    //   OR LOWER(author) LIKE '%database%' ORDER BY id LIMIT 10;  -> 1, 2
    const {body} = await search('database');
    expect(body.books.map(book => book.id)).toEqual([1, 2]);
  });
});
