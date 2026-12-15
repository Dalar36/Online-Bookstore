import {apiError, DependencyError} from '../http';
import {parseMinScore, retrieveBooks} from '../services/retrieval';

const MAX_QUERY_LENGTH = 500;

export async function handleSemanticSearch(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const query = (url.searchParams.get('q') ?? '').trim();
  if (query.length === 0 || query.length > MAX_QUERY_LENGTH) {
    return apiError(400, 'INVALID_INPUT', 'Semantic query must contain 1-500 characters.');
  }
  try {
    const books = await retrieveBooks(env, query, parseMinScore(env.MIN_SEMANTIC_SCORE));
    return Response.json({books}, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) {
    if (error instanceof DependencyError) {
      return apiError(503, 'DEPENDENCY_UNAVAILABLE', 'Semantic search is unavailable.');
    }
    console.error('Semantic search failed', error instanceof Error ? error.message : 'unknown');
    return apiError(500, 'INTERNAL_ERROR', 'Semantic search could not be completed.');
  }
}
