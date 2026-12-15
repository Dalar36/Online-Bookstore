import {describe, expect, it} from 'vitest';
import {get, post, reset} from '../helpers/lab3';

type BookJson = {
  id: number;
  title: string;
  priceCents: number;
  stock: number;
  required: boolean;
};

type Course = {id: number; code: string; title: string};

const courses = () => get<{courses: Course[]}>('/api/courses');
const courseBooks = (id: number, all = false) =>
  get<{books: BookJson[]}>(`/api/courses/${id}/books${all ? '?all=true' : ''}`);

describe('AC-EXT-01/02/04/06 — course textbook joins', () => {
  it('lists courses from D1', async () => {
    const response = await courses();
    expect(response.status).toBe(200);
    expect(response.body.courses.map(course => course.code)).toEqual(
      expect.arrayContaining(['DB301', 'CS201', 'AI401'])
    );
    const db301 = response.body.courses.find(course => course.code === 'DB301');
    expect(db301).toMatchObject({title: 'Database Theory'});
  });

  it('returns only required books by default and every linked book with all=true', async () => {
    const required = await courseBooks(1);
    expect(required.status).toBe(200);
    expect(required.body.books.map(book => book.id)).toEqual([1, 2]);
    expect(required.body.books.every(book => book.required)).toBe(true);

    const all = await courseBooks(1, true);
    expect(all.status).toBe(200);
    expect(all.body.books.map(book => book.id)).toEqual([1, 2, 6]);
    expect(all.body.books.find(book => book.id === 6)?.required).toBe(false);
  });

  it('returns one shared book from both courses', async () => {
    const db301 = await courseBooks(1);
    const cs201 = await courseBooks(2);
    expect(db301.body.books.map(book => book.id)).toContain(2);
    expect(cs201.body.books.map(book => book.id)).toContain(2);
    expect(cs201.body.books.map(book => book.id)).toEqual([2, 3, 4]);
  });

  it('returns current D1 price and stock, including stock 0', async () => {
    const all = await courseBooks(1, true);
    const book = all.body.books.find(item => item.id === 6);
    expect(book).toMatchObject({stock: 0, priceCents: 4200});
    const detail = await get<{priceCents: number; stock: number}>('/api/books/6');
    expect(book).toMatchObject({priceCents: detail.body.priceCents, stock: detail.body.stock});
  });

  it('returns an empty list for a course without links', async () => {
    const response = await courseBooks(4);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({books: []});
  });

  it('keeps a course with only an optional link empty by default', async () => {
    const required = await courseBooks(98);
    expect(required.body).toEqual({books: []});
    const all = await courseBooks(98, true);
    expect(all.body.books.map(book => book.id)).toEqual([1]);
  });

  it('rejects an unknown course and an invalid all parameter', async () => {
    const missing = await get<{error?: {code?: string}}>('/api/courses/99999/books');
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({error: {code: 'COURSE_NOT_FOUND'}});

    const invalid = await get<{error?: {code?: string}}>('/api/courses/1/books?all=yes');
    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({error: {code: 'INVALID_INPUT'}});
  });
});

describe('AC-EXT-03 — duplicate links', () => {
  it('rejects an existing pair without adding a row', async () => {
    const before = await courseBooks(1, true);
    const response = await post<{error?: {code?: string}}>('/api/courses/1/books', {bookId: 1});
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({error: {code: 'DUPLICATE_LINK'}});
    const after = await courseBooks(1, true);
    expect(after.body).toEqual(before.body);
  });

  it('creates a required link and an optional link, visible only with all=true', async () => {
    await reset();
    const required = await post<{required: boolean}>('/api/courses/4/books', {bookId: 6});
    expect(required.status).toBe(201);
    expect(required.body).toMatchObject({courseId: 4, bookId: 6, required: true});

    const optional = await post<{required: boolean}>('/api/courses/4/books', {bookId: 1, required: false});
    expect(optional.status).toBe(201);
    expect(optional.body.required).toBe(false);

    expect((await courseBooks(4)).body.books.map(book => book.id)).toEqual([6]);
    expect((await courseBooks(4, true)).body.books.map(book => book.id)).toEqual([1, 6]);
  });

  it('rejects missing courses, missing books and invalid bodies', async () => {
    const missingCourse = await post<{error?: {code?: string}}>('/api/courses/99999/books', {bookId: 1});
    expect(missingCourse.status).toBe(404);
    expect(missingCourse.body).toMatchObject({error: {code: 'COURSE_NOT_FOUND'}});

    const missingBook = await post<{error?: {code?: string}}>('/api/courses/1/books', {bookId: 99999});
    expect(missingBook.status).toBe(404);
    expect(missingBook.body).toMatchObject({error: {code: 'BOOK_NOT_FOUND'}});

    const invalid = await post<{error?: {code?: string}}>('/api/courses/1/books', {bookId: 1, required: 'yes'});
    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({error: {code: 'INVALID_INPUT'}});
  });
});
