import {describe, expect, it, vi} from 'vitest';
import {DependencyError} from '../../src/http';
import {drainOutbox, hasOrderQueue, publishOrderEvent} from '../../src/services/outbox';

// Regression for the real Phase B failure recorded in
// evidence/tests/integration.txt: "Order event publication failed 902 Cannot
// read properties of undefined (reading 'send')". A Worker without the Queue
// binding must fail with a controlled DependencyError instead of a TypeError.

function envWithoutQueue(): Env {
  return {
    DB: {
      prepare() {
        const statement = {
          bind: () => statement,
          run: async () => ({success: true, meta: {}}),
          first: async () => null,
          all: async () => ({results: []})
        };
        return statement;
      },
      batch: async () => []
    }
  } as unknown as Env;
}

describe('outbox publication without a Queue binding', () => {
  it('reports the binding as absent', () => {
    expect(hasOrderQueue(envWithoutQueue())).toBe(false);
  });

  it('throws DependencyError instead of a TypeError', async () => {
    await expect(publishOrderEvent(envWithoutQueue(), 902)).rejects.toBeInstanceOf(DependencyError);
    await expect(publishOrderEvent(envWithoutQueue(), 902)).rejects.toThrow('Order queue is unavailable.');
  });

  it('drain logs the event id and continues when the binding is missing', async () => {
    const env = envWithoutQueue();
    const events = [{id: 902}, {id: 903}];
    env.DB.prepare = (() => {
      const statement = {
        bind: () => statement,
        run: async () => ({success: true, meta: {}}),
        first: async () => null,
        all: async () => ({results: events})
      };
      return statement;
    }) as unknown as Env['DB']['prepare'];
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(drainOutbox(env)).resolves.toBe(0);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[0][1]).toBe(902);
    expect(spy.mock.calls[0][2]).toBe('Order queue is unavailable.');
    spy.mockRestore();
  });
});
