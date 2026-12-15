import type {Receipt} from '../types';
import {OrderEventStatus} from './OrderEventStatus';

type Props = {
  receipt: Receipt;
  requestKey?: string;
};

// Every value comes from the Worker response. The browser only formats cents
// for display and never recomputes the authoritative total.
export function OrderReceipt({receipt, requestKey}: Props) {
  return (
    <section className="order-receipt" aria-label="Order receipt">
      <h4>Order confirmed</h4>
      <dl>
        <dt>Order</dt><dd>#{receipt.orderId}</dd>
        <dt>Book</dt><dd>#{receipt.bookId}</dd>
        <dt>Quantity</dt><dd>{receipt.qty}</dd>
        <dt>Unit price</dt><dd>${(receipt.unitPriceCents / 100).toFixed(2)}</dd>
        <dt>Total</dt><dd>${(receipt.totalCents / 100).toFixed(2)}</dd>
      </dl>
      <p role="status">Purchase completed. Inventory has been refreshed.</p>
      {requestKey && <OrderEventStatus orderId={receipt.orderId} requestKey={requestKey} />}
    </section>
  );
}
