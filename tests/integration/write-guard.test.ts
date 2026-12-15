import {describe, expect, it} from 'vitest';
import {recordResult} from '../helpers/lab2-results';

const BASE = process.env.TEST_BASE_URL;
if (!BASE) throw new Error('Run npm run test:integration (isolated local Worker).');

const key = (label: string) => `guard-${label}-${crypto.randomUUID()}`;

describe('AC-ORDER-08 — write guard', () => {
  it('rejects a valid purchase with WRITES_DISABLED and does not parse the body', async () => {
    const requestKey = key('valid');
    const response = await fetch(`${BASE}/api/orders`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({customerId: 1, bookId: 140, qty: 1, requestKey})
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({error: {code: 'WRITES_DISABLED'}});
    recordResult({suite: 'write-guard', requestKey, bookId: 140, qty: 1, status: 403, code: 'WRITES_DISABLED'});
  });

  it('rejects an invalid body with the same guard, not INVALID_INPUT', async () => {
    const requestKey = key('invalid');
    const response = await fetch(`${BASE}/api/orders`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: 'not json'
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({error: {code: 'WRITES_DISABLED'}});
    recordResult({suite: 'write-guard', requestKey, bookId: 140, qty: 1, status: 403, code: 'WRITES_DISABLED'});
  });

  it('keeps the catalog and stock readable while writes are disabled', async () => {
    const response = await fetch(`${BASE}/api/books/140`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({id: 140, stock: 5});
    const search = await fetch(`${BASE}/api/books/search?q=database`);
    expect(search.status).toBe(200);
  });
});
