import {describe, expect, it} from 'vitest';
import {recordResult} from '../helpers/lab2-results';

const BASE = process.env.TEST_BASE_URL;
if (!BASE) throw new Error('Run npm run test:integration (isolated local Worker).');

type PurchaseBody = {
  orderId: number;
  bookId: number;
  qty: number;
  unitPriceCents: number;
  totalCents: number;
  error?: {code?: string; message?: string};
};

async function post(bookId: number, requestKey: string): Promise<{status: number; body: PurchaseBody}> {
  const response = await fetch(`${BASE}/api/orders`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({customerId: 1, bookId, qty: 1, requestKey})
  });
  return {status: response.status, body: await response.json() as PurchaseBody};
}

async function stockOf(bookId: number): Promise<number> {
  const response = await fetch(`${BASE}/api/books/${bookId}`);
  expect(response.status).toBe(200);
  return (await response.json() as {stock: number}).stock;
}

// AC-ORDER-03: 20 independent trials, one book with stock 1 per trial, two
// concurrent requests. Exactly one request may commit.
describe('AC-ORDER-03 — 20-trial concurrency', () => {
  for (let trial = 0; trial < 20; trial++) {
    const bookId = 150 + trial;
    it(`trial ${trial + 1}: exactly one purchase wins for book ${bookId}`, async () => {
      const keyA = `concurrency-${trial}-a-${crypto.randomUUID()}`;
      const keyB = `concurrency-${trial}-b-${crypto.randomUUID()}`;

      const [a, b] = await Promise.all([post(bookId, keyA), post(bookId, keyB)]);
      const statuses = [a.status, b.status].sort((x, y) => x - y);
      expect(statuses).toEqual([201, 409]);

      const winner = a.status === 201 ? a : b;
      const loser = a.status === 409 ? a : b;
      const winnerKey = a.status === 201 ? keyA : keyB;
      const loserKey = a.status === 409 ? keyA : keyB;

      expect(loser.body).toMatchObject({error: {code: 'INSUFFICIENT_STOCK'}});
      expect(winner.body).toMatchObject({bookId, qty: 1});
      expect(await stockOf(bookId)).toBe(0);

      recordResult({suite: 'concurrency', requestKey: winnerKey, bookId, qty: 1, status: 201, orderId: winner.body.orderId});
      recordResult({suite: 'concurrency', requestKey: loserKey, bookId, qty: 1, status: 409, code: 'INSUFFICIENT_STOCK'});

      const replay = await post(bookId, winnerKey);
      expect(replay.status).toBe(200);
      expect(replay.body.orderId).toBe(winner.body.orderId);
      recordResult({suite: 'concurrency', requestKey: winnerKey, bookId, qty: 1, status: 200, orderId: winner.body.orderId});
      expect(await stockOf(bookId)).toBe(0);
    });
  }
});
