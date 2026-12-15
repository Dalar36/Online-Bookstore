import {describe, expect, it} from 'vitest';
import {recordResult} from '../helpers/lab2-results';

const BASE = process.env.TEST_BASE_URL;
if (!BASE) throw new Error('Run npm run test:integration (isolated local Worker).');

type Receipt = {
  orderId: number;
  bookId: number;
  qty: number;
  unitPriceCents: number;
  totalCents: number;
};

const key = (label: string) => `orders-${label}-${crypto.randomUUID()}`;

async function post(body: unknown): Promise<{status: number; body: Receipt & {error?: {code?: string; message?: string}}}> {
  const response = await fetch(`${BASE}/api/orders`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
  return {status: response.status, body: await response.json() as Receipt & {error?: {code?: string; message?: string}}};
}

async function stockOf(bookId: number): Promise<number> {
  const response = await fetch(`${BASE}/api/books/${bookId}`);
  expect(response.status).toBe(200);
  return (await response.json() as {stock: number}).stock;
}

describe('AC-ORDER-01 / 02 — atomic purchase and replay', () => {
  it('creates one order, stores the purchase price and decrements stock once', async () => {
    const requestKey = key('success');
    const payload = {customerId: 1, bookId: 140, qty: 2, requestKey};

    const first = await post(payload);
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({bookId: 140, qty: 2, unitPriceCents: 2500, totalCents: 5000});
    expect(typeof first.body.orderId).toBe('number');
    recordResult({suite: 'orders', requestKey, bookId: 140, qty: 2, status: 201, orderId: first.body.orderId});
    expect(await stockOf(140)).toBe(3);

    const replay = await post(payload);
    expect(replay.status).toBe(200);
    expect(replay.body).toEqual(first.body);
    recordResult({suite: 'orders', requestKey, bookId: 140, qty: 2, status: 200, orderId: first.body.orderId});
    expect(await stockOf(140)).toBe(3);
  });

  it('rejects a changed payload for an existing request key', async () => {
    const requestKey = key('conflict');
    const first = await post({customerId: 1, bookId: 147, qty: 1, requestKey});
    expect(first.status).toBe(201);
    recordResult({suite: 'orders', requestKey, bookId: 147, qty: 1, status: 201, orderId: first.body.orderId});
    expect(await stockOf(147)).toBe(1);

    const conflict = await post({customerId: 1, bookId: 147, qty: 2, requestKey});
    expect(conflict.status).toBe(409);
    expect(conflict.body).toMatchObject({error: {code: 'IDEMPOTENCY_CONFLICT'}});
    recordResult({suite: 'orders', requestKey, bookId: 147, qty: 2, status: 409, code: 'IDEMPOTENCY_CONFLICT'});
    expect(await stockOf(147)).toBe(1);
  });
});

describe('AC-ORDER-04 — D1 is the price authority', () => {
  it('ignores a client-supplied price and uses books.price_cents', async () => {
    const requestKey = key('price');
    const result = await post({
      customerId: 1,
      bookId: 141,
      qty: 1,
      requestKey,
      priceCents: 1,
      unitPriceCents: 1,
      totalCents: 1
    });
    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({bookId: 141, qty: 1, unitPriceCents: 1500, totalCents: 1500});
    recordResult({suite: 'orders', requestKey, bookId: 141, qty: 1, status: 201, orderId: result.body.orderId});
  });
});

describe('AC-ORDER-05 — unknown references', () => {
  it('returns CUSTOMER_NOT_FOUND and writes nothing', async () => {
    const requestKey = key('customer');
    const result = await post({customerId: 999999, bookId: 144, qty: 1, requestKey});
    expect(result.status).toBe(404);
    expect(result.body).toMatchObject({error: {code: 'CUSTOMER_NOT_FOUND'}});
    recordResult({suite: 'orders', requestKey, bookId: 144, qty: 1, status: 404, code: 'CUSTOMER_NOT_FOUND'});
    expect(await stockOf(144)).toBe(1);
  });

  it('returns BOOK_NOT_FOUND and writes nothing', async () => {
    const requestKey = key('book');
    const result = await post({customerId: 1, bookId: 999999, qty: 1, requestKey});
    expect(result.status).toBe(404);
    expect(result.body).toMatchObject({error: {code: 'BOOK_NOT_FOUND'}});
    recordResult({suite: 'orders', requestKey, bookId: 999999, qty: 1, status: 404, code: 'BOOK_NOT_FOUND'});
  });
});

describe('AC-ORDER-06 / 07 — stock integrity', () => {
  it('rejects a quantity above stock and leaves stock unchanged', async () => {
    const requestKey = key('insufficient');
    const result = await post({customerId: 1, bookId: 143, qty: 3, requestKey});
    expect(result.status).toBe(409);
    expect(result.body).toMatchObject({error: {code: 'INSUFFICIENT_STOCK'}});
    recordResult({suite: 'orders', requestKey, bookId: 143, qty: 3, status: 409, code: 'INSUFFICIENT_STOCK'});
    expect(await stockOf(143)).toBe(2);
  });

  it('rejects a sold-out book', async () => {
    const requestKey = key('soldout');
    const result = await post({customerId: 1, bookId: 142, qty: 1, requestKey});
    expect(result.status).toBe(409);
    expect(result.body).toMatchObject({error: {code: 'INSUFFICIENT_STOCK'}});
    recordResult({suite: 'orders', requestKey, bookId: 142, qty: 1, status: 409, code: 'INSUFFICIENT_STOCK'});
    expect(await stockOf(142)).toBe(0);
  });
});

describe('AC-ORDER-09 — input validation and the error envelope', () => {
  const invalid: {name: string; body: unknown}[] = [
    {name: 'qty zero', body: {customerId: 1, bookId: 146, qty: 0, requestKey: key('qty0')}},
    {name: 'qty negative', body: {customerId: 1, bookId: 146, qty: -1, requestKey: key('qtyneg')}},
    {name: 'qty float', body: {customerId: 1, bookId: 146, qty: 1.5, requestKey: key('qtyfloat')}},
    {name: 'customer string', body: {customerId: '1', bookId: 146, qty: 1, requestKey: key('custr')}},
    {name: 'book zero', body: {customerId: 1, bookId: 0, qty: 1, requestKey: key('book0')}},
    {name: 'missing key', body: {customerId: 1, bookId: 146, qty: 1}},
    {name: 'empty key', body: {customerId: 1, bookId: 146, qty: 1, requestKey: ''}},
    {name: 'padded key', body: {customerId: 1, bookId: 146, qty: 1, requestKey: '  padded  '}},
    {name: 'long key', body: {customerId: 1, bookId: 146, qty: 1, requestKey: 'a'.repeat(129)}}
  ];

  for (const item of invalid) {
    it(`rejects ${item.name}`, async () => {
      const requestKey = (item.body as {requestKey?: string}).requestKey ?? `orders-invalid-${crypto.randomUUID()}`;
      const result = await post(item.body);
      expect(result.status).toBe(400);
      expect(result.body).toMatchObject({error: {code: 'INVALID_INPUT'}});
      expect(typeof result.body.error?.message).toBe('string');
      recordResult({suite: 'orders', requestKey, bookId: 146, qty: 1, status: 400, code: 'INVALID_INPUT'});
    });
  }

  it('rejects a non-JSON body', async () => {
    const requestKey = `orders-invalid-json-${crypto.randomUUID()}`;
    const result = await post('not json');
    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({error: {code: 'INVALID_INPUT'}});
    recordResult({suite: 'orders', requestKey, bookId: 146, qty: 1, status: 400, code: 'INVALID_INPUT'});
  });
});
