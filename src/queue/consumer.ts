import type {OrderEventMessage} from '../services/outbox';

export type ProcessOutcome = 'processed' | 'duplicate';

// Consume one order event exactly once at the database level.
//
// The inbox primary key and the sales aggregate live in the same batch: a
// duplicate delivery fails on the primary key and rolls back the whole batch,
// so it cannot double-count. If the batch fails, an existing inbox row means
// the event was already applied; otherwise the failure is real and the caller
// must let the platform retry.
export async function processOrderEvent(env: Env, eventId: number): Promise<ProcessOutcome> {
  try {
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO processed_events (event_id)
        VALUES (?)
      `).bind(eventId),

      env.DB.prepare(`
        INSERT INTO sales_daily (day, book_id, qty_sold)
        SELECT
          DATE(o.created_at),
          oi.book_id,
          oi.quantity
        FROM order_events e
        JOIN orders o
          ON o.id = e.order_id
        JOIN order_items oi
          ON oi.order_id = o.id
        WHERE e.id = ?
        ON CONFLICT (day, book_id)
        DO UPDATE SET qty_sold = qty_sold + excluded.qty_sold
      `).bind(eventId),

      env.DB.prepare(`
        UPDATE order_events
        SET processed_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND processed_at IS NULL
      `).bind(eventId)
    ]);
    return 'processed';
  } catch (error) {
    // D1 error strings are not a contract. The inbox is the only duplicate
    // signal we trust.
    const inbox = await env.DB.prepare(`
      SELECT event_id
      FROM processed_events
      WHERE event_id = ?
    `).bind(eventId).first<{event_id: number}>();
    if (inbox) return 'duplicate';
    throw error;
  }
}

export async function orderEventExists(db: D1Database, eventId: number): Promise<boolean> {
  const row = await db.prepare(`
    SELECT id
    FROM order_events
    WHERE id = ?
      AND event_type = 'order.created'
  `).bind(eventId).first<{id: number}>();
  return Boolean(row);
}

export type QueueMessageOutcome = 'processed' | 'duplicate' | 'invalid' | 'retry';

// Platform-independent decision for one Queue message. The Worker handler maps
// these outcomes to ack/retry. Invalid or unknown events are acknowledged and
// logged because retrying them can never succeed.
export async function processQueueMessage(env: Env, body: unknown): Promise<QueueMessageOutcome> {
  const eventId = (body as Partial<OrderEventMessage> | null)?.eventId;
  if (typeof eventId !== 'number' || !Number.isSafeInteger(eventId) || eventId <= 0) {
    console.error('Invalid order event message');
    return 'invalid';
  }
  if (!(await orderEventExists(env.DB, eventId))) {
    console.error('Unknown order event message', eventId);
    return 'invalid';
  }
  try {
    return await processOrderEvent(env, eventId);
  } catch (error) {
    console.error('Order event processing failed', eventId, error instanceof Error ? error.message : 'unknown');
    return 'retry';
  }
}
