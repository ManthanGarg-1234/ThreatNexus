import { describe, expect, it, vi } from 'vitest';
import { UnrecoverableError } from 'bullmq';

import { createWorkerRuntime } from '../src/runtime.js';
import { validateWorkerJob } from '../src/job-contract.js';

const event = {
  eventId: '018e0000-0000-7000-8000-000000000001',
  eventType: 'scan.submitted.v1',
  aggregateType: 'scan',
  aggregateId: 'scan-1',
  payload: { scanId: 'scan-1' },
  occurredAt: '2026-12-01T00:00:00.000Z',
};

/**
 * @param {Partial<Parameters<typeof createWorkerRuntime>[0]>} [options]
 */
function createRuntime({
  handlers = [{ eventType: event.eventType, handle: vi.fn(async () => {}) }],
} = {}) {
  const tx = {
    $executeRaw: vi.fn(async () => 0),
    $queryRaw: vi.fn(async () => [{ event_id: event.eventId }]),
  };
  const fakeDatabase = {
    $transaction: vi.fn(async (callback) => callback(tx)),
    workerDeadLetter: { upsert: vi.fn(async () => {}) },
    scan: { updateMany: vi.fn(async () => ({ count: 1 })) },
  };

  /** @type {InstanceType<typeof FakeQueue> | undefined} */
  let queueInstance;

  class FakeQueue {
    /**
     * @param {string} _name
     * @param {import('bullmq').QueueOptions<import('bullmq').ConnectionOptions>} _options
     */
    constructor(_name, _options) {
      queueInstance = this;
    }

    waitUntilReady = vi.fn(async () => this);
    close = vi.fn(async () => {});
    add = vi.fn(async () => {});
  }

  /** @type {InstanceType<typeof FakeWorker> | undefined} */
  let workerInstance;

  class FakeWorker {
    /**
     * @param {string} name
     * @param {(job: import('bullmq').Job) => Promise<unknown>} processor
     * @param {import('bullmq').WorkerOptions} options
     */
    constructor(name, processor, options) {
      this.name = name;
      this.processor = processor;
      this.options = options;
      this.listeners = new Map();
      workerInstance = this;
    }

    /** @type {string} */
    name;
    /** @type {Map<string, (...args: unknown[]) => unknown>} */
    listeners;
    /** @type {(job: import('bullmq').Job) => Promise<unknown>} */
    processor;
    /** @type {import('bullmq').WorkerOptions} */
    options;
    waitUntilReady = vi.fn(async () => this);
    close = vi.fn(async () => {});
    run = vi.fn(async () => {});

    /**
     * @param {string} name
     * @param {(...args: unknown[]) => unknown} listener
     */
    on(name, listener) {
      this.listeners.set(name, listener);
      return this;
    }
  }

  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

  const database = /** @type {import('@threatnexus/database').PrismaClientInstance} */ (
    /** @type {unknown} */ (fakeDatabase)
  );

  const runtime = createWorkerRuntime({
    database,
    redisUrl: 'redis://localhost:6380/0',
    queueName: 'threatnexus-events',
    handlers,
    WorkerClass: /** @type {typeof import('bullmq').Worker} */ (
      /** @type {unknown} */ (FakeWorker)
    ),
    QueueClass: /** @type {typeof import('bullmq').Queue} */ (/** @type {unknown} */ (FakeQueue)),
    logger,
    pollIntervalMs: 60_000,
  });

  if (!workerInstance || !queueInstance) {
    throw new Error('Expected the worker runtime to create BullMQ resources.');
  }

  return {
    runtime,
    database: fakeDatabase,
    tx,
    handlers,
    worker: workerInstance,
    queue: queueInstance,
    logger,
  };
}

describe('worker job contracts', () => {
  it('accepts a versioned event envelope with a stable UUIDv7 job ID', () => {
    expect(validateWorkerJob({ id: event.eventId, name: event.eventType, data: event })).toEqual(
      event,
    );
  });

  it.each([
    ['mismatched job ID', { id: 'another-id', name: event.eventType, data: event }],
    ['unsupported event type version', { id: event.eventId, name: 'scan.submitted', data: event }],
    [
      'mismatched event name',
      {
        id: event.eventId,
        name: 'scan.other.v1',
        data: { ...event, eventType: 'scan.submitted.v1' },
      },
    ],
    [
      'non-object payload',
      { id: event.eventId, name: event.eventType, data: { ...event, payload: [] } },
    ],
  ])('rejects %s as non-retryable', (_label, job) => {
    expect(() => validateWorkerJob(job)).toThrow(UnrecoverableError);
  });
});

