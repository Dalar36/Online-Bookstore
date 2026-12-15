import {describe, expect, it} from 'vitest';
import {deliver, eventForOrder, get, nextId, post, reset} from '../helpers/lab3';

const BASE = process.env.TEST_BASE_URL;
if (!BASE) throw new Error('Run npm run test:integration (isolated local Worker).');

type StatusBody = {status?: 'pending' | 'processed'; error?: {code?: string; message?: string}};

const statusRequest = (id: string, key?: string) => {
  const response = fetch(`${BASE}/api/orders/${id}/status`, {
    headers: key === undefined ? undefined : {'X-Request-Key': key}
  });
  return response.then(async value => ({status: value.status, text: await value.text()}));
};

describe('AC-EVT-05 — request-key-scoped status', () => {
  it('returns pending for a committed but unconsumed fixture order', async () => {
    const response = await get<StatusBody>('/api/orders/900/status', {'X-Request-Key': 'lab3-status-pending'});
    expect(response.status).toBe(200);
    expect(response.body).toEqual({status: 'pending'});
  });

  it('returns processed for a consumed fixture order', async () => {
    const response = await get<StatusBody>('/api/orders/901/status', {'X-Request-Key': 'lab3-status-processed'});
    expect(response.status).toBe(200);
    expect(response.body).toEqual({status: 'processed'});
  });

  it('moves a new purchase from pending to processed after consumption', async () => {
    await reset();
    const requestKey = `lab3-status-${nextId()}`;
    const purchase = await post<{orderId: number}>('/api/orders', {
      customerId: 1,
      bookId: 2,
      qty: 1,
      requestKey
    });
    expect(purchase.status).toBe(201);

    const pending = await get<StatusBody>(`/api/orders/${purchase.body.orderId}/status`, {'X-Request-Key': requestKey});
    expect(pending.status).toBe(200);
    expect(pending.body).toEqual({status: 'pending'});

    const event = await eventForOrder(purchase.body.orderId);
    expect(await deliver(event.id)).toEqual({acked: true, retried: false});

    const processed = await get<StatusBody>(`/api/orders/${purchase.body.orderId}/status`, {'X-Request-Key': requestKey});
    expect(processed.status).toBe(200);
    expect(processed.body).toEqual({status: 'processed'});
  });

  it('returns one identical 404 body for wrong, missing, unknown and malformed lookups', async () => {
    const bodies = [
      await statusRequest('900', 'wrong-key'),
      await statusRequest('900'),
      await statusRequest('99999', 'lab3-status-pending'),
      await statusRequest('abc', 'lab3-status-pending')
    ];
    for (const body of bodies) {
      expect(body.status).toBe(404);
      expect(JSON.parse(body.text)).toMatchObject({error: {code: 'ORDER_NOT_FOUND'}});
    }
    expect(new Set(bodies.map(body => body.text)).size).toBe(1);
  });
});
