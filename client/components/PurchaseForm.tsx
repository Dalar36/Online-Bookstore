import {useEffect, useRef, useState} from 'react';
import {purchase} from '../api';
import type {Book, Purchase, Receipt} from '../types';
import {OrderReceipt} from './OrderReceipt';

type Props = {
  book: Book;
  onPendingChange: (pending: boolean) => void;
  onInventoryChange: () => void;
};

type PendingRequest = {
  key: string;
  payload: Purchase;
};

// Prefer crypto.randomUUID(); fall back to random bytes only in environments
// that expose crypto without randomUUID (older test DOMs). Both are client-side
// random identifiers, never derived from book data.
function createRequestKey(): string {
  const cryptoApi = globalThis.crypto as Crypto & {randomUUID?: () => string};
  if (typeof cryptoApi?.randomUUID === 'function') return cryptoApi.randomUUID();
  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

const DEMO_CUSTOMER_ID = 1;

export function PurchaseForm({book, onPendingChange, onInventoryChange}: Props) {
  const [qty, setQty] = useState('1');
  const [busy, setBusy] = useState(false);
  const [unresolved, setUnresolved] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<{receipt: Receipt; requestKey: string} | null>(null);
  const pendingRef = useRef<PendingRequest | null>(null);
  const inFlightRef = useRef(false);

  // A different book is a different purchase: drop any stale receipt or key.
  useEffect(() => {
    pendingRef.current = null;
    inFlightRef.current = false;
    setBusy(false);
    setUnresolved(false);
    setError('');
    setReceipt(null);
    setQty('1');
  }, [book.id]);

  // The parent uses this to block search, catalog refresh and navigation, so
  // an unresolved request key is never lost by unmounting the form.
  useEffect(() => {
    onPendingChange(busy || unresolved);
  }, [busy, unresolved, onPendingChange]);

  useEffect(() => () => onPendingChange(false), [onPendingChange]);

  const quantity = Number(qty);
  const validQuantity = Number.isSafeInteger(quantity) && quantity > 0;
  const estimatedTotal = validQuantity ? quantity * book.priceCents : 0;
  const blocked = busy || unresolved;

  async function submit() {
    // `unresolved` must not block the retry: the button exists precisely to
    // resend the stored key after an uncertain outcome.
    if (busy || inFlightRef.current || !validQuantity) return;
    inFlightRef.current = true;
    setBusy(true);
    setError('');

    // Reuse the key and payload after an uncertain outcome; create a new pair
    // only for a fresh purchase.
    if (!pendingRef.current) {
      pendingRef.current = {
        key: createRequestKey(),
        payload: {customerId: DEMO_CUSTOMER_ID, bookId: book.id, qty: quantity, requestKey: ''}
      };
      pendingRef.current.payload.requestKey = pendingRef.current.key;
    }
    const pending = pendingRef.current;
    // Quantity may have changed while a previous attempt was uncertain; the
    // stored payload wins so the retry is truly idempotent.
    const payload: Purchase = {...pending.payload, customerId: DEMO_CUSTOMER_ID, bookId: book.id};

    try {
      const result = await purchase(payload);
      setReceipt({receipt: result, requestKey: payload.requestKey});
      pendingRef.current = null;
      setUnresolved(false);
      setError('');
      onInventoryChange();
    } catch (reason) {
      const status = (reason as {status?: number}).status ?? 0;
      const code = (reason as {code?: string}).code ?? 'UNKNOWN';
      const message = reason instanceof Error ? reason.message : 'Purchase failed.';
      const definitive = status >= 400 && status < 500 &&
        code !== 'UNKNOWN' && code !== 'RATE_LIMITED';

      if (code === 'INSUFFICIENT_STOCK') {
        pendingRef.current = null;
        setUnresolved(false);
        setError(message || 'Not enough stock for this quantity.');
        onInventoryChange();
      } else if (definitive) {
        pendingRef.current = null;
        setUnresolved(false);
        setError(message);
      } else {
        // Network error, 5xx, rate limit or an unrecognised code: the outcome
        // is uncertain. Keep the key so the retry cannot duplicate the order.
        setUnresolved(true);
        setError(`${message} The purchase result is uncertain. Retry the same request.`);
      }
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  if (receipt) {
    return (
      <div className="purchase-panel">
        <OrderReceipt receipt={receipt.receipt} requestKey={receipt.requestKey} />
        <button type="button" onClick={() => { setReceipt(null); setQty('1'); }}>
          New purchase
        </button>
      </div>
    );
  }

  return (
    <form
      className="purchase-form"
      aria-label="Purchase this book"
      onSubmit={event => {
        event.preventDefault();
        void submit();
      }}
    >
      <h4>Purchase</h4>
      <p className="purchase-customer">Demo customer #{DEMO_CUSTOMER_ID}</p>
      <label htmlFor="purchase-qty">Quantity</label>
      <input
        id="purchase-qty"
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        value={qty}
        disabled={blocked}
        onChange={event => setQty(event.target.value)}
      />
      <p className="purchase-total">
        Estimated total: ${(estimatedTotal / 100).toFixed(2)} <span>(server price is authoritative)</span>
      </p>
      <button type="submit" disabled={busy || !validQuantity}>
        {busy ? 'Purchasing…' : unresolved ? 'Retry same purchase' : 'Purchase'}
      </button>
      {error && <p role="alert" className="status error">{error}</p>}
    </form>
  );
}
