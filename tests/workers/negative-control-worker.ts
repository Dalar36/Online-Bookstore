// Test-only Worker for the Lab 2 negative control (instructor-designed fault
// exercise). It implements a deliberately unsafe purchase:
//
//   1. read stock with SELECT,
//   2. wait at a module-level barrier so both requests read the same stock,
//   3. INSERT the order and the item, then UPDATE the stock, each as a
//      separate awaited statement with no batch and no transaction.
//
// The schema is selected by the runner: experiment A has no stock CHECK,
// experiment B restores the CHECK but keeps the non-atomic read-then-write.
// This file lives under tests/ and is never imported by src/.

// Minimal local D1 types so this file does not depend on generated
// worker-configuration.d.ts.
type LocalStatement = {
  bind(...values: unknown[]): LocalStatement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{results: T[]}>;
  run(): Promise<unknown>;
};
type LocalDatabase = {prepare(sql: string): LocalStatement};
type Env = {DB: LocalDatabase};

type Waiter = (paired: boolean) => void;
const barriers = new Map<number, Waiter[]>();

function waitAtBarrier(bookId: number, timeoutMs = 3000): Promise<boolean> {
  return new Promise(resolve => {
    const list = barriers.get(bookId) ?? [];
    let settled = false;
    const waiter: Waiter = paired => {
      if (settled) return;
      settled = true;
      resolve(paired);
    };
    list.push(waiter);
    barriers.set(bookId, list);

    if (list.length >= 2) {
      barriers.delete(bookId);
      for (const entry of list) entry(true);
      return;
    }

    setTimeout(() => {
      if (barriers.get(bookId) === list) barriers.delete(bookId);
      for (const entry of list) entry(false);
    }, timeoutMs);
  });
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {'Content-Type': 'application/json'}
  });
}

async function purchase(request: Request, env: Env): Promise<Response> {
  let payload: {customerId?: unknown; bookId?: unknown; qty?: unknown; requestKey?: unknown};
  try {
    payload = await request.json();
  } catch {
    return json(400, {code: 'INVALID_INPUT'});
  }

  const {customerId, bookId, qty, requestKey} = payload;
  if (
    !Number.isSafeInteger(customerId) || (customerId as number) <= 0 ||
    !Number.isSafeInteger(bookId) || (bookId as number) <= 0 ||
    !Number.isSafeInteger(qty) || (qty as number) <= 0 ||
    typeof requestKey !== 'string' || requestKey.length === 0
  ) {
    return json(400, {code: 'INVALID_INPUT'});
  }

  const customer = await env.DB.prepare('SELECT id FROM customers WHERE id = ?')
    .bind(customerId).first<{id: number}>();
  if (!customer) return json(404, {code: 'CUSTOMER_NOT_FOUND'});

  const row = await env.DB.prepare('SELECT stock FROM books WHERE id = ?')
    .bind(bookId).first<{stock: number}>();
  if (!row) return json(404, {code: 'BOOK_NOT_FOUND'});
  if (row.stock < (qty as number)) return json(409, {code: 'INSUFFICIENT_STOCK'});

  // Both concurrent requests must finish their SELECT before either writes.
  if (!(await waitAtBarrier(bookId as number))) {
    return json(500, {code: 'BARRIER_TIMEOUT'});
  }

  try {
    await env.DB.prepare('INSERT INTO orders (customer_id, request_key) VALUES (?, ?)')
      .bind(customerId, requestKey).run();
    const stored = await env.DB.prepare('SELECT id FROM orders WHERE request_key = ?')
      .bind(requestKey).first<{id: number}>();
    if (!stored) return json(500, {code: 'ORDER_LOOKUP_FAILED'});

    await env.DB.prepare(`
      INSERT INTO order_items (order_id, book_id, quantity, unit_price_cents)
      SELECT ?, ?, ?, price_cents FROM books WHERE id = ?
    `).bind(stored.id, bookId, qty, bookId).run();

    // Deliberately naive decrement: uses the stale decision, not stock >= qty.
    await env.DB.prepare('UPDATE books SET stock = stock - ? WHERE id = ?')
      .bind(qty, bookId).run();

    return json(201, {orderId: stored.id});
  } catch (error) {
    return json(500, {
      code: 'PURCHASE_FAILED',
      message: error instanceof Error ? error.message : String(error)
    });
  }
}

async function state(url: URL, env: Env): Promise<Response> {
  const bookId = Number(url.searchParams.get('bookId'));
  if (!Number.isSafeInteger(bookId) || bookId <= 0) return json(400, {code: 'INVALID_INPUT'});

  const book = await env.DB.prepare('SELECT stock FROM books WHERE id = ?')
    .bind(bookId).first<{stock: number}>();
  const orders = await env.DB.prepare(`
    SELECT o.id AS orderId, o.request_key AS requestKey
    FROM orders o
    JOIN order_items i ON i.order_id = o.id
    WHERE i.book_id = ?
    ORDER BY o.id
  `).bind(bookId).all<{orderId: number; requestKey: string}>();
  const items = await env.DB.prepare('SELECT COUNT(*) AS items FROM order_items WHERE book_id = ?')
    .bind(bookId).first<{items: number}>();

  return json(200, {
    stock: book ? book.stock : null,
    orders: orders.results,
    items: items ? items.items : 0
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') {
      const probe = await env.DB.prepare('SELECT 1 AS ok').first<{ok: number}>();
      return json(200, {ok: probe?.ok === 1});
    }
    if (request.method === 'GET' && url.pathname === '/state') {
      return state(url, env);
    }
    if (request.method === 'POST' && url.pathname === '/purchase') {
      return purchase(request, env);
    }
    return json(404, {code: 'NOT_FOUND'});
  }
};
