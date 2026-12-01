import { describe, expect, it, vi } from 'vitest';

import { createOutboxDispatcher } from '../src/dispatcher.js';

/**
 * @typedef {object} TestEvent
 * @property {string} id
 * @property {string} eventType
 * @property {string} aggregateType
 * @property {string} aggregateId
 * @property {Record<string, unknown>} payload
 * @property {Date} occurredAt
 * @property {number} attempts
 */

/**
 * @typedef {object} SqlCall
 * @property {'execute' | 'query'} kind
 * @property {string} sql
 * @property {unknown[]} values
 */

/**
 * @param {{
 *   events?: TestEvent[],
 *   add?: ReturnType<typeof vi.fn>,
 *   updateCount?: number,
 *   workerId?: string,
 *   leaseMs?: number,
 *   executeRaw?: (strings: TemplateStringsArray, ...values: unknown[]) => Promise<number>
 * }} [options]
 */
function setup({
  events = [],
  add = vi.fn(async () => ({ id: 'job' })),
  updateCount = 1,
  workerId,
  leaseMs = 30_000,
  executeRaw = vi.fn(async () => updateCount),
} = {}) {
  /** @type {SqlCall[]} */
  const sqlCalls = [];

  const tx = {
    $executeRaw: vi.fn(async (strings, ...values) => {
      sqlCalls.push({ kind: 'execute', sql: strings.join('?'), values });
      return executeRaw(strings, ...values);
    }),
    $queryRaw: vi.fn(async (strings, ...values) => {
      sqlCalls.push({ kind: 'query', sql: strings.join('?'), values });
      return events;
    }),
  };

  const database = {
    $transaction: vi.fn(async (callback) => callback(tx)),
  };

  const queue = { add };

  /** @type {{ database: typeof database, queue: typeof queue, leaseMs: number, workerId?: string }} */
  const dispatcherOptions = { database, queue, leaseMs };

  if (workerId !== undefined) {
    dispatcherOptions.workerId = workerId;
  }

  return {
    dispatcher: createOutboxDispatcher(
      /** @type {import('../src/dispatcher.js').DispatcherOptions} */ (
        /** @type {unknown} */ (dispatcherOptions)
      ),
    ),
    database,
    queue,
    tx,
    sqlCalls,
  };
}

/** @type {TestEvent} */
const event = {
  id: '018e0000-0000-7000-8000-000000000001',
  eventType: 'scan.submitted.v1',
  aggregateType: 'scan',
  aggregateId: 'scan-1',
  payload: { scanId: 'scan-1' },
  occurredAt: new Date('2026-12-01T00:00:00.000Z'),
  attempts: 1,
};

