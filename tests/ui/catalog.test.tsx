import {act, fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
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

const seeded: BookJson[] = [
  {
    id: 1,
    categoryId: 1,
    title: 'Database Systems',
    author: 'Alex Kim',
    description: 'Introduction to relational databases.',
    priceCents: 3900,
    stock: 5
  },
  {
    id: 2,
    categoryId: 1,
    title: 'Database Design',
    author: 'Sarah Lee',
    description: 'Learn ERD and normalization.',
    priceCents: 3200,
    stock: 0
  }
];

const jsonResponse = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});

function mockApi(overrides: Record<string, () => Response> = {}) {
  return vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    const override = overrides[url];
    if (override) return Promise.resolve(override());
    if (url === '/api/health') return Promise.resolve(jsonResponse({status: 'ok', d1: 1}));
    if (url === '/api/courses') return Promise.resolve(jsonResponse({courses: []}));
    if (url === '/api/books') return Promise.resolve(jsonResponse({books: seeded}));
    if (url === '/api/books/search?q=database&mode=like') return Promise.resolve(jsonResponse({books: seeded}));
    if (url === '/api/books/1') return Promise.resolve(jsonResponse(seeded[0]));
    return Promise.resolve(jsonResponse({error: {code: 'NOT_FOUND', message: 'API route not found.'}}, 404));
  });
}

describe('AC-UI-01 — catalog from the Worker API', () => {
  it('renders the books returned by /api/books with real price and stock', async () => {
    const fetchMock = mockApi();
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    expect(await screen.findByRole('heading', {name: 'Database Systems'})).toBeInTheDocument();
    expect(screen.getByText('$39.00')).toBeInTheDocument();
    expect(screen.getByText('In stock: 5')).toBeInTheDocument();
    expect(screen.getByRole('heading', {name: 'Database Design'})).toBeInTheDocument();
    expect(screen.getByText('Sold out')).toBeInTheDocument();
    expect(screen.getByText('2 books found')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/books', expect.objectContaining({signal: expect.any(AbortSignal)}));
  });

  it('shows a loading message while the catalog request is pending', async () => {
    let resolveBooks: (() => void) | undefined;
    const pending = new Promise<Response>(resolve => { resolveBooks = () => resolve(jsonResponse({books: seeded})); });
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/health') return Promise.resolve(jsonResponse({status: 'ok', d1: 1}));
      if (url === '/api/courses') return Promise.resolve(jsonResponse({courses: []}));
      return new Promise<Response>(resolve => {
        // Every caller receives its own Response: a body can be read once.
        pending.then(() => resolve(jsonResponse({books: seeded})));
      });
    }));
    render(<App />);
    expect(screen.getByText('Loading books…')).toBeInTheDocument();
    await act(async () => { resolveBooks?.(); });
    expect(await screen.findByRole('heading', {name: 'Database Systems'})).toBeInTheDocument();
    expect(screen.queryByText('Loading books…')).not.toBeInTheDocument();
  });
});

describe('AC-UI-02 — search is executed by the Worker', () => {
  it('submits the keyword to /api/books/search and renders the returned ids', async () => {
    const fetchMock = mockApi();
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    await screen.findByRole('heading', {name: 'Database Systems'});

    fireEvent.change(screen.getByLabelText('Search by title or author'), {target: {value: 'database'}});
    fireEvent.click(screen.getByRole('button', {name: 'Search'}));

    expect(await screen.findByText('Search Results')).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(call => String(call[0]))).toContain('/api/books/search?q=database&mode=like');
    expect(screen.getAllByRole('heading', {level: 3}).map(node => node.textContent))
      .toEqual(['Database Systems', 'Database Design']);
  });

  it('shows an empty state, not an error, when the search matches nothing', async () => {
    vi.stubGlobal('fetch', mockApi({'/api/books/search?q=unknownxyz&mode=like': () => jsonResponse({books: []})}));
    render(<App />);
    await screen.findByRole('heading', {name: 'Database Systems'});

    fireEvent.change(screen.getByLabelText('Search by title or author'), {target: {value: 'unknownxyz'}});
    fireEvent.click(screen.getByRole('button', {name: 'Search'}));

    expect(await screen.findByText('No books found.')).toBeInTheDocument();
    expect(screen.getByText('0 books found')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('AC-UI-03 — detail and failure states', () => {
  it('loads the selected book from the detail endpoint', async () => {
    vi.stubGlobal('fetch', mockApi());
    render(<App />);
    await screen.findByRole('heading', {name: 'Database Systems'});

    fireEvent.click(screen.getAllByRole('button', {name: 'View details'})[0]);

    expect(await screen.findByText('Introduction to relational databases.')).toBeInTheDocument();
    expect(screen.getByRole('region', {name: 'Book details'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'Close details'}));
    expect(screen.queryByRole('region', {name: 'Book details'})).not.toBeInTheDocument();
  });

  it('shows an error and no cards when the catalog request fails', async () => {
    vi.stubGlobal('fetch', mockApi({
      '/api/books': () => jsonResponse({error: {code: 'INTERNAL_ERROR', message: 'The request could not be completed.'}}, 500)
    }));
    render(<App />);

    expect(await screen.findByRole('alert')).toHaveTextContent('The request could not be completed.');
    expect(screen.queryByRole('heading', {name: 'Database Systems'})).not.toBeInTheDocument();
    expect(screen.queryByText('0 books found')).not.toBeInTheDocument();
  });
});
