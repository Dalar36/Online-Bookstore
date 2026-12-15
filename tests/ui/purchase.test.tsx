import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import App from '../../client/App';

type BookJson = {
  id: number;
  categoryId: number;
  title: string;
  author: string;
  description: string;
  priceCents: number;
  stock: number;
};

const book = (stock: number): BookJson => ({
  id: 1,
  categoryId: 1,
  title: 'Database Systems',
  author: 'Alex Kim',
  description: 'Introduction to relational databases.',
  priceCents: 3900,
  stock
});

const jsonResponse = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});

type Call = {url: string; init?: RequestInit};

function installFetch(options: {
  postOrder: (body: Record<string, unknown>) => Promise<Response> | Response;
  stock?: () => number;
}) {
  const calls: Call[] = [];
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({url, init});
    if (url === '/api/health') return Promise.resolve(jsonResponse({status: 'ok', d1: 1}));
    if (url === '/api/courses') return Promise.resolve(jsonResponse({courses: []}));
    if (url === '/api/books') return Promise.resolve(jsonResponse({books: [book(options.stock?.() ?? 5)]}));
    if (url === '/api/books/1') return Promise.resolve(jsonResponse(book(options.stock?.() ?? 5)));
    if (url === '/api/books/search?q=database&mode=fts') {
      return Promise.resolve(jsonResponse({books: [book(options.stock?.() ?? 5)]}));
    }
    if (url === '/api/books/search?q=database&mode=like') {
      return Promise.resolve(jsonResponse({books: [book(options.stock?.() ?? 5)]}));
    }
    if (url === '/api/orders' && init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      return Promise.resolve(options.postOrder(body));
    }
    return Promise.resolve(jsonResponse({error: {code: 'NOT_FOUND', message: 'API route not found.'}}, 404));
  });
  vi.stubGlobal('fetch', fetchMock);
  return {fetchMock, calls};
}

function receipt(overrides: Partial<{orderId: number; qty: number; unitPriceCents: number; totalCents: number}> = {}) {
  const value = {orderId: 42, bookId: 1, qty: 1, unitPriceCents: 3900, totalCents: 3900, ...overrides};
  return value;
}

beforeEach(() => {
  let counter = 0;
  const cryptoApi = globalThis.crypto as Crypto & {randomUUID?: () => string};
  vi.stubGlobal('crypto', {
    ...cryptoApi,
    randomUUID: () => `test-key-${++counter}`
  });
});

async function openDetail() {
  await screen.findByRole('heading', {name: 'Database Systems'});
  fireEvent.click(screen.getByRole('button', {name: 'View details'}));
  await screen.findByRole('button', {name: 'Purchase'});
}

describe('AC-UI-04 — successful purchase', () => {
  it('shows the server receipt and refreshes inventory from D1', async () => {
    let stock = 5;
    const {calls} = installFetch({
      stock: () => stock,
      postOrder: () => {
        stock = 3;
        return jsonResponse(receipt({qty: 2, totalCents: 7800}), 201);
      }
    });
    render(<App />);
    await openDetail();

    fireEvent.change(screen.getByLabelText('Quantity'), {target: {value: '2'}});
    fireEvent.click(screen.getByRole('button', {name: 'Purchase'}));

    expect(await screen.findByRole('region', {name: 'Order receipt'})).toBeInTheDocument();
    expect(screen.getByText('#42')).toBeInTheDocument();
    expect(screen.getByText('$78.00')).toBeInTheDocument();
    expect(screen.getByText('Purchase completed. Inventory has been refreshed.')).toBeInTheDocument();

    // The receipt comes from the server and inventory is re-read afterwards.
    expect(await screen.findByText('In stock: 3')).toBeInTheDocument();
    const post = calls.find(call => call.url === '/api/orders');
    expect(post?.init?.method).toBe('POST');
    expect(JSON.parse(String(post?.init?.body))).toMatchObject({
      customerId: 1,
      bookId: 1,
      qty: 2,
      requestKey: 'test-key-1'
    });
    expect(calls.filter(call => call.url === '/api/books').length).toBeGreaterThan(1);
  });

  it('blocks search and navigation while the purchase is pending', async () => {
    let resolvePost: (response: Response) => void = () => undefined;
    const pending = new Promise<Response>(resolve => { resolvePost = resolve; });
    installFetch({postOrder: () => pending});
    render(<App />);
    await openDetail();

    fireEvent.click(screen.getByRole('button', {name: 'Purchase'}));

    expect(await screen.findByRole('button', {name: 'Purchasing…'})).toBeDisabled();
    expect(screen.getByLabelText('Search by title or author')).toBeDisabled();
    expect(screen.getByRole('button', {name: 'Show all books'})).toBeDisabled();
    expect(screen.getByText('Purchase in progress — navigation is paused.')).toBeInTheDocument();

    await act(async () => { resolvePost(jsonResponse(receipt(), 201)); });
    expect(await screen.findByRole('region', {name: 'Order receipt'})).toBeInTheDocument();
  });
});

