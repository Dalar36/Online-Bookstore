import {apiError, writesAllowed} from '../http';
import {createPurchase, type Purchase} from '../services/purchase';
import {getOrderStatus} from '../services/status';

const MAX_REQUEST_KEY_LENGTH = 128;

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function orderNotFound(): Response {
  return apiError(404, 'ORDER_NOT_FOUND', 'Order not found.');
}

// Status is scoped by the original purchase request key. Missing, wrong,
// unknown and malformed inputs all return the same 404 body so sequential
// order IDs cannot be enumerated.
export async function handleOrderStatus(
  request: Request,
  env: Env,
  rawId: string
): Promise<Response> {
  const id = /^[1-9]\d*$/.test(rawId) ? Number(rawId) : NaN;
  const rawKey = request.headers.get('X-Request-Key');
  const validKey = typeof rawKey === 'string' &&
    rawKey.length >= 1 &&
    rawKey.length <= MAX_REQUEST_KEY_LENGTH &&
    rawKey.trim() === rawKey;
  if (!Number.isSafeInteger(id) || !validKey) return orderNotFound();

  try {
    const status = await getOrderStatus(env.DB, id, rawKey);
    if (!status) return orderNotFound();
    return Response.json({status}, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) {
    console.error('Order status read failed', id, error instanceof Error ? error.message : 'unknown');
    return apiError(500, 'INTERNAL_ERROR', 'Order status could not be retrieved.');
  }
}

export async function handleOrder(request: Request, env: Env): Promise<Response> {
  // The global guard in src/index.ts already blocks writes, but keep the
  // route-level check so the handler is safe when called directly in tests.
  if (!writesAllowed(env.WRITES_ENABLED)) {
    return apiError(403, 'WRITES_DISABLED', 'Purchases are disabled.');
  }

  let body: Partial<Purchase>;
  try {
    const value = await request.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Invalid body');
    }
    body = value as Partial<Purchase>;
  } catch {
    return apiError(400, 'INVALID_INPUT', 'Invalid JSON body.');
  }

  const {customerId, bookId, qty, requestKey} = body;
  if (
    !positiveInteger(customerId) ||
    !positiveInteger(bookId) ||
    !positiveInteger(qty) ||
    typeof requestKey !== 'string' ||
    requestKey.length < 1 ||
    requestKey.length > MAX_REQUEST_KEY_LENGTH ||
    requestKey.trim() !== requestKey
  ) {
    return apiError(400, 'INVALID_INPUT', 'Invalid purchase input.');
  }

  try {
    return await createPurchase(env, {customerId, bookId, qty, requestKey});
  } catch (err) {
    console.error('Order service failed', err);
    return apiError(500, 'INTERNAL_ERROR', 'Purchase could not be completed.');
  }
}
