import {useCallback, useEffect, useState} from 'react';
import {getBooks, getHealth, searchBooks} from './api';
import type {Book} from './types';
import {StatusMessage} from './components/StatusMessage';
import {KeywordSearch, type SearchMode} from './components/KeywordSearch';
import {BookCatalog} from './components/BookCatalog';
import {BookDetail} from './components/BookDetail';
import {SemanticSearch} from './components/SemanticSearch';
import {RecommendationPanel} from './components/RecommendationPanel';
import {ExtensionPanel} from './components/ExtensionPanel';

type Mode = 'Catalog' | 'Search Results';
type LastSearch = {query: string; mode: SearchMode};

export default function App() {
  const [health, setHealth] = useState<'loading' | 'ok' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<Mode>('Catalog');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [lastSearch, setLastSearch] = useState<LastSearch | null>(null);
  const [purchasePending, setPurchasePending] = useState(false);
  const [detailRefresh, setDetailRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setHealth('loading');
    getHealth(controller.signal).then(() => { if (!controller.signal.aborted) setHealth('ok'); })
      .catch(() => { if (!controller.signal.aborted) setHealth('error'); });
    return () => controller.abort();
  }, [attempt]);

  // Initial catalog request. The books shown here always come from D1 through
  // the Worker; nothing is hard-coded in the browser.
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getBooks(controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        setBooks(Array.isArray(data.books) ? data.books : []);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setBooks([]);
        setError(reason instanceof Error ? reason.message : 'Catalog request failed.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  async function handleSearch(query: string, searchMode: SearchMode) {
    if (loading || purchasePending) return;
    setLoading(true);
    setError('');
    setSelectedId(null);
    setMode('Search Results');
    setLastSearch({query, mode: searchMode});
    try {
      const result = await searchBooks(query, searchMode);
      setBooks(Array.isArray(result.books) ? result.books : []);
    } catch (reason) {
      setBooks([]);
      setError(reason instanceof Error ? reason.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCatalog() {
    if (loading || purchasePending) return;
    setLoading(true);
    setError('');
    setSelectedId(null);
    setMode('Catalog');
    setLastSearch(null);
    try {
      const result = await getBooks();
      setBooks(Array.isArray(result.books) ? result.books : []);
    } catch (reason) {
      setBooks([]);
      setError(reason instanceof Error ? reason.message : 'Catalog request failed.');
    } finally {
      setLoading(false);
    }
  }

  // Re-read inventory from D1 after a purchase or stock conflict. The current
  // view is refreshed in place, so a receipt stays visible.
  const refreshInventory = useCallback(async () => {
    setDetailRefresh(token => token + 1);
    try {
      const result = lastSearch
        ? await searchBooks(lastSearch.query, lastSearch.mode)
        : await getBooks();
      setBooks(Array.isArray(result.books) ? result.books : []);
    } catch {
      // A refresh failure must not hide the receipt or the stock error; the
      // detail panel keeps its last known values and can be retried.
    }
  }, [lastSearch]);

  const busy = loading || purchasePending;

  return <>
    <header><div className="container"><p className="eyebrow">Database Theory &amp; Application · 2026</p><h1>Online Bookstore</h1><p>Full-stack capstone / Lab 3 events, semantic search and RAG</p></div></header>
    <main className="container">
      <section aria-labelledby="health"><h2 id="health">Environment check</h2>
        <StatusMessage error={health === 'error'}>{health === 'loading' ? 'Checking Worker and D1…' : health === 'ok' ? 'Worker and D1 connected (SELECT 1).' : 'Worker or D1 unavailable. Check the local terminal and retry.'}</StatusMessage>
        <button type="button" disabled={health === 'loading'} onClick={() => setAttempt(n => n + 1)}>Check again</button>
      </section>

      <section aria-labelledby="catalog">
        <h2 id="catalog">{mode}</h2>
        <KeywordSearch busy={busy} onSearch={handleSearch} />
        <div className="toolbar">
          <button type="button" disabled={busy} onClick={handleCatalog}>Show all books</button>
          {!loading && !error && <p role="status" className="result-count">{books.length} books found</p>}
          {purchasePending && <p role="status" className="pending-note">Purchase in progress — navigation is paused.</p>}
        </div>
        {loading && <p role="status">Loading books…</p>}
        {error && <p role="alert" className="status error">{error}</p>}
        {!loading && !error && (
          <BookCatalog
            books={books}
            onSelect={id => { if (!purchasePending) setSelectedId(id); }}
          />
        )}
        {selectedId !== null && (
          <BookDetail
            id={selectedId}
            refreshToken={detailRefresh}
            onClose={() => { if (!purchasePending) setSelectedId(null); }}
            onPendingChange={setPurchasePending}
            onInventoryChange={refreshInventory}
          />
        )}
      </section>

      <section aria-labelledby="semantic">
        <h2 id="semantic">Semantic search</h2>
        <p>Vector similarity over verified D1 books. Prices and stock are read from D1, never from the vector index.</p>
        <SemanticSearch onSelect={id => { if (!purchasePending) setSelectedId(id); }} />
      </section>

      <section aria-labelledby="recommendations">
        <h2 id="recommendations">AI recommendations</h2>
        <p>Answers are suggestions. Every recommended book, price and stock value is verified against current D1 rows.</p>
        <RecommendationPanel onSelect={id => { if (!purchasePending) setSelectedId(id); }} />
      </section>

      <section aria-labelledby="extension">
        <h2 id="extension">University textbooks</h2>
        <p>Courses and textbooks share a many-to-many relationship; the selected view comes from D1 joins.</p>
        <ExtensionPanel onSelect={id => { if (!purchasePending) setSelectedId(id); }} />
      </section>
    </main>
    <footer className="container">Synthetic data only · Simulated purchases · D1 is the source of truth</footer>
  </>;
}
