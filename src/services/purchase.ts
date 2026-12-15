import {apiError} from '../http';
import {publishOrderEvent} from './outbox';

export type Purchase = {
  customerId: number;
  bookId: number;
  qty: number;
  requestKey: string;
};

type StoredOrder = {
  orderId: number;
  customerId: number;
  bookId: number;
  qty: number;
  unitPriceCents: number;
};

async function findOrder(db: D1Database, requestKey: string): Promise<StoredOrder | null> {
  return db.prepare(`
    SELECT
      o.id AS orderId,
      o.customer_id AS customerId,
      i.book_id AS bookId,
      i.quantity AS qty,
      i.unit_price_cents AS unitPriceCents
    FROM orders o
    JOIN order_items i ON i.order_id = o.id
    WHERE o.request_key = ?
  `).bind(requestKey).first<StoredOrder>();
}

function receiptResponse(order: StoredOrder, status: number): Response {
  return Response.json({
    orderId: order.orderId,
    bookId: order.bookId,
    qty: order.qty,
    unitPriceCents: order.unitPriceCents,
    totalCents: order.qty * order.unitPriceCents
  }, {status, headers: {'Cache-Control': 'no-store'}});
}

function samePayload(order: StoredOrder, input: Purchase): boolean {
  return order.customerId === input.customerId &&
    order.bookId === input.bookId &&
    order.qty === input.qty;
}

export async function createPurchase(env: Env, input: Purchase): Promise<Response> {
  const db = env.DB;
  const {customerId, bookId, qty, requestKey} = input;

  // Idempotent replay: the unique key decides identity, not a disabled button.
  const existing = await findOrder(db, requestKey);
  if (existing) {
    return samePayload(existing, input)
      ? receiptResponse(existing, 200)
      : apiError(409, 'IDEMPOTENCY_CONFLICT', 'Request key belongs to another purchase.');
  }

  try {
    // One atomic transaction. The stock CHECK is the enforcement boundary:
    // an UPDATE that affects zero rows is not an SQL error and would not roll
    // back the batch, so no `AND stock >= ?` guard is used here.
    await db.batch([
      db.prepare(`
        INSERT INTO orders (customer_id, request_key)
        VALUES (?, ?)
      `).bind(customerId, requestKey),

      db.prepare(`
        UPDATE books
        SET stock = stock - ?
        WHERE id = ?
      `).bind(qty, bookId),

      db.prepare(`
        INSERT INTO order_items (
          order_id,
          book_id,
          quantity,
          unit_price_cents
        )
        SELECT
          o.id,
          ?,
          ?,
          (
            SELECT price_cents
            FROM books
            WHERE id = ?
          )
        FROM orders o
        WHERE o.request_key = ?
      `).bind(bookId, qty, bookId, requestKey),

      db.prepare(`
        INSERT INTO order_events (order_id, event_type)
        SELECT id, 'order.created'
        FROM orders
        WHERE request_key = ?
      `).bind(requestKey)
    ]);
  } catch (err) {
    // D1 error strings are not a contract. Diagnose with parameterized reads
    // after the rollback, in a fixed order.
    const committed = await findOrder(db, requestKey);
    if (committed) {
      return samePayload(committed, input)
        ? receiptResponse(committed, 200)
        : apiError(409, 'IDEMPOTENCY_CONFLICT', 'Request key belongs to another purchase.');
    }

    const book = await db.prepare(`
      SELECT stock
      FROM books
      WHERE id = ?
    `).bind(bookId).first<{stock: number}>();

    if (!book) {
      return apiError(404, 'BOOK_NOT_FOUND', 'Book not found.');
    }

    const customer = await db.prepare(`
      SELECT id
      FROM customers
      WHERE id = ?
    `).bind(customerId).first<{id: number}>();

    if (!customer) {
      return apiError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found.');
    }

    if (book.stock < qty) {
      return apiError(409, 'INSUFFICIENT_STOCK', `Only ${book.stock} copies available.`);
    }

    console.error('Purchase batch failed', err);
    return apiError(500, 'INTERNAL_ERROR', 'Purchase could not be completed.');
  }

  const order = await findOrder(db, requestKey);
  if (!order) {
    return apiError(500, 'INTERNAL_ERROR', 'Order receipt could not be retrieved.');
  }

  // The purchase is already committed. Publication is best-effort: a Queue or
  // network failure leaves published_at NULL for the scheduled drain and must
  // never turn a successful order into an error response.
  try {
    const event = await db.prepare(`
      SELECT id
      FROM order_events
      WHERE order_id = ?
        AND event_type = 'order.created'
    `).bind(order.orderId).first<{id: number}>();
    if (event) await publishOrderEvent(env, event.id);
  } catch (error) {
    console.error('Order event publication failed', order.orderId,
      error instanceof Error ? error.message : 'unknown');
  }

  return receiptResponse(order, 201);
}
