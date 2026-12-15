import {DependencyError} from '../http';

export type OrderEventMessage = {eventId: number};

export const DRAIN_BATCH_SIZE = 50;

// Local configurations without a Queue binding (Lab 1/2 Workers) must produce a
// controlled failure, not a TypeError from dereferencing an absent binding.
export const hasOrderQueue = (env: Env): boolean => typeof env.ORDER_QUEUE?.send === 'function';

// Publish one outbox event, then mark it. The mark happens only after a
// successful send; a crash between the two steps produces a duplicate message,
// which the inbox consumer makes harmless.
export async function publishOrderEvent(env: Env, eventId: number): Promise<void> {
  if (!hasOrderQueue(env)) throw new DependencyError('Order queue is unavailable.');
  await env.ORDER_QUEUE.send({eventId});
  await env.DB.prepare(`
    UPDATE order_events
    SET published_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND published_at IS NULL
  `).bind(eventId).run();
}

// Bounded drain used by the cron trigger. One failed event must not stop the
// remaining batch; the next run retries it.
export async function drainOutbox(env: Env): Promise<number> {
  const {results} = await env.DB.prepare(`
    SELECT id
    FROM order_events
    WHERE published_at IS NULL
      AND event_type = 'order.created'
    ORDER BY id
    LIMIT ?
  `).bind(DRAIN_BATCH_SIZE).all<{id: number}>();

  let published = 0;
  for (const event of results) {
    try {
      await publishOrderEvent(env, event.id);
      published += 1;
    } catch (error) {
      // Log only the stable event id, never request keys or provider payloads.
      console.error('Outbox publication failed', event.id, error instanceof Error ? error.message : 'unknown');
    }
  }
  return published;
}
