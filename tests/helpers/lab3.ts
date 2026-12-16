// Shared client for the Lab 3 fake-adapter test Worker.
//
// Phase C of scripts/test-integration.mjs serves tests/workers/lab3-worker.ts.
// Every AI, Vectorize, Queue and rate-limit call is instrumented there; D1 is
// the real isolated SQLite database.
const BASE = process.env.TEST_BASE_URL;
if (!BASE) throw new Error('Run npm run test:integration (isolated local Worker).');

export const THRESHOLD = 0.6;

export type BookJson = {
  id: number;
  categoryId: number;
  title: string;
  author: string;
  description: string;
  priceCents: number;
  stock: number;
  score?: number;
};

export type EventRow = {
  id: number;
  orderId: number;
  publishedAt: string | null;
  processedAt: string | null;
};

export type SalesRow = {day: string; bookId: number; qtySold: number};

export type TestState = {
  aiCalls: number;
  embedCalls: number;
  genCalls: number;
  queueCalls: number;
  limiterCalls: number;
  messages: {eventId: number}[];
  upserts: {id: string; values: number[]}[];
};

async function json<T>(path: string, init?: RequestInit): Promise<{status: number; body: T}> {
  const response = await fetch(`${BASE}${path}`, init);
  return {status: response.status, body: await response.json() as T};
}

export function post<T>(path: string, body: unknown): Promise<{status: number; body: T}> {
  return json<T>(path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body)
  });
}

export function get<T>(path: string, headers?: Record<string, string>): Promise<{status: number; body: T}> {
  return json<T>(path, {headers});
}

export async function reset(): Promise<void> {
  await post('/api/test/reset', {});
}

export async function configure(body: Record<string, unknown>): Promise<void> {
  await post('/api/test/config', body);
}

export async function state(): Promise<TestState> {
  return (await get<TestState>('/api/test/state')).body;
}

export async function events(): Promise<EventRow[]> {
  return (await get<{events: EventRow[]}>('/api/test/events')).body.events;
}

export async function sales(): Promise<SalesRow[]> {
  return (await get<{sales: SalesRow[]}>('/api/test/sales')).body.sales;
}

export async function eventForOrder(orderId: number): Promise<EventRow> {
  const row = (await events()).find(event => event.orderId === orderId);
  if (!row) throw new Error(`No event for order ${orderId}`);
  return row;
}

let sequence = 0;
// High, run-unique IDs keep the fixed status fixtures (900/901) untouched.
const base = 700000 + Math.floor(Math.random() * 100000) * 10;
export function nextId(): number {
  sequence += 1;
  return base + sequence;
}

export async function createOrder(input: {
  orderId?: number;
  eventId?: number;
  bookId: number;
  qty: number;
  requestKey?: string;
}): Promise<{orderId: number; eventId: number}> {
  const orderId = input.orderId ?? nextId();
  const eventId = input.eventId ?? nextId();
  const response = await post<{ok: boolean; orderId: number; eventId: number}>('/api/test/order', {
    orderId,
    eventId,
    bookId: input.bookId,
    qty: input.qty,
    requestKey: input.requestKey ?? `lab3-${orderId}`
  });
  if (response.status !== 200) throw new Error(`Fixture order failed: ${JSON.stringify(response.body)}`);
  return {orderId, eventId};
}

export async function publish(eventId: number): Promise<boolean> {
  const response = await post<{ok: boolean}>('/api/test/publish', {eventId});
  return response.status === 200 && response.body.ok;
}

export async function drain(): Promise<number> {
  return (await post<{published: number}>('/api/test/drain', {})).body.published;
}

export async function deliver(eventId: number): Promise<{acked: boolean; retried: boolean}> {
  return (await post<{acked: boolean; retried: boolean}>('/api/test/deliver', {eventId})).body;
}

export async function processDirect(eventId: number): Promise<{status: number; outcome: string}> {
  const response = await post<{outcome: string}>('/api/test/process', {eventId});
  return {status: response.status, outcome: response.body.outcome};
}

export async function scheduled(): Promise<void> {
  await post('/api/test/scheduled', {});
}

export async function setPrice(bookId: number, priceCents: number): Promise<void> {
  await post('/api/test/price', {bookId, priceCents});
}

export const saleFor = (rows: SalesRow[], day: string, bookId: number): number =>
  rows.find(row => row.day === day && row.bookId === bookId)?.qtySold ?? 0;
