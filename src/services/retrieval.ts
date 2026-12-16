import {DependencyError} from '../http';
import {BOOK_COLUMNS, type BookRow} from './books';
import {embedText} from './embeddings';

export type VectorMatch = {id: string; score: number};
export type RankedBook = BookRow & {score: number};

export const TOP_K = 10;
export const DEFAULT_MIN_SCORE = 0.6;

// Pure filter used by unit tests: score threshold, positive integer ID, and
// original Vectorize order preserved.
export function selectMatches(matches: VectorMatch[], minScore: number): VectorMatch[] {
  const selected: VectorMatch[] = [];
  for (const match of matches) {
    if (typeof match.score !== 'number' || !Number.isFinite(match.score)) continue;
    if (match.score < minScore) continue;
    if (typeof match.id !== 'string' || !/^[1-9]\d*$/.test(match.id)) continue;
    if (!Number.isSafeInteger(Number(match.id))) continue;
    selected.push({id: match.id, score: match.score});
  }
  return selected;
}

export function parseMinScore(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : DEFAULT_MIN_SCORE;
}

// Hydrate IDs from D1 with one bound IN query, then restore the requested
// order. Missing rows are dropped, which filters stale vectors.
export async function hydrateBooks(db: D1Database, ids: number[]): Promise<BookRow[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];
  const placeholders = unique.map(() => '?').join(', ');
  const {results} = await db.prepare(`
    SELECT ${BOOK_COLUMNS}
    FROM books
    WHERE id IN (${placeholders})
  `).bind(...unique).all<BookRow>();
  const byId = new Map(results.map(book => [book.id, book]));
  return ids.map(id => byId.get(id)).filter((book): book is BookRow => Boolean(book));
}

export async function retrieveBooks(
  env: Env,
  query: string,
  minScore: number
): Promise<RankedBook[]> {
  const vector = await embedText(env, query);
  let result: {matches?: VectorMatch[]};
  try {
    const vectorize = env.VECTORIZE as unknown as {
      query(values: number[], options: {topK: number}): Promise<unknown>;
    };
    result = await vectorize.query(vector, {topK: TOP_K}) as {matches?: VectorMatch[]};
  } catch (error) {
    console.error('Vectorize query failed', error instanceof Error ? error.message : 'unknown');
    throw new DependencyError('Semantic search is unavailable.');
  }

  const matches = Array.isArray(result?.matches) ? result.matches : [];
  const selected = selectMatches(matches, minScore);
  const books = await hydrateBooks(env.DB, selected.map(match => Number(match.id)));
  const scoreById = new Map(selected.map(match => [Number(match.id), match.score]));
  return books.map(book => ({...book, score: scoreById.get(book.id) ?? 0}));
}
