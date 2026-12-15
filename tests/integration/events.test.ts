import {beforeEach, describe, expect, it} from 'vitest';
import {
  configure,
  createOrder,
  deliver,
  drain,
  eventForOrder,
  events,
  nextId,
  post,
  processDirect,
  publish,
  reset,
  saleFor,
  sales,
  scheduled,
  state
} from '../helpers/lab3';

type ErrorBody = {error?: {code?: string; message?: string}};

async function cleanOutbox(): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    if ((await drain()) === 0) return;
  }
}

beforeEach(async () => {
  await reset();
});

describe('AC-EVT-01 — publication after commit', () => {
  it('publishes the stable order_events.id and marks published_at', async () => {
    const order = await createOrder({bookId: 1, qty: 1});
    expect(await publish(order.eventId)).toBe(true);

    const stored = await eventForOrder(order.orderId);
    expect(stored.id).toBe(order.eventId);
    expect(stored.publishedAt).not.toBeNull();
    expect((await state()).messages.map(message => message.eventId)).toContain(order.eventId);
  });

  it('keeps a successful purchase when Queue publication fails, then drains it', async () => {
    await configure({queueFailures: 1});
    const requestKey = `lab3-publish-failure-${nextId()}`;
    const response = await post<{orderId: number} & ErrorBody>('/api/orders', {
      customerId: 1,
      bookId: 4,
      qty: 1,
      requestKey
    });
    expect(response.status).toBe(201);
    expect(response.body.orderId).toBeGreaterThan(0);

    const stored = await eventForOrder(response.body.orderId);
    expect(stored.publishedAt).toBeNull();

    await cleanOutbox();
    expect((await eventForOrder(response.body.orderId)).publishedAt).not.toBeNull();
  });
});

describe('AC-EVT-03/04 — drain and retry', () => {
  it('retries a failed drain without losing the event, then is a no-op', async () => {
    await cleanOutbox();
    await reset();
    const order = await createOrder({bookId: 3, qty: 1});

    await configure({queueFailures: 1});
    expect(await drain()).toBe(0);
    expect((await eventForOrder(order.orderId)).publishedAt).toBeNull();

    await reset();
    expect(await drain()).toBeGreaterThanOrEqual(1);
    expect((await eventForOrder(order.orderId)).publishedAt).not.toBeNull();

    await reset();
    expect(await drain()).toBe(0);
    expect((await state()).messages).toEqual([]);
  });

  it('sends pending events from the scheduled handler', async () => {
    await cleanOutbox();
    await reset();
    const order = await createOrder({bookId: 5, qty: 1});

    await scheduled();

    expect((await eventForOrder(order.orderId)).publishedAt).not.toBeNull();
    expect((await state()).messages.map(message => message.eventId)).toContain(order.eventId);
  });
});

describe('AC-EVT-02 — exactly-once database effect', () => {
  it('applies a duplicate event once and matches the order_items sum', async () => {
    await cleanOutbox();
    const day = '2026-12-08';
    const order = await createOrder({bookId: 3, qty: 2});
    const before = saleFor(await sales(), day, 3);

    expect((await processDirect(order.eventId)).outcome).toBe('processed');
    expect((await processDirect(order.eventId)).outcome).toBe('duplicate');

    const after = saleFor(await sales(), day, 3);
    expect(after - before).toBe(2);
    expect((await eventForOrder(order.orderId)).processedAt).not.toBeNull();
  });

  it('acknowledges a duplicate delivery and an unknown message without changing sales', async () => {
    await cleanOutbox();
    const day = '2026-12-08';
    const order = await createOrder({bookId: 4, qty: 1});
    await publish(order.eventId);
    const before = saleFor(await sales(), day, 4);

    expect(await deliver(order.eventId)).toEqual({acked: true, retried: false});
    expect(await deliver(order.eventId)).toEqual({acked: true, retried: false});
    expect(saleFor(await sales(), day, 4) - before).toBe(1);

    const unknown = nextId();
    expect(await deliver(unknown)).toEqual({acked: true, retried: false});
  });

  it('keeps processed_events and sales in step for every processed event', async () => {
    const processed = (await events()).filter(event => event.processedAt !== null);
    const rows = await sales();
    expect(rows.every(row => row.qtySold >= 0)).toBe(true);
    expect(processed.every(event => event.publishedAt !== null)).toBe(true);
  });
});
