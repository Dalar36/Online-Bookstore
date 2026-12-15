import type {Book, Category, Course, CourseBook, Health, Purchase, Receipt, RankedBook, RecommendationResult} from './types';
export type ErrorCode = 'INVALID_INPUT' | 'WRITES_DISABLED' | 'CUSTOMER_NOT_FOUND' | 'BOOK_NOT_FOUND' |
  'INSUFFICIENT_STOCK' | 'IDEMPOTENCY_CONFLICT' | 'ORDER_NOT_FOUND' | 'COURSE_NOT_FOUND' | 'DUPLICATE_LINK' |
  'RATE_LIMITED' | 'DEPENDENCY_UNAVAILABLE' | 'INTERNAL_ERROR' | 'NOT_IMPLEMENTED' | 'NOT_FOUND' |
  'METHOD_NOT_ALLOWED' | 'UNKNOWN';
export class ApiError extends Error {
  constructor(public status: number, public code: ErrorCode, message: string) { super(message); this.name = 'ApiError'; }
}
async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, init);
  if (!r.ok) {
    const body = await r.json().catch(() => null) as {error?: {code?: ErrorCode; message?: string}} | null;
    throw new ApiError(r.status, body?.error?.code ?? 'UNKNOWN', body?.error?.message ?? `HTTP ${r.status}`);
  }
  // TODO: Lab 1+ validate runtime shape at each real API boundary.
  return await r.json() as T;
}
export async function getHealth(signal?: AbortSignal): Promise<Health> {
  const h = await json<Health>('/api/health', {signal});
  if (h?.status !== 'ok' || h.d1 !== 1) throw new Error('Invalid health response');
  return h;
}
export const getCategories = (signal?: AbortSignal) => json<{categories: Category[]}>('/api/categories', {signal});
export const getBooks = (signal?: AbortSignal) => json<{books: Book[]}>('/api/books', {signal});
export const getBook = (id: number, signal?: AbortSignal) => json<Book>(`/api/books/${id}`, {signal});
export const searchBooks = (q: string, mode: 'like' | 'fts' = 'like', signal?: AbortSignal) =>
  json<{books: Book[]}>(`/api/books/search?q=${encodeURIComponent(q)}&mode=${mode}`, {signal});
export const purchase = (body: Purchase) => json<Receipt>('/api/orders', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
export const getOrderStatus = (id: number, key: string, signal?: AbortSignal) =>
  json<{status: 'pending' | 'processed'}>(`/api/orders/${id}/status`, {headers: {'X-Request-Key': key}, signal});
export const semanticSearch = (q: string, signal?: AbortSignal) =>
  json<{books: RankedBook[]}>(`/api/books/semantic?q=${encodeURIComponent(q)}`, {signal});
export const recommend = (question: string, signal?: AbortSignal) =>
  json<RecommendationResult>('/api/recommendations', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({question}), signal});

export const getCourses = (signal?: AbortSignal) => json<{courses: Course[]}>('/api/courses', {signal});
export const getCourseBooks = (id: number, all: boolean, signal?: AbortSignal) =>
  json<{books: CourseBook[]}>(`/api/courses/${id}/books${all ? '?all=true' : ''}`, {signal});
export const linkCourseBook = (courseId: number, bookId: number, required = true) =>
  json<{courseId: number; bookId: number; required: boolean}>(`/api/courses/${courseId}/books`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({bookId, required})
  });
