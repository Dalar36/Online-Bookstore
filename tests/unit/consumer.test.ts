import {describe, expect, it} from 'vitest';
import {processQueueMessage} from '../../src/queue/consumer';

// Minimal D1 double: `prepare(sql).bind(...).first()` decides by SQL text,
// and batch() either succeeds or rejects.
function fakeEnv(options: {exists: boolean; batchError?: boolean; inbox: boolean}): Env {
  return {
    DB: {
      prepare(sql: string) {
        const statement = {
          bind() {
            return {
              first: async (): Promise<unknown> => {
                if (sql.includes('FROM order_events')) {
                  return options.exists ? {id: 101} : null;
                }
                if (sql.includes('FROM processed_events')) {
                  return options.inbox ? {event_id: 101} : null;
                }
                return null;
              },
              run: async () => ({success: true})
            };
          },
          first: async () => null
        };
        return statement as unknown as ReturnType<D1Database['prepare']>;
      },
      batch: async () => {
        if (options.batchError) throw new Error('simulated batch failure');
        return [];
      }
    } as unknown as D1Database
  } as Env;
}

describe('queue consumer decisions', () => {
  it('acknowledges a malformed message without touching D1', async () => {
    expect(await processQueueMessage(fakeEnv({exists: false, inbox: false}), {})).toBe('invalid');
    expect(await processQueueMessage(fakeEnv({exists: false, inbox: false}), {eventId: '1'})).toBe('invalid');
    expect(await processQueueMessage(fakeEnv({exists: false, inbox: false}), {eventId: -4})).toBe('invalid');
  });

  it('acknowledges an unknown event ID', async () => {
    expect(await processQueueMessage(fakeEnv({exists: false, inbox: false}), {eventId: 101})).toBe('invalid');
  });

  it('retries when the batch fails and no inbox row exists', async () => {
    expect(await processQueueMessage(fakeEnv({exists: true, batchError: true, inbox: false}), {eventId: 101}))
      .toBe('retry');
  });

  it('treats an inbox row after a failed batch as a duplicate', async () => {
    expect(await processQueueMessage(fakeEnv({exists: true, batchError: true, inbox: true}), {eventId: 101}))
      .toBe('duplicate');
  });
});
