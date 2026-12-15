// Test-only Worker for Lab 3. It wraps the real Worker and replaces the AI,
// Vectorize, Queue and rate-limit bindings with instrumented fakes, then adds
// /api/test/* hooks. This file is never a deployment entry point.
import worker from '../../src/index';
import {processOrderEvent} from '../../src/queue/consumer';
import {drainOutbox, publishOrderEvent} from '../../src/services/outbox';

type Match = {id: string; score: number};

const initial = {
  matches: [] as Match[],
  genResponse: '{"answer":"Verified suggestion.","recommendations":[]}',
  embedError: false,
  genError: false,
  vectorError: false,
  queueFailures: 0,
  limiterLimit: 1000,
  aiCalls: 0,
  embedCalls: 0,
  genCalls: 0,
  queueCalls: 0,
  limiterCalls: 0,
  messages: [] as {eventId: number}[],
  upserts: [] as {id: string; values: number[]}[],
  limits: new Map<string, number>()
};

const state = {
  ...initial,
  matches: [...initial.matches],
  messages: [...initial.messages],
  upserts: [...initial.upserts],
  limits: new Map<string, number>()
};

function reset(): void {
  state.matches = [];
  state.genResponse = initial.genResponse;
  state.embedError = false;
  state.genError = false;
  state.vectorError = false;
  state.queueFailures = 0;
  state.limiterLimit = initial.limiterLimit;
  state.aiCalls = 0;
  state.embedCalls = 0;
  state.genCalls = 0;
  state.queueCalls = 0;
  state.limiterCalls = 0;
  state.messages = [];
  state.upserts = [];
  state.limits = new Map();
}

const fakeAI = {
  async run(model: string): Promise<unknown> {
    state.aiCalls += 1;
    if (model.includes('bge')) {
      state.embedCalls += 1;
      if (state.embedError) throw new Error('fake embedding failure');
      return {data: [new Array(384).fill(0.01)]};
    }
    state.genCalls += 1;
    if (state.genError) throw new Error('fake generation failure');
    return {response: state.genResponse};
  }
} as unknown as Env['AI'];

const fakeVectorize = {
  async query(): Promise<unknown> {
    if (state.vectorError) throw new Error('fake vectorize failure');
    return {matches: state.matches};
  },
  async upsert(records: {id: string; values: number[]}[]): Promise<unknown> {
    state.upserts.push(...records);
    return {count: records.length};
  }
} as unknown as Env['VECTORIZE'];

const fakeQueue = {
  async send(body: {eventId: number}): Promise<void> {
    state.queueCalls += 1;
    if (state.queueFailures > 0) {
      state.queueFailures -= 1;
      throw new Error('fake queue failure');
    }
    state.messages.push(body);
  }
} as unknown as Env['ORDER_QUEUE'];

const fakeLimiter = {
  async limit({key}: {key: string}): Promise<{success: boolean}> {
    state.limiterCalls += 1;
    const count = (state.limits.get(key) ?? 0) + 1;
    state.limits.set(key, count);
    return {success: count <= state.limiterLimit};
  }
} as unknown as Env['AI_LIMITER'];

type TestEnv = Env & {TEST_HOOKS?: string};

function testEnv(env: Env): TestEnv {
  return {
    ...env,
    AI: fakeAI,
    VECTORIZE: fakeVectorize,
    ORDER_QUEUE: fakeQueue,
    AI_LIMITER: fakeLimiter,
    TEST_HOOKS: 'true'
  } as TestEnv;
}

