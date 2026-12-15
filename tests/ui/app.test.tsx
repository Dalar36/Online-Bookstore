import {render, screen} from '@testing-library/react';
import {expect, it, vi} from 'vitest';
import App from '../../client/App';

const json = (data: unknown) => new Response(JSON.stringify(data));

it('renders the shell and reports the health API result', async () => {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url === '/api/health') return Promise.resolve(json({status: 'ok', d1: 1}));
    if (url === '/api/books') return Promise.resolve(json({books: []}));
    return Promise.reject(new Error(`unexpected request ${url}`));
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<App />);
  expect(screen.getByRole('heading', {name: 'Online Bookstore'})).toBeInTheDocument();
  expect(await screen.findByText('Worker and D1 connected (SELECT 1).')).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledWith('/api/health', expect.objectContaining({signal: expect.any(AbortSignal)}));
});

it('shows an error instead of inventing a successful connection', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  render(<App />);
  expect(await screen.findByText(/Worker or D1 unavailable/)).toBeInTheDocument();
});
