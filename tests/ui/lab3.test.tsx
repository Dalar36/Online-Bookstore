import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {OrderEventStatus} from '../../client/components/OrderEventStatus';
import {SemanticSearch} from '../../client/components/SemanticSearch';
import {RecommendationPanel} from '../../client/components/RecommendationPanel';
import {ExtensionPanel} from '../../client/components/ExtensionPanel';

type BookJson = {
  id: number;
  categoryId: number;
  title: string;
  author: string;
  description: string;
  priceCents: number;
  stock: number;
  score?: number;
};

const book = (overrides: Partial<BookJson> = {}): BookJson => ({
  id: 1,
  categoryId: 1,
  title: 'Database Systems',
  author: 'Alex Kim',
  description: 'Introduction to relational databases.',
  priceCents: 3900,
  stock: 5,
  ...overrides
});

const jsonResponse = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});

const deferred = <T,>() => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>(value => { resolve = value; });
  return {promise, resolve};
};

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe('AC-UI-06 — order event status', () => {
  it('shows pending, refreshes to processed and sends the original request key', async () => {
    const statuses = ['pending', 'processed'];
    const calls: {url: string; init?: RequestInit}[] = [];
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({url, init});
      return Promise.resolve(jsonResponse({status: statuses.shift() ?? 'processed'}));
    }));

    render(<OrderEventStatus orderId={42} requestKey="key-1" />);
    expect(await screen.findByText('pending')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', {name: 'Refresh status'}));
    expect(await screen.findByText('processed')).toBeInTheDocument();
    expect(calls[0]).toMatchObject({
      url: '/api/orders/42/status',
      init: {headers: {'X-Request-Key': 'key-1'}}
    });
  });

  it('shows unavailable for a 404 and never claims completion', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({
      error: {code: 'ORDER_NOT_FOUND', message: 'Order not found.'}
    }, 404))));
    render(<OrderEventStatus orderId={42} requestKey="wrong" />);
    expect(await screen.findByText('unavailable for this order')).toBeInTheDocument();
    expect(screen.queryByText('processed')).not.toBeInTheDocument();
  });
});

describe('AC-UI-06 — semantic search states', () => {
  it('renders ranked results from the API with D1 price and stock', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({
      books: [book({score: 0.91}), book({id: 2, title: 'Database Design', stock: 0, score: 0.85})]
    }))));
    const onSelect = vi.fn();
    render(<SemanticSearch onSelect={onSelect} />);

    fireEvent.change(screen.getByLabelText('Describe what you are looking for'), {target: {value: 'database'}});
    fireEvent.click(screen.getByRole('button', {name: 'Semantic search'}));

    expect(await screen.findByRole('heading', {name: 'Database Systems'})).toBeInTheDocument();
    expect(screen.getByText('Similarity: 0.910')).toBeInTheDocument();
    expect(screen.getByText('Sold out')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', {name: 'View details'})[1]);
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it('ignores a slow earlier response that resolves after a newer query', async () => {
    const first = deferred<Response>();
    const calls = {count: 0};
    vi.stubGlobal('fetch', vi.fn(() => {
      calls.count += 1;
      if (calls.count === 1) return first.promise;
      return Promise.resolve(jsonResponse({books: [book({id: 2, title: 'Newest Result', score: 0.9})]}));
    }));
    render(<SemanticSearch onSelect={vi.fn()} />);

    const input = screen.getByLabelText('Describe what you are looking for');
    const form = screen.getByRole('form', {name: 'Semantic search'});
    fireEvent.change(input, {target: {value: 'first'}});
    fireEvent.submit(form);
    fireEvent.change(input, {target: {value: 'second'}});
    fireEvent.submit(form);

    expect(await screen.findByRole('heading', {name: 'Newest Result'})).toBeInTheDocument();
    first.resolve(jsonResponse({books: [book({id: 1, title: 'Stale Result', score: 0.9})]}));
    await waitFor(() => expect(screen.queryByRole('heading', {name: 'Stale Result'})).not.toBeInTheDocument());
  });

  it('shows an empty state and a dependency error distinct from no results', async () => {
    const responses = [
      jsonResponse({books: []}),
      jsonResponse({error: {code: 'DEPENDENCY_UNAVAILABLE', message: 'Semantic search is unavailable.'}}, 503)
    ];
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(responses.shift() ?? jsonResponse({books: []}))));
    render(<SemanticSearch onSelect={vi.fn()} />);
    const input = screen.getByLabelText('Describe what you are looking for');

    fireEvent.change(input, {target: {value: 'nothing'}});
    fireEvent.click(screen.getByRole('button', {name: 'Semantic search'}));
    expect(await screen.findByText('No semantically related books found.')).toBeInTheDocument();

    fireEvent.change(input, {target: {value: 'failure'}});
    fireEvent.click(screen.getByRole('button', {name: 'Semantic search'}));
    expect(await screen.findByText('Semantic search is unavailable. Try again later.')).toBeInTheDocument();
  });
});

