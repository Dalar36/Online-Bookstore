import {apiError, writesAllowed} from './http';
import {getBook, getBooks, getCategories, searchBooks} from './routes/catalog';
import {handleCourseBooks, handleCourseLink, handleCourses} from './routes/courses';
import {handleOrder, handleOrderStatus} from './routes/orders';
import {handleRecommendations} from './routes/recommendations';
import {handleSemanticSearch} from './routes/semantic';
import {handleReindex} from './routes/admin';
import {drainOutbox, type OrderEventMessage} from './services/outbox';
import {processQueueMessage} from './queue/consumer';
import {enforceAiRateLimit} from './services/rate-limit';

const AI_PATHS = new Set(['/api/books/semantic', '/api/recommendations']);

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path !== '/api' && !path.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      // Apply to future extension mutations and manual outbox drains as well.
      // POST /api/recommendations is a read-only AI action and is exempt.
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) &&
          path !== '/api/recommendations' && !writesAllowed(env.WRITES_ENABLED)) {
        return apiError(403, 'WRITES_DISABLED', 'Purchases and other writes are disabled.');
      }
      if (AI_PATHS.has(path)) {
        const limited = await enforceAiRateLimit(request, env);
        if (limited) return limited;
      }
      if (path === '/api/health' && request.method === 'GET') {
        const result = await env.DB.prepare('SELECT 1 AS ok').first<{ok: number}>();
        if (result?.ok !== 1) return apiError(503, 'DEPENDENCY_UNAVAILABLE', 'Local database unavailable.');
        return Response.json({status: 'ok', d1: result.ok}, {headers: {'Cache-Control': 'no-store'}});
      }
      if (request.method === 'GET') {
        // Exact search and semantic paths must be matched BEFORE book IDs.
        if (path === '/api/books/semantic') return await handleSemanticSearch(request, env);
        if (path === '/api/categories') return await getCategories(env.DB);
        if (path === '/api/books') return await getBooks(env.DB);
        if (path === '/api/books/search') return await searchBooks(env.DB, url.searchParams.get('q'), url.searchParams.get('mode') ?? 'like');
        if (path === '/api/courses') return await handleCourses(env.DB);
        const courseBooks = path.match(/^\/api\/courses\/([^/]+)\/books$/);
        if (courseBooks) return await handleCourseBooks(env.DB, courseBooks[1], url.searchParams.get('all'));
        const detail = path.match(/^\/api\/books\/([^/]+)$/);
        if (detail) {
          if (!/^[1-9]\d*$/.test(detail[1])) return apiError(400, 'INVALID_INPUT', 'Invalid book ID.');
          return await getBook(env.DB, Number(detail[1]));
        }
        const status = path.match(/^\/api\/orders\/([^/]+)\/status$/);
        if (status) return await handleOrderStatus(request, env, status[1]);
      }
      if (request.method === 'POST' && path === '/api/orders') return handleOrder(request, env);
      if (request.method === 'POST' && path === '/api/recommendations') return handleRecommendations(request, env);
      const courseLink = path.match(/^\/api\/courses\/([^/]+)\/books$/);
      if (request.method === 'POST' && courseLink) return await handleCourseLink(request, env, courseLink[1]);
      if (request.method === 'POST' && path === '/api/dev/reindex') return await handleReindex(env);
      return apiError(404, 'NOT_FOUND', 'API route not found.');
    } catch {
      // Do not leak SQL, request keys, provider payloads, stack traces or
      // account details.
      return apiError(500, 'INTERNAL_ERROR', 'The request could not be completed.');
    }
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    if (!writesAllowed(env.WRITES_ENABLED)) return;
    ctx.waitUntil(drainOutbox(env));
  },

  async queue(batch: MessageBatch<OrderEventMessage>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      const outcome = await processQueueMessage(env, message.body);
      if (outcome === 'retry') message.retry();
      else message.ack();
    }
  }
} satisfies ExportedHandler<Env, OrderEventMessage>;
