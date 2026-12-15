export type OrderStatus = 'pending' | 'processed';

// The request key is part of the identity of the status lookup. No row means
// "unknown order or wrong key"; the route deliberately returns one 404 body
// for both so the endpoint cannot be used to enumerate sequential order IDs.
export async function getOrderStatus(
  db: D1Database,
  orderId: number,
  requestKey: string
): Promise<OrderStatus | null> {
  const row = await db.prepare(`
    SELECT
      CASE
        WHEN pe.event_id IS NOT NULL THEN 'processed'
        ELSE 'pending'
      END AS status
    FROM orders o
    JOIN order_events e
      ON e.order_id = o.id
     AND e.event_type = 'order.created'
    LEFT JOIN processed_events pe
      ON pe.event_id = e.id
    WHERE o.id = ?
      AND o.request_key = ?
  `).bind(orderId, requestKey).first<{status: OrderStatus}>();
  return row?.status ?? null;
}
