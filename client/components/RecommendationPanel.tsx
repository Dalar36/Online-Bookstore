import {useEffect, useRef, useState} from 'react';
import {ApiError, recommend} from '../api';
import type {Book, RecommendationResult} from '../types';

type Props = {
  onSelect: (id: number) => void;
};

type ViewState = 'idle' | 'loading' | 'results' | 'error';

export function RecommendationPanel({onSelect}: Props) {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<RecommendationResult | null>(null);
  const [state, setState] = useState<ViewState>('idle');
  const [error, setError] = useState('');
  const requestRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  async function submit() {
    const value = question.trim();
    if (value.length === 0) return;
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setState('loading');
    setError('');
    setResult(null);
    try {
      const data = await recommend(value, controller.signal);
      if (controller.signal.aborted || requestRef.current !== requestId) return;
      setResult({
        answer: typeof data.answer === 'string' ? data.answer : '',
        books: Array.isArray(data.books) ? data.books : []
      });
      setState('results');
    } catch (reason) {
      if (controller.signal.aborted || requestRef.current !== requestId) return;
      setError(reason instanceof ApiError && reason.code === 'DEPENDENCY_UNAVAILABLE'
        ? 'AI recommendation is unavailable. Try again later.'
        : reason instanceof Error ? reason.message : 'Recommendation failed.');
      setState('error');
    }
  }

  return (
    <div className="recommendation-panel">
      <form
        className="keyword-search"
        aria-label="AI recommendation"
        onSubmit={event => {
          event.preventDefault();
          void submit();
        }}
      >
        <label htmlFor="recommendation-question">Ask which book to read</label>
        <input
          id="recommendation-question"
          type="text"
          value={question}
          maxLength={500}
          placeholder="e.g. Which book should I read first to learn SQL?"
          onChange={event => setQuestion(event.target.value)}
        />
        <button type="submit" disabled={state === 'loading' || question.trim().length === 0}>
          {state === 'loading' ? 'Thinking…' : 'Get recommendation'}
        </button>
      </form>

      {state === 'loading' && <p role="status">Generating a grounded recommendation…</p>}
      {state === 'error' && <p role="alert" className="status error">{error}</p>}
      {state === 'results' && result && (
        <div className="recommendation-result">
          <p className="ai-label">AI suggestion, checked against verified D1 books:</p>
          <p role="status">{result.answer}</p>
          {result.books.length === 0
            ? <p className="hint">No relevant verified books found.</p>
            : (
              <div className="book-grid" aria-label="Recommended books">
                {result.books.map((book: Book) => (
                  <article className="book-card" key={book.id}>
                    <h3>{book.title}</h3>
                    <p className="book-author">Author: {book.author}</p>
                    <p className="price">${(book.priceCents / 100).toFixed(2)}</p>
                    {book.stock > 0 ? <p>In stock: {book.stock}</p> : <p className="sold-out">Sold out</p>}
                    <p className="hint">Price and stock come from the current D1 row.</p>
                    <button type="button" onClick={() => onSelect(book.id)}>View details</button>
                  </article>
                ))}
              </div>
            )}
        </div>
      )}
    </div>
  );
}
