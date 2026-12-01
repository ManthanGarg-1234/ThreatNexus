import { describe, expect, it, vi } from 'vitest';

import { createOutboxQueue, redisUrlToBullConnection } from '../src/queue.js';

describe('BullMQ queue configuration', () => {
  it('parses a local Redis URL', () => {
    expect(redisUrlToBullConnection('redis://localhost:6380/2')).toMatchObject({
      host: 'localhost',
      port: 6380,
      db: 2,
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    });
  });

  it('parses credentials and TLS for rediss URLs', () => {
    expect(redisUrlToBullConnection('rediss://worker:p%40ss@example.test:6381/4')).toMatchObject({
      host: 'example.test',
      port: 6381,
      db: 4,
      username: 'worker',
      password: 'p@ss',
      tls: {},
    });
  });

  it('rejects unsupported protocols and invalid database paths', () => {
    expect(() => redisUrlToBullConnection('http://localhost:6380')).toThrow(
      /redis:\/\/ or rediss:\/\//,
    );
    expect(() => redisUrlToBullConnection('redis://localhost/not-a-db')).toThrow(/database path/);
    expect(() => redisUrlToBullConnection('redis://localhost/0?tls=true')).toThrow(
      /query parameters/,
    );
    expect(() => redisUrlToBullConnection('redis://user:p%xx@localhost/0')).toThrow(
      /percent encoding/,
    );
  });

  it('creates the queue with bounded job retention defaults', () => {
    /** @type {string | undefined} */
    let capturedName;

    /** @type {import('bullmq').QueueOptions<import('bullmq').ConnectionOptions> | undefined} */
    let capturedOptions;

    class FakeQueue {
      /**
       * @param {string} name
       * @param {import('bullmq').QueueOptions<import('bullmq').ConnectionOptions>} options
       */
      constructor(name, options) {
        capturedName = name;
        capturedOptions = options;
      }
    }

    const queue = createOutboxQueue({
      name: 'threatnexus-events',
      redisUrl: 'redis://localhost:6380/0',
      QueueClass: /** @type {import('../src/queue.js').QueueConstructor} */ (
        /** @type {unknown} */ (FakeQueue)
      ),
    });

    expect(queue).toBeInstanceOf(FakeQueue);
    expect(capturedName).toBe('threatnexus-events');

    if (!capturedOptions?.defaultJobOptions) {
      throw new Error('Expected default BullMQ job options to be configured.');
    }

    const retention = capturedOptions.defaultJobOptions.removeOnComplete;
    expect(capturedOptions.defaultJobOptions).toMatchObject({
      attempts: 5,
      backoff: { type: 'exponential', delay: 1000 },
    });

    if (typeof retention !== 'object' || retention === null || !('count' in retention)) {
      throw new Error('Expected bounded completed-job retention options.');
    }

    expect(retention.count).toBe(10000);
  });

  it('rejects unsafe queue names', () => {
    expect(() =>
      createOutboxQueue({
        name: 'invalid queue name',
        redisUrl: 'redis://localhost:6380/0',
        QueueClass: vi.fn(),
      }),
    ).toThrow(/Queue name/);
  });
});
