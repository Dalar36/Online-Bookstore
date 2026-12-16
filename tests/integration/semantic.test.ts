import {beforeEach, describe, expect, it} from 'vitest';
import {configure, get, reset, setPrice} from '../helpers/lab3';

type BookJson = {
  id: number;
  title: string;
  priceCents: number;
  stock: number;
  score: number;
};

type Semantic = {books: BookJson[]; error?: {code?: string; message?: string}};

const matches = [
  {id: '2', score: 0.91},
  {id: '999', score: 0.88},
  {id: '1', score: 0.85},
  {id: 'invalid', score: 0.80},
  {id: '4', score: 0.55},
  {id: '3', score: 0.40}
];

const search = (query: string) => get<Semantic>(`/api/books/semantic?q=${encodeURIComponent(query)}`);

beforeEach(async () => {
  await reset();
  await configure({matches});
});

describe('AC-SEM-01 — ranked D1 hydration', () => {
  it('returns existing books in Vectorize score order and drops stale/malformed IDs', async () => {
    const response = await search('relational database design');
    expect(response.status).toBe(200);
    expect(response.body.books.map(book => book.id)).toEqual([2, 1]);
    expect(response.body.books.map(book => book.score)).toEqual([0.91, 0.85]);
    expect(response.body.books.every(book => book.title.length > 0)).toBe(true);
  });

  it('drops matches below the approved 0.6 threshold', async () => {
    const ids = (await search('relational database design')).body.books.map(book => book.id);
    expect(ids).not.toContain(3);
    expect(ids).not.toContain(4);
  });

  it('returns current D1 price and stock instead of indexed metadata', async () => {
    await setPrice(2, 3300);
    try {
      const book = (await search('database')).body.books.find(item => item.id === 2);
      expect(book).toMatchObject({priceCents: 3300});
      const detail = await get<{priceCents: number; stock: number}>('/api/books/2');
      expect(book).toMatchObject({priceCents: detail.body.priceCents, stock: detail.body.stock});
    } finally {
      await setPrice(2, 3200);
    }
  });
});

describe('AC-SEM-02 — validation and dependency failures', () => {
  it('rejects empty, whitespace-only and over-long queries', async () => {
    for (const query of ['', '   ', 'x'.repeat(501)]) {
      const response = await search(query);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({error: {code: 'INVALID_INPUT'}});
    }
  });

  it('returns 503 without provider text when embedding fails', async () => {
    await configure({embedError: true});
    const response = await search('database');
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({error: {code: 'DEPENDENCY_UNAVAILABLE'}});
    expect(JSON.stringify(response.body)).not.toContain('fake');
  });

  it('returns 503 without provider text when Vectorize fails', async () => {
    await configure({vectorError: true});
    const response = await search('database');
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({error: {code: 'DEPENDENCY_UNAVAILABLE'}});
    expect(JSON.stringify(response.body)).not.toContain('fake');
  });

  it('returns an empty list when every match is filtered out', async () => {
    await configure({matches: [{id: '999', score: 0.99}, {id: '3', score: 0.1}]});
    const response = await search('nothing relevant');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({books: []});
  });
});