function json(value: unknown, status = 200): Response {
  return Response.json(value, {status, headers: {'Cache-Control': 'no-store'}});
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const value = await request.json().catch(() => null);
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

async function handleTest(request: Request, env: Env, url: URL): Promise<Response> {
  if ((env as TestEnv).TEST_HOOKS !== 'true') return json({error: 'not found'}, 404);
  const body = await readBody(request);

  if (url.pathname === '/api/test/reset') {
    reset();
    return json({ok: true});
  }

  if (url.pathname === '/api/test/config') {
    if (Array.isArray(body.matches)) state.matches = body.matches as Match[];
    if (typeof body.genResponse === 'string') state.genResponse = body.genResponse;
    if (typeof body.embedError === 'boolean') state.embedError = body.embedError;
    if (typeof body.genError === 'boolean') state.genError = body.genError;
    if (typeof body.vectorError === 'boolean') state.vectorError = body.vectorError;
    if (typeof body.queueFailures === 'number') state.queueFailures = body.queueFailures;
    if (typeof body.limiterLimit === 'number') state.limiterLimit = body.limiterLimit;
    return json({ok: true});
  }

  if (url.pathname === '/api/test/state') {
    return json({
      aiCalls: state.aiCalls,
      embedCalls: state.embedCalls,
      genCalls: state.genCalls,
      queueCalls: state.queueCalls,
      limiterCalls: state.limiterCalls,
      messages: state.messages,
      upserts: state.upserts
    });
  }

  if (url.pathname === '/api/test/events') {
    const {results} = await env.DB.prepare(`
      SELECT id, order_id AS orderId, published_at AS publishedAt, processed_at AS processedAt
      FROM order_events
      ORDER BY id
    `).all();
    return json({events: results});
  }

  if (url.pathname === '/api/test/sales') {
    const {results} = await env.DB.prepare(`
      SELECT day, book_id AS bookId, qty_sold AS qtySold
      FROM sales_daily
      ORDER BY day, book_id
    `).all();
    return json({sales: results});
  }

  if (url.pathname === '/api/test/order') {
    const orderId = Number(body.orderId);
    const bookId = Number(body.bookId);
    const qty = Number(body.qty);
    const eventId = Number(body.eventId);
    const requestKey = typeof body.requestKey === 'string' ? body.requestKey : `lab3-test-${orderId}`;
    if (![orderId, bookId, qty, eventId].every(value => Number.isSafeInteger(value) && value > 0)) {
      return json({error: 'invalid fixture'}, 400);
    }
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO orders (id, customer_id, request_key, created_at)
        VALUES (?, 1, ?, '2026-12-08 12:00:00')
      `).bind(orderId, requestKey),
      env.DB.prepare(`
        INSERT INTO order_items (order_id, book_id, quantity, unit_price_cents)
        SELECT ?, ?, ?, price_cents FROM books WHERE id = ?
      `).bind(orderId, bookId, qty, bookId),
      env.DB.prepare(`
        INSERT INTO order_events (id, order_id, event_type, created_at)
        VALUES (?, ?, 'order.created', '2026-12-08 12:00:00')
      `).bind(eventId, orderId)
    ]);
    return json({ok: true, orderId, eventId});
  }

  if (url.pathname === '/api/test/process') {
    try {
      const outcome = await processOrderEvent(env, Number(body.eventId));
      return json({outcome});
    } catch (error) {
      return json({outcome: 'retry', message: error instanceof Error ? error.message : 'failed'}, 500);
    }
  }

  if (url.pathname === '/api/test/publish') {
    try {
      await publishOrderEvent(env, Number(body.eventId));
      return json({ok: true});
    } catch (error) {
      return json({ok: false, message: error instanceof Error ? error.message : 'failed'}, 500);
    }
  }

  if (url.pathname === '/api/test/drain') {
    const published = await drainOutbox(env);
    return json({published});
  }

  // Exercise the real queue() handler with an instrumented message object.
  if (url.pathname === '/api/test/deliver') {
    let acked = false;
    let retried = false;
    const message = {
      body: {eventId: Number(body.eventId)},
      ack: () => { acked = true; },
      retry: () => { retried = true; }
    };
    await worker.queue({messages: [message]} as unknown as MessageBatch<{eventId: number}>, env);
    return json({acked, retried});
  }

  // Exercise the real scheduled() handler. waitUntil promises are awaited so
  // the HTTP response cannot race the drain.
  if (url.pathname === '/api/test/scheduled') {
    const pending: Promise<unknown>[] = [];
    const ctx = {waitUntil: (promise: Promise<unknown>) => { pending.push(promise); }} as unknown as ExecutionContext;
    await worker.scheduled({} as ScheduledController, env, ctx);
    await Promise.all(pending);
    return json({ok: true});
  }

  if (url.pathname === '/api/test/price') {
    await env.DB.prepare('UPDATE books SET price_cents = ? WHERE id = ?')
      .bind(Number(body.priceCents), Number(body.bookId)).run();
    return json({ok: true});
  }

  return json({error: 'unknown test hook'}, 404);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const instrumented = testEnv(env);
    if (url.pathname.startsWith('/api/test/')) return handleTest(request, instrumented, url);
    return worker.fetch(request, instrumented);
  },
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    return worker.scheduled(controller, testEnv(env), ctx);
  },
  async queue(batch: MessageBatch<{eventId: number}>, env: Env): Promise<void> {
    return worker.queue(batch, testEnv(env));
  }
};
