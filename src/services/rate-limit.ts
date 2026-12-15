import {apiError} from '../http';

// Cloudflare Rate Limiting binding. The key is intentionally simple: the
// demo has no accounts, so IP is a cost control, not authentication.
export function clientKey(request: Request): string {
  return request.headers.get('CF-Connecting-IP') ?? 'unknown-client';
}

export async function enforceAiRateLimit(request: Request, env: Env): Promise<Response | null> {
  if (!env.AI_LIMITER) {
    // Fail closed: an exposed AI route without a limiter is a misconfiguration.
    return apiError(503, 'DEPENDENCY_UNAVAILABLE', 'AI rate limiting is not configured.');
  }
  try {
    const result = await env.AI_LIMITER.limit({key: clientKey(request)});
    if (!result.success) {
      return apiError(429, 'RATE_LIMITED', 'Too many AI requests. Please try again later.');
    }
    return null;
  } catch (error) {
    console.error('Rate limit check failed', error instanceof Error ? error.message : 'unknown');
    return apiError(503, 'DEPENDENCY_UNAVAILABLE', 'AI rate limiting is unavailable.');
  }
}
