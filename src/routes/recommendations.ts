import {apiError, DependencyError} from '../http';
import {recommendBooks} from '../services/recommendation';

const MAX_QUESTION_LENGTH = 500;

export async function handleRecommendations(request: Request, env: Env): Promise<Response> {
  let body: {question?: unknown};
  try {
    const value = await request.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid body');
    body = value as {question?: unknown};
  } catch {
    return apiError(400, 'INVALID_INPUT', 'Invalid JSON body.');
  }

  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (question.length === 0 || question.length > MAX_QUESTION_LENGTH) {
    return apiError(400, 'INVALID_INPUT', 'Enter a question of 1-500 characters.');
  }

  try {
    const result = await recommendBooks(env, question);
    return Response.json(result, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) {
    if (error instanceof DependencyError) {
      return apiError(503, 'DEPENDENCY_UNAVAILABLE', 'AI recommendation is unavailable.');
    }
    console.error('Recommendation failed', error instanceof Error ? error.message : 'unknown');
    return apiError(500, 'INTERNAL_ERROR', 'Recommendation could not be completed.');
  }
}
