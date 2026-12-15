import {useEffect, useState} from 'react';
import {ApiError, getOrderStatus} from '../api';
import type {OrderStatus} from '../types';

type Props = {
  orderId: number;
  requestKey: string;
};

type ViewState = 'loading' | OrderStatus | 'unavailable' | 'error';

export function OrderEventStatus({orderId, requestKey}: Props) {
  const [state, setState] = useState<ViewState>('loading');
  const [attempt, setAttempt] = useState(0);

  // The status is confirmed by the API; the UI never infers "processed" from a
  // local timer or from the fact that the purchase returned 201.
  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    getOrderStatus(orderId, requestKey, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setState(result.status);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        if (reason instanceof ApiError && reason.status === 404) setState('unavailable');
        else setState('error');
      });
    return () => controller.abort();
  }, [orderId, requestKey, attempt]);

  const label = state === 'pending' ? 'pending'
    : state === 'processed' ? 'processed'
      : state === 'unavailable' ? 'unavailable for this order'
        : state === 'error' ? 'temporarily unavailable'
          : 'checking…';

  return (
    <div className="event-status" aria-live="polite">
      <p>Processing status: <strong>{label}</strong></p>
      {state === 'pending' && <p className="hint">The order is committed; the Queue event has not been consumed yet.</p>}
      {state === 'processed' && <p className="hint">The Queue event was processed and the sales aggregate was updated.</p>}
      {state === 'unavailable' && <p className="hint">No status is available for this order and request key.</p>}
      {state === 'error' && <p className="status error">Status check failed. Try again.</p>}
      <button type="button" onClick={() => setAttempt(value => value + 1)} disabled={state === 'loading'}>
        Refresh status
      </button>
    </div>
  );
}
