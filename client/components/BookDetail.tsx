import {useEffect, useState} from 'react';
import {getBook} from '../api';
import type {Book} from '../types';
import {PurchaseForm} from './PurchaseForm';

type Props = {
  id: number;
  refreshToken: number;
  onClose: () => void;
  onPendingChange: (pending: boolean) => void;
  onInventoryChange: () => void;
};

export function BookDetail({id, refreshToken, onClose, onPendingChange, onInventoryChange}: Props) {
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // A different book starts from a clean panel. An inventory refresh keeps the
  // current book mounted so an open receipt is never lost.
  useEffect(() => {
    setBook(null);
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getBook(id, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setBook(data);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : 'Detail request failed.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, refreshToken]);

  return (
    <section className="book-detail" aria-label="Book details">
      <button type="button" onClick={onClose}>Close details</button>
      {loading && !book && <p role="status">Loading details…</p>}
      {error && <p role="alert">{error}</p>}
      {book && (
        <>
          <h3>{book.title}</h3>
          <p>Author: {book.author}</p>
          <p>{book.description}</p>
          <p className="price">Price: ${(book.priceCents / 100).toFixed(2)}</p>
          <p>{book.stock > 0 ? `In stock: ${book.stock}` : 'Sold out'}</p>
          <PurchaseForm
            book={book}
            onPendingChange={onPendingChange}
            onInventoryChange={onInventoryChange}
          />
        </>
      )}
    </section>
  );
}