describe('AC-UI-07 — grounded recommendation cards', () => {
  it('labels the answer as AI, renders D1 price/stock and opens detail', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({
      answer: 'Start with Database Systems.',
      books: [book({stock: 0})]
    }))));
    const onSelect = vi.fn();
    render(<RecommendationPanel onSelect={onSelect} />);

    fireEvent.change(screen.getByLabelText('Ask which book to read'), {target: {value: 'Which first?'}});
    fireEvent.click(screen.getByRole('button', {name: 'Get recommendation'}));

    expect(await screen.findByText('Start with Database Systems.')).toBeInTheDocument();
    expect(screen.getByText('AI suggestion, checked against verified D1 books:')).toBeInTheDocument();
    expect(screen.getByText('$39.00')).toBeInTheDocument();
    expect(screen.getByText('Sold out')).toBeInTheDocument();
    expect(screen.getByText('Price and stock come from the current D1 row.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'View details'}));
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it('renders the explicit no-match response', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({
      answer: 'No relevant verified books found.',
      books: []
    }))));
    render(<RecommendationPanel onSelect={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Ask which book to read'), {target: {value: 'nothing'}});
    fireEvent.click(screen.getByRole('button', {name: 'Get recommendation'}));
    expect(await screen.findByText('AI suggestion, checked against verified D1 books:')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('No relevant verified books found.'));
  });

  it('identifies an unavailable AI service', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({
      error: {code: 'DEPENDENCY_UNAVAILABLE', message: 'AI recommendation is unavailable.'}
    }, 503))));
    render(<RecommendationPanel onSelect={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Ask which book to read'), {target: {value: 'database'}});
    fireEvent.click(screen.getByRole('button', {name: 'Get recommendation'}));
    expect(await screen.findByText('AI recommendation is unavailable. Try again later.')).toBeInTheDocument();
  });
});

describe('AC-EXT-06 — course textbook panel', () => {
  it('shows required books by default and fetches all books when toggled', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url === '/api/courses') {
        return Promise.resolve(jsonResponse({courses: [{id: 1, code: 'DB301', title: 'Database Theory'}]}));
      }
      if (url === '/api/courses/1/books') {
        return Promise.resolve(jsonResponse({books: [{...book(), required: true}]}));
      }
      if (url === '/api/courses/1/books?all=true') {
        return Promise.resolve(jsonResponse({
          books: [{...book(), required: true}, {...book({id: 6, title: 'Advanced SQL', stock: 0, priceCents: 4200}), required: false}]
        }));
      }
      return Promise.resolve(jsonResponse({books: []}));
    }));
    render(<ExtensionPanel onSelect={vi.fn()} />);

    expect(await screen.findByRole('heading', {name: 'Database Systems'})).toBeInTheDocument();
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(screen.queryByRole('heading', {name: 'Advanced SQL'})).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Show all textbooks'));

    expect(await screen.findByRole('heading', {name: 'Advanced SQL'})).toBeInTheDocument();
    expect(screen.getByText('Optional')).toBeInTheDocument();
    expect(screen.getByText('Sold out')).toBeInTheDocument();
    expect(calls).toContain('/api/courses/1/books?all=true');
  });

  it('shows an empty state for a course without required links', async () => {
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/courses') {
        return Promise.resolve(jsonResponse({courses: [{id: 4, code: 'EMPTY', title: 'No Textbooks Yet'}]}));
      }
      return Promise.resolve(jsonResponse({books: []}));
    }));
    render(<ExtensionPanel onSelect={vi.fn()} />);
    expect(await screen.findByText('No required textbooks are linked to this course.')).toBeInTheDocument();
  });

  it('shows an error when the course list fails', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({
      error: {code: 'INTERNAL_ERROR', message: 'The request could not be completed.'}
    }, 500))));
    render(<ExtensionPanel onSelect={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('The request could not be completed.');
  });
});