describe('outbox dispatcher', () => {
  it('claims and publishes a batch with stable event job IDs', async () => {
    const state = setup({ events: [event] });
    const result = await state.dispatcher.dispatchBatch();

    expect(result).toEqual({
      claimed: 1,
      published: 1,
      failed: 0,
      lostLease: 0,
    });

    expect(state.queue.add).toHaveBeenCalledWith(
      'scan.submitted.v1',
      expect.objectContaining({
        eventId: event.id,
        payload: event.payload,
      }),
      expect.objectContaining({ jobId: event.id }),
    );

    expect(state.tx.$queryRaw).toHaveBeenCalledOnce();
    expect(state.database.$transaction).toHaveBeenCalledTimes(2);
    expect(state.sqlCalls.some((call) => call.sql.includes('FOR UPDATE SKIP LOCKED'))).toBe(true);
  });

  it('returns an empty result when no events are claimable', async () => {
    const state = setup();

    await expect(state.dispatcher.dispatchBatch()).resolves.toEqual({
      claimed: 0,
      published: 0,
      failed: 0,
      lostLease: 0,
    });

    expect(state.queue.add).not.toHaveBeenCalled();
  });

  it('records a queue publication failure for retry', async () => {
    const state = setup({
      events: [event],
      add: vi.fn(async () => {
        throw new Error('Redis unavailable');
      }),
    });

    const result = await state.dispatcher.dispatchBatch();

    expect(result).toEqual({
      claimed: 1,
      published: 0,
      failed: 1,
      lostLease: 0,
    });

    expect(state.tx.$executeRaw).toHaveBeenCalledTimes(2);
    expect(state.sqlCalls.some((call) => call.sql.includes('last_error = ?'))).toBe(true);
  });

  it('moves an event to DEAD after the final publication attempt', async () => {
    const state = setup({
      events: [{ ...event, attempts: 12 }],
      add: vi.fn(async () => {
        throw new Error('Redis unavailable');
      }),
    });

    await expect(state.dispatcher.dispatchBatch()).resolves.toMatchObject({
      failed: 1,
      lostLease: 0,
    });

    const failureUpdate = state.sqlCalls.find(
      (call) => call.kind === 'execute' && call.sql.includes('last_error = ?'),
    );

    expect(failureUpdate?.values).toContain('DEAD');
  });

  it('does not reclassify a successful queue publish when PostgreSQL acknowledgement fails', async () => {
    const state = setup({ events: [event] });
    state.tx.$executeRaw
      .mockResolvedValueOnce(0)
      .mockRejectedValueOnce(new Error('PostgreSQL acknowledgement failed'));

    await expect(state.dispatcher.dispatchBatch()).rejects.toThrow(
      'PostgreSQL acknowledgement failed',
    );

    expect(state.queue.add).toHaveBeenCalledOnce();
    expect(state.tx.$executeRaw).toHaveBeenCalledTimes(2);
  });

  it('reports a lost lease when the published marker update affects no row', async () => {
    const state = setup({ events: [event], updateCount: 0 });
    const result = await state.dispatcher.dispatchBatch();

    expect(result).toEqual({
      claimed: 1,
      published: 0,
      failed: 0,
      lostLease: 1,
    });
  });

  it('rejects invalid dispatcher configuration', () => {
    expect(() =>
      createOutboxDispatcher({
        database: { $transaction: vi.fn() },
        queue: { add: vi.fn() },
        batchSize: 0,
      }),
    ).toThrow('Dispatcher numeric options must be positive safe integers.');
  });

  it('assigns unique default worker IDs to dispatcher instances in the same process', async () => {
    const first = setup();
    const second = setup();

    await first.dispatcher.dispatchBatch();
    await second.dispatcher.dispatchBatch();

    const firstQuery = first.sqlCalls.find((call) => call.kind === 'query');
    const secondQuery = second.sqlCalls.find((call) => call.kind === 'query');

    if (!firstQuery || !secondQuery) {
      throw new Error('Expected both dispatchers to execute their claim query.');
    }

    const firstWorkerId = firstQuery.values.find((value) => typeof value === 'string');
    const secondWorkerId = secondQuery.values.find((value) => typeof value === 'string');

    expect(firstWorkerId).toMatch(/^outbox-[0-9a-f-]{36}-[0-9a-f-]{36}$/i);
    expect(secondWorkerId).toMatch(/^outbox-[0-9a-f-]{36}-[0-9a-f-]{36}$/i);
    expect(firstWorkerId).not.toBe(secondWorkerId);
  });

  it('preserves the configured worker ID in its unique lease token', async () => {
    const state = setup({ workerId: 'custom-dispatcher' });

    await state.dispatcher.dispatchBatch();

    const query = state.sqlCalls.find((call) => call.kind === 'query');

    if (!query) {
      throw new Error('Expected the dispatcher to execute its claim query.');
    }

    const leaseOwner = query.values.find(
      (value) => typeof value === 'string' && value.startsWith('custom-dispatcher-'),
    );

    expect(leaseOwner).toMatch(/^custom-dispatcher-[0-9a-f-]{36}$/i);
  });

  it('uses a different lease token for each batch of the same dispatcher', async () => {
    const state = setup({ events: [event] });

    await state.dispatcher.dispatchBatch();
    await state.dispatcher.dispatchBatch();

    const claimQueries = state.sqlCalls.filter(
      (call) => call.kind === 'query' && call.sql.includes('WITH candidates'),
    );

    const publishedUpdates = state.sqlCalls.filter(
      (call) => call.kind === 'execute' && call.sql.includes("status = 'PUBLISHED'"),
    );

    expect(claimQueries).toHaveLength(2);
    expect(publishedUpdates).toHaveLength(2);

    const firstLeaseOwner = claimQueries[0].values[claimQueries[0].values.length - 1];
    const secondLeaseOwner = claimQueries[1].values[claimQueries[1].values.length - 1];

    expect(firstLeaseOwner).not.toBe(secondLeaseOwner);
    expect(publishedUpdates[0].values).toContain(firstLeaseOwner);
    expect(publishedUpdates[1].values).toContain(secondLeaseOwner);
  });

  it('counts a lost lease when a failed publication cannot update its claim', async () => {
    const state = setup({
      events: [event],
      updateCount: 0,
      add: vi.fn(async () => {
        throw new Error('Redis unavailable');
      }),
    });

    await expect(state.dispatcher.dispatchBatch()).resolves.toEqual({
      claimed: 1,
      published: 0,
      failed: 0,
      lostLease: 1,
    });
  });
  it('renews the active batch lease while queue publication is pending', async () => {
    vi.useFakeTimers();

    try {
      /** @type {(value: { id: string }) => void} */
      let resolvePublication = () => {};

      const add = vi.fn(
        () =>
          new Promise((resolve) => {
            resolvePublication = resolve;
          }),
      );

      const state = setup({
        events: [event],
        add,
        leaseMs: 3000,
        workerId: 'heartbeat-test',
      });

      const dispatchPromise = state.dispatcher.dispatchBatch();

      await vi.advanceTimersByTimeAsync(1000);

      const renewal = state.sqlCalls.find(
        (call) =>
          call.kind === 'execute' &&
          call.sql.includes('SET locked_at = NOW()') &&
          call.sql.includes('locked_by = ?') &&
          call.sql.includes("status = 'PROCESSING'"),
      );

      expect(renewal).toBeDefined();
      expect(renewal?.sql).toContain("WHERE status = 'PROCESSING'");
      expect(renewal?.sql).toContain('AND locked_by = ?');
      expect(renewal?.values).toHaveLength(1);
      expect(renewal?.values[0]).toMatch(/^heartbeat-test-[0-9a-f-]{36}$/);

      const claim = state.sqlCalls.find(
        (call) => call.kind === 'query' && call.sql.includes('FOR UPDATE SKIP LOCKED'),
      );

      expect(claim?.values).toContain(renewal?.values[0]);

      resolvePublication({ id: 'job' });
      await expect(dispatchPromise).resolves.toMatchObject({
        claimed: 1,
        published: 1,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not overlap lease renewal queries', async () => {
    vi.useFakeTimers();

    try {
      /** @type {(value: number) => void} */
      let resolveRenewal = () => {};

      const executeRaw = vi.fn((strings) =>
        strings.join('?').includes('SET locked_at = NOW()')
          ? new Promise((resolve) => {
              resolveRenewal = resolve;
            })
          : Promise.resolve(1),
      );

      /** @type {(value: { id: string }) => void} */
      let resolvePublication = () => {};

      const add = vi.fn(
        () =>
          new Promise((resolve) => {
            resolvePublication = resolve;
          }),
      );

      const state = setup({
        events: [event],
        add,
        executeRaw,
        leaseMs: 3000,
      });

      const dispatchPromise = state.dispatcher.dispatchBatch();

      await vi.advanceTimersByTimeAsync(2000);

      const renewalCalls = state.sqlCalls.filter(
        (call) =>
          call.kind === 'execute' &&
          call.sql.includes('SET locked_at = NOW()') &&
          call.sql.includes('locked_by = ?'),
      );

      expect(renewalCalls).toHaveLength(1);

      resolveRenewal(1);
      resolvePublication({ id: 'job' });

      await expect(dispatchPromise).resolves.toMatchObject({
        claimed: 1,
        published: 1,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps renewing a long publication and stops after batch completion', async () => {
    vi.useFakeTimers();

    try {
      /** @type {(value: { id: string }) => void} */
      let resolvePublication = () => {};

      const add = vi.fn(
        () =>
          new Promise((resolve) => {
            resolvePublication = resolve;
          }),
      );

      const state = setup({
        events: [event],
        add,
        leaseMs: 3000,
      });

      const dispatchPromise = state.dispatcher.dispatchBatch();

      await vi.advanceTimersByTimeAsync(7000);

      const renewalCountBeforeCompletion = state.sqlCalls.filter(
        (call) =>
          call.kind === 'execute' &&
          call.sql.includes('SET locked_at = NOW()') &&
          call.sql.includes('locked_by = ?') &&
          call.sql.includes("status = 'PROCESSING'"),
      ).length;

      expect(renewalCountBeforeCompletion).toBeGreaterThanOrEqual(6);

      resolvePublication({ id: 'job' });

      await expect(dispatchPromise).resolves.toMatchObject({
        claimed: 1,
        published: 1,
      });

      await vi.advanceTimersByTimeAsync(5000);

      const renewalCountAfterCompletion = state.sqlCalls.filter(
        (call) =>
          call.kind === 'execute' &&
          call.sql.includes('SET locked_at = NOW()') &&
          call.sql.includes('locked_by = ?') &&
          call.sql.includes("status = 'PROCESSING'"),
      ).length;

      expect(renewalCountAfterCompletion).toBe(renewalCountBeforeCompletion);
    } finally {
      vi.useRealTimers();
    }
  });
  it('surfaces a database failure during lease renewal', async () => {
    vi.useFakeTimers();

    try {
      const heartbeatError = new Error('Lease renewal database failure');

      const executeRaw = vi.fn(async (strings) => {
        if (strings.join('?').includes('SET locked_at = NOW()')) {
          throw heartbeatError;
        }

        return 1;
      });

      /** @type {(value: { id: string }) => void} */
      let resolvePublication = () => {};

      const add = vi.fn(
        () =>
          new Promise((resolve) => {
            resolvePublication = resolve;
          }),
      );

      const state = setup({
        events: [event],
        add,
        executeRaw,
        leaseMs: 3000,
      });

      const dispatchPromise = state.dispatcher.dispatchBatch();

      await vi.advanceTimersByTimeAsync(1000);

      expect(add).toHaveBeenCalledOnce();

      resolvePublication({ id: 'job' });

      await expect(dispatchPromise).rejects.toBe(heartbeatError);
    } finally {
      vi.useRealTimers();
    }
  });

  it('surfaces both queue publication and failure persistence errors', async () => {
    const publicationError = new Error('Redis publication failed');
    const persistenceError = new Error('PostgreSQL failure update failed');

    const executeRaw = vi.fn(async (strings) => {
      if (strings.join('?').includes('last_error = ?')) {
        throw persistenceError;
      }

      return 1;
    });

    const state = setup({
      events: [event],
      executeRaw,
      add: vi.fn(async () => {
        throw publicationError;
      }),
    });

    await expect(state.dispatcher.dispatchBatch()).rejects.toMatchObject({
      errors: [publicationError, persistenceError],
    });

    expect(state.queue.add).toHaveBeenCalledOnce();
  });
});
