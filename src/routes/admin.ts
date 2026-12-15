import {apiError, DependencyError, writesAllowed} from '../http';
import {reindexBooks} from '../services/indexing';

// Hidden development-only administrative route. It requires both the write
// guard and a separate indexing flag; the deployed demo keeps the flag false
// and must not expose this path.
export async function handleReindex(env: Env): Promise<Response> {
  if (!writesAllowed(env.WRITES_ENABLED)) {
    return apiError(403, 'WRITES_DISABLED', 'Writes are disabled.');
  }
  const indexingEnabled = String(env.AI_INDEXING_ENABLED) === 'true';
  if (!indexingEnabled) {
    return apiError(404, 'NOT_FOUND', 'API route not found.');
  }
  try {
    const indexed = await reindexBooks(env);
    return Response.json({indexed}, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) {
    if (error instanceof DependencyError) {
      return apiError(503, 'DEPENDENCY_UNAVAILABLE', 'Vector indexing is unavailable.');
    }
    console.error('Reindex failed', error instanceof Error ? error.message : 'unknown');
    return apiError(500, 'INTERNAL_ERROR', 'Indexing could not be completed.');
  }
}
