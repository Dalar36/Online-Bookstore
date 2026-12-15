import {beforeEach, describe, expect, it} from 'vitest';
import {configure, get, post, reset, setPrice, state} from '../helpers/lab3';

type BookJson = {
  id: number;
  title: string;
  priceCents: number;
  stock: number;
};

type RagBody = {answer?: string; books?: BookJson[]; error?: {code?: string; message?: string}};

const recommendation = (bookIds: number[], answer = 'Verified suggestion.') =>
  JSON.stringify({
    answer,
    recommendations: bookIds.map(bookId => ({bookId, reason: `Reason for ${bookId}`}))
  });

const ask = (question: string) => post<RagBody>('/api/recommendations', {question});

beforeEach(async () => {
  await reset();
  await configure({matches: [{id: '1', score: 0.9}, {id: '2', score: 0.8}]});
});

describe('AC-RAG-01/02 — grounded validation', () => {
  it('keeps only retrieved IDs, removes duplicates and attaches current D1 fields', async () => {
    await configure({
      genResponse: JSON.stringify({
        answer: 'Start with Database Systems.',
        recommendations: [
          {bookId: 1, reason: 'Best first course book.'},
          {bookId: 999, reason: 'Not in the retrieved set.'},
          {bookId: 1, reason: 'Duplicate.'}
        ]
      })
    });
    const response = await ask('Which book should I read first?');
    expect(response.status).toBe(200);
    expect(response.body.answer).toBe('Start with Database Systems.');
    expect(response.body.books?.map(book => book.id)).toEqual([1]);

    const detail = await get<{priceCents: number; stock: number}>('/api/books/1');
    expect(response.body.books?.[0]).toMatchObject({
      priceCents: detail.body.priceCents,
      stock: detail.body.stock
    });
  });

  it('uses the current D1 price even when it changes before rendering', async () => {
    await setPrice(1, 4000);
    try {
      await configure({genResponse: recommendation([1])});
      const response = await ask('database book');
      expect(response.body.books?.[0].priceCents).toBe(4000);
    } finally {
      await setPrice(1, 3900);
    }
  });

  it('recommends an out-of-stock verified book with the real stock 0', async () => {
    await configure({matches: [{id: '6', score: 0.9}], genResponse: recommendation([6])});
    const response = await ask('advanced sql');
    expect(response.status).toBe(200);
    expect(response.body.books?.[0]).toMatchObject({id: 6, stock: 0});
  });
});

describe('AC-RAG-03 — safe no-match paths', () => {
  it('returns the explicit no-match answer without calling generation', async () => {
    await configure({matches: []});
    const response = await ask('nothing matches');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({answer: 'No relevant verified books found.', books: []});
    expect((await state()).genCalls).toBe(0);
  });

  it('returns a safe no-match for malformed model JSON', async () => {
    await configure({genResponse: 'I think you should read something.'});
    const response = await ask('database');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({answer: 'No relevant verified books found.', books: []});
  });

  it('returns a safe no-match when every recommendation ID is invalid', async () => {
    await configure({genResponse: recommendation([999, 998])});
    const response = await ask('database');
    expect(response.status).toBe(200);
    expect(response.body.books).toEqual([]);
    expect(response.body.answer).toBe('No relevant verified books found.');
  });
});

describe('RAG validation and dependency failures', () => {
  it('rejects empty and over-long questions', async () => {
    for (const question of ['', '   ', 'x'.repeat(501)]) {
      const response = await ask(question);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({error: {code: 'INVALID_INPUT'}});
    }
  });

  it('returns 503 without provider text when generation fails', async () => {
    await configure({genError: true});
    const response = await ask('database');
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({error: {code: 'DEPENDENCY_UNAVAILABLE'}});
    expect(JSON.stringify(response.body)).not.toContain('fake');
  });

  it('returns 503 when retrieval fails', async () => {
    await configure({embedError: true});
    const response = await ask('database');
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({error: {code: 'DEPENDENCY_UNAVAILABLE'}});
  });
});

describe('AC-SEC-01 — AI rate limit before spending AI resources', () => {
  it('returns 429 for the request over the limit and makes no AI call for it', async () => {
    await reset();
    await configure({matches: [{id: '1', score: 0.9}], limiterLimit: 1});

    const first = await get<{books: BookJson[]}>('/api/books/semantic?q=database');
    expect(first.status).toBe(200);
    const afterFirst = await state();

    const rejected = await ask('database');
    expect(rejected.status).toBe(429);
    expect(rejected.body).toMatchObject({error: {code: 'RATE_LIMITED'}});
    const afterRejected = await state();

    expect(afterRejected.embedCalls).toBe(afterFirst.embedCalls);
    expect(afterRejected.genCalls).toBe(afterFirst.genCalls);
    expect(afterRejected.genCalls).toBe(0);
    expect(afterRejected.limiterCalls).toBeGreaterThan(afterFirst.limiterCalls);
  });
});