describe('worker runtime', () => {
  it('requires explicit consumers instead of acknowledging unhandled business events', () => {
    expect(() => createRuntime({ handlers: [] })).toThrow(
      'At least one versioned job handler must be registered.',
    );
  });

  it('runs handler effects in a durable inbox transaction and closes resources gracefully', async () => {
    const handler = vi.fn(async ({ tx: transaction, event: received }) => {
      expect(transaction).toBe(tx);
      expect(received.eventId).toBe(event.eventId);
      return 'processed';
    });
    const { runtime, database, tx, worker, queue } = createRuntime({
      handlers: [{ eventType: event.eventType, handle: handler }],
    });

    await runtime.start();
    expect(runtime.isReady()).toBe(true);

    await expect(
      worker.processor(
        /** @type {import('bullmq').Job} */ (
          /** @type {unknown} */ ({ id: event.eventId, name: event.eventType, data: event })
        ),
      ),
    ).resolves.toEqual({ processed: true, result: 'processed' });

    expect(database.$transaction).toHaveBeenCalledOnce();
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(handler).toHaveBeenCalledOnce();

    await runtime.stop();
    expect(runtime.isReady()).toBe(false);
    expect(worker.close).toHaveBeenCalledOnce();
    expect(queue.close).toHaveBeenCalledOnce();
  });

  it('does not execute a consumer for a duplicate inbox event', async () => {
    const { runtime, tx, handlers, worker } = createRuntime();
    tx.$queryRaw.mockResolvedValue([]);

    await expect(
      worker.processor(
        /** @type {import('bullmq').Job} */ (
          /** @type {unknown} */ ({ id: event.eventId, name: event.eventType, data: event })
        ),
      ),
    ).resolves.toEqual({ processed: false });

    expect(handlers[0].handle).not.toHaveBeenCalled();
    expect(runtime.isReady()).toBe(false);
  });

  it('aborts timed-out work and rolls back its inbox transaction', async () => {
    const handler = vi.fn(
      ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        }),
    );
    const { runtime, worker } = createRuntime({
      handlers: [{ eventType: event.eventType, timeoutMs: 10, handle: handler }],
    });

    await expect(
      worker.processor(
        /** @type {import('bullmq').Job} */ (
          /** @type {unknown} */ ({ id: event.eventId, name: event.eventType, data: event })
        ),
      ),
    ).rejects.toThrow('exceeded its configured 10ms timeout');

    expect(handler).toHaveBeenCalledOnce();
    await runtime.stop();
  });

  it('stops the dispatcher timer and drains the current dispatch before closing', async () => {
    const { runtime, worker, queue } = createRuntime();
    await runtime.start();
    await runtime.stop();

    expect(worker.close).toHaveBeenCalledOnce();
    expect(queue.close).toHaveBeenCalledOnce();
  });

  it('records exhausted jobs as durable dead letters', async () => {
    const { runtime, database, worker } = createRuntime();
    const failure = worker.listeners.get('failed');

    if (!failure) {
      throw new Error('Expected the worker to register a failed-job listener.');
    }

    failure(
      {
        id: event.eventId,
        data: event,
        attemptsMade: 5,
        opts: { attempts: 5 },
      },
      new Error('consumer failed'),
    );

    await vi.waitFor(() => {
      expect(database.workerDeadLetter.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            consumerName_eventId: {
              consumerName: event.eventType,
              eventId: event.eventId,
            },
          },
          create: expect.objectContaining({
            eventType: event.eventType,
            attempts: 5,
            lastError: 'consumer failed',
          }),
        }),
      );
    });

    await runtime.stop();
  });

  it('marks exhausted scan jobs failed with a non-terminal status guard', async () => {
    const { runtime, database, worker } = createRuntime();
    const failure = worker.listeners.get('failed');

    if (!failure) {
      throw new Error('Expected the worker to register a failed-job listener.');
    }

    failure(
      {
        id: event.eventId,
        data: {
          ...event,
          eventType: 'scan.requested.v1',
          payload: { scanId: '018e0000-0000-7000-8000-000000000002' },
        },
        attemptsMade: 5,
        opts: { attempts: 5 },
      },
      new Error('consumer failed'),
    );

    await vi.waitFor(() => {
      expect(database.scan.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: '018e0000-0000-7000-8000-000000000002',
            status: { in: ['PENDING', 'QUEUED', 'PROCESSING'] },
          },
          data: expect.objectContaining({
            status: 'FAILED',
            processingAt: null,
            failureMessage: 'Secure analysis could not be completed safely.',
          }),
        }),
      );
    });

    await runtime.stop();
  });

  it('waits for pending dead-letter persistence before completing graceful shutdown', async () => {
    const { runtime, database, worker } = createRuntime();

    /** @type {(() => void) | undefined} */
    let resolveWrite;

    database.workerDeadLetter.upsert.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveWrite = () => resolve();
        }),
    );

    const failure = worker.listeners.get('failed');
    if (!failure) {
      throw new Error('Expected the worker to register a failed-job listener.');
    }

    failure(
      {
        id: event.eventId,
        data: event,
        attemptsMade: 5,
        opts: { attempts: 5 },
      },
      new Error('consumer failed'),
    );

    await vi.waitFor(() => {
      expect(database.workerDeadLetter.upsert).toHaveBeenCalledOnce();
    });

    let shutdownSettled = false;
    const shutdown = runtime.stop().then(() => {
      shutdownSettled = true;
    });

    await vi.waitFor(() => {
      expect(worker.close).toHaveBeenCalledOnce();
    });

    await Promise.resolve();
    expect(shutdownSettled).toBe(false);

    if (!resolveWrite) {
      throw new Error('Expected the dead-letter write to remain pending.');
    }

    resolveWrite();
    await shutdown;

    expect(shutdownSettled).toBe(true);
  });

  it('reports dead-letter persistence failure during graceful shutdown', async () => {
    const { runtime, database, worker, logger } = createRuntime();

    database.workerDeadLetter.upsert.mockRejectedValueOnce(new Error('database unavailable'));

    const failure = worker.listeners.get('failed');
    if (!failure) {
      throw new Error('Expected the worker to register a failed-job listener.');
    }

    failure(
      {
        id: event.eventId,
        data: event,
        attemptsMade: 5,
        opts: { attempts: 5 },
      },
      new Error('consumer failed'),
    );

    await vi.waitFor(() => {
      expect(database.workerDeadLetter.upsert).toHaveBeenCalledOnce();
      expect(logger.error).toHaveBeenCalledWith(
        'Unable to persist terminal worker failure:',
        'database unavailable',
      );
    });

    await expect(runtime.stop()).rejects.toMatchObject({
      name: 'AggregateError',
      message: 'Worker shutdown encountered failures.',
      errors: [
        expect.objectContaining({
          message: expect.stringContaining('database unavailable'),
        }),
      ],
    });

    expect(worker.close).toHaveBeenCalledOnce();
  });

  it('reports dead-letter persistence failure during forced shutdown', async () => {
    const { runtime, database, worker, queue } = createRuntime();

    database.workerDeadLetter.upsert.mockRejectedValueOnce(new Error('database unavailable'));

    const failure = worker.listeners.get('failed');
    if (!failure) {
      throw new Error('Expected the worker to register a failed-job listener.');
    }

    failure(
      {
        id: event.eventId,
        data: event,
        attemptsMade: 5,
        opts: { attempts: 5 },
      },
      new Error('consumer failed'),
    );

    await vi.waitFor(() => {
      expect(database.workerDeadLetter.upsert).toHaveBeenCalledOnce();
    });

    await expect(runtime.forceClose()).rejects.toMatchObject({
      name: 'AggregateError',
      message: 'Worker shutdown encountered failures.',
      errors: [
        expect.objectContaining({
          message: expect.stringContaining('database unavailable'),
        }),
      ],
    });

    expect(worker.close).toHaveBeenCalledWith(true);
    expect(queue.close).toHaveBeenCalledOnce();
  });
  it('does not persist retryable failures before the configured attempt limit', () => {
    const { database, worker } = createRuntime();
    const failure = worker.listeners.get('failed');

    if (!failure) {
      throw new Error('Expected the worker to register a failed-job listener.');
    }

    failure(
      {
        id: event.eventId,
        data: event,
        attemptsMade: 1,
        opts: { attempts: 5 },
      },
      new Error('temporary provider timeout'),
    );

    expect(database.workerDeadLetter.upsert).not.toHaveBeenCalled();
  });
});
