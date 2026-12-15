import {DependencyError} from '../http';

export const EMBEDDING_MODEL = '@cf/baai/bge-small-en-v1.5';
export const EMBEDDING_DIMENSIONS = 384;

type EmbeddingOutput = {data?: number[][]};

// Workers AI returns {data:[[...384 floats...]]} for bge-small. Treat any
// other shape as a dependency failure rather than sending a wrong-size vector
// to Vectorize.
export async function embedText(env: Env, text: string): Promise<number[]> {
  let output: EmbeddingOutput;
  try {
    const ai = env.AI as unknown as {run(model: string, input: unknown): Promise<unknown>};
    output = await ai.run(EMBEDDING_MODEL, {text: [text]}) as EmbeddingOutput;
  } catch (error) {
    console.error('Embedding call failed', error instanceof Error ? error.message : 'unknown');
    throw new DependencyError('Embedding service is unavailable.');
  }
  const values = output?.data?.[0];
  if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS ||
      values.some(value => typeof value !== 'number' || !Number.isFinite(value))) {
    throw new DependencyError('Embedding service returned an invalid vector.');
  }
  return values;
}