describe('AC-UI-05 — failures, retry and key conflict', () => {
  it('reuses the same request key after an uncertain 500 outcome', async () => {
    let attempt = 0;
    const {calls} = installFetch({
      postOrder: () => {
        attempt += 1;
        return attempt === 1
          ? jsonResponse({error: {code: 'INTERNAL_ERROR', message: 'Purchase could not be completed.'}}, 500)
          : jsonResponse(receipt(), 201);
      }
    });
    render(<App />);
    await openDetail();

    fireEvent.click(screen.getByRole('button', {name: 'Purchase'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('The purchase result is uncertain. Retry the same request.');
    expect(screen.getByRole('button', {name: 'Retry same purchase'})).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', {name: 'Retry same purchase'}));
    expect(await screen.findByRole('region', {name: 'Order receipt'})).toBeInTheDocument();

    const bodies = calls
      .filter(call => call.url === '/api/orders')
      .map(call => JSON.parse(String(call.init?.body)) as {requestKey: string});
    expect(bodies).toHaveLength(2);
    expect(bodies[0].requestKey).toBe(bodies[1].requestKey);
  });

  it('shows insufficient stock distinctly and refreshes the book', async () => {
    let stock = 1;
    installFetch({
      stock: () => stock,
      postOrder: () => {
        stock = 0;
        return jsonResponse({error: {code: 'INSUFFICIENT_STOCK', message: 'Only 0 copies available.'}}, 409);
      }
    });
    render(<App />);
    await openDetail();

    fireEvent.click(screen.getByRole('button', {name: 'Purchase'}));

    expect(await screen.findByRole('alert')).toHaveTextContent('Only 0 copies available.');
    await waitFor(() => {
      expect(within(screen.getByRole('region', {name: 'Book details'})).getByText('Sold out')).toBeInTheDocument();
    });
    // A definitive rejection clears the key: the button is a fresh purchase.
    expect(screen.getByRole('button', {name: 'Purchase'})).toBeInTheDocument();
  });

  it('shows an idempotency conflict without retrying the same key', async () => {
    installFetch({
      postOrder: () => jsonResponse({
        error: {code: 'IDEMPOTENCY_CONFLICT', message: 'Request key belongs to another purchase.'}
      }, 409)
    });
    render(<App />);
    await openDetail();

    fireEvent.click(screen.getByRole('button', {name: 'Purchase'}));

    expect(await screen.findByRole('alert')).toHaveTextContent('Request key belongs to another purchase.');
    expect(screen.queryByRole('button', {name: 'Retry same purchase'})).not.toBeInTheDocument();
  });
});

describe('AC-SEARCH-07 — UI mode selector', () => {
  it('sends the selected full-text mode to the Worker', async () => {
    const {calls} = installFetch({postOrder: () => jsonResponse(receipt(), 201)});
    render(<App />);
    await screen.findByRole('heading', {name: 'Database Systems'});

    fireEvent.change(screen.getByLabelText('Search mode'), {target: {value: 'fts'}});
    fireEvent.change(screen.getByLabelText('Search by title or author'), {target: {value: 'database'}});
    fireEvent.click(screen.getByRole('button', {name: 'Search'}));

    expect(await screen.findByText('Search Results')).toBeInTheDocument();
    await waitFor(() => {
      expect(calls.map(call => call.url)).toContain('/api/books/search?q=database&mode=fts');
    });
  });
});
