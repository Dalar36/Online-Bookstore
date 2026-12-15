import {useEffect, useRef, useState} from 'react';
import {ApiError, semanticSearch} from '../api';
import type {RankedBook} from '../types';

type Props = {
  onSelect: (id: number) => void;
};

type ViewState = 'idle' | 'loading' | 'results' | 'empty' | 'error';

export function SemanticSearch({onSelect}: Props) {
  const [query, setQuery] = useState('');
  const [books, setBooks] = useState<RankedBook[]>([]);
  const [state, setState] = useState<ViewState>('idle');
  const [error, setError] = useState('');
  const requestRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  async function submit() {
    const value = query.trim();
    if (value.length === 0) return;
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setState('loading');
    setError('');
    try {
      const result = await semanticSearch(value, controller.signal);
      // A slow earlier response must not overwrite a newer query.
      if (controller.signal.aborted || requestRef.current !== requestId) return;
      const items = Array.isArray(result.books) ? result.books : [];
      setBooks(items);
      setState(items.length > 0 ? 'results' : 'empty');
    } catch (reason) {
      if (controller.signal.aborted || requestRef.current !== requestId) return;
      setBooks([]);
      setError(reason instanceof ApiError && reason.code === 'DEPENDENCY_UNAVAILABLE'
        ? 'Semantic search is unavailable. Try again later.'
        : reason instanceof Error ? reason.message : 'Semantic search failed.');
      setState('error');
    }
  }

  return (
    <div className="semantic-search">
      <form
        className="keyword-search"
        aria-label="Semantic search"
        onSubmit={event => {
          event.preventDefault();
          void submit();
        }}
      >
        <label htmlFor="semantic-query">Describe what you are looking for</label>
        <input
          id="semantic-query"
          type="text"
          value={query}
          maxLength={500}
          placeholder="e.g. beginner books for learning databases"
          onChange={event => setQuery(event.target.value)}
        />
        <button type="submit" disabled={state === 'loading' || query.trim().length === 0}>
          {state === 'loading' ? 'Searching…' : 'Semantic search'}
        </button>
      </form>
      {state === 'loading' && <p role="status">Searching by meaning…</p>}
      {state === 'error' && <p role="alert" className="status error">{error}</p>}
      {state === 'empty' && <p role="status">No semantically related books found.</p>}
      {state === 'results' && (
        <div className="book-grid" aria-label="Semantic results">
          {books.map(book => (
            <article className="book-card" key={book.id}>
              <h3>{book.title}</h3>
              <p className="book-author">Author: {book.author}</p>
              <p className="price">${(book.priceCents / 100).toFixed(2)}</p>
              {book.stock > 0 ? <p>In stock: {book.stock}</p> : <p className="sold-out">Sold out</p>}
              <p className="score">Similarity: {book.score.toFixed(3)}</p>
              <button type="button" onClick={() => onSelect(book.id)}>View details</button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
