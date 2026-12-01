import { describe, expect, it, vi } from 'vitest';

import {
  checkRedisConnection,
  closeRedisClient,
  createRedisClient,
  parseRedisUrl,
} from '../src/index.js';

describe('Redis client', () => {
  it('parses Redis connection URLs with their protocol, credentials, database and TLS', () => {
    expect(parseRedisUrl('rediss://user:p%40ss@example.test:6381/4')).toMatchObject({
      host: 'example.test',
      port: 6381,
      db: 4,
      username: 'user',
      password: 'p@ss',
      tls: {},
    });

    expect(parseRedisUrl('redis://[::1]')).toMatchObject({
      host: '[::1]',
      port: 6379,
      db: 0,
    });
  });

  it.each([
    ['unsupported protocol', 'http://localhost'],
    ['empty hostname', 'redis:///0'],
    ['query parameters', 'redis://localhost/0?tls=true'],
    ['empty query marker', 'redis://localhost/0?'],
    ['fragment', 'redis://localhost/0#fragment'],
    ['empty fragment marker', 'redis://localhost/0#'],
    ['malformed credentials encoding', 'redis://user:p%xx@localhost/0'],
    ['invalid database path', 'redis://localhost/not-a-db'],
    ['leading-zero database path', 'redis://localhost/01'],
    ['database outside safe range', 'redis://localhost/9007199254740992'],
    ['port zero', 'redis://localhost:0'],
    ['port above range', 'redis://localhost:65536'],
    ['surrounding whitespace', ' redis://localhost/0 '],
  ])('rejects %s', (_description, url) => {
    expect(() => parseRedisUrl(url)).toThrow(TypeError);
  });

  it('creates a lazy Redis client with bounded command retries', () => {
    class FakeRedis {
      /** @type {string} */
      url;

      /** @type {import('ioredis').RedisOptions} */
      options;

      /**
       * @param {string} url
       * @param {import('ioredis').RedisOptions} options
       */
      constructor(url, options) {
        this.url = url;
        this.options = options;
      }
    }

    const RedisTestClass = /** @type {typeof import('ioredis').Redis} */ (
      /** @type {unknown} */ (FakeRedis)
    );

    const client = /** @type {FakeRedis} */ (
      /** @type {unknown} */ (
        createRedisClient({
          url: 'redis://localhost:6380/0',
          RedisClass: RedisTestClass,
        })
      )
    );

    expect(client).toBeInstanceOf(FakeRedis);
    expect(client.url).toBe('redis://localhost:6380/0');
    expect(client.options).toMatchObject({
      lazyConnect: true,
      enableReadyCheck: true,
      connectTimeout: 5000,
      commandTimeout: 3000,
      maxRetriesPerRequest: 1,
    });
  });

  it('rejects invalid Redis URLs', () => {
    expect(() =>
      createRedisClient({
        url: 'http://localhost:6380',
      }),
    ).toThrow('Redis URL must use redis:// or rediss://.');
  });

  it('connects lazily and verifies the PONG response', async () => {
    const client = {
      status: 'wait',
      connect: vi.fn(async () => {
        client.status = 'ready';
      }),
      ping: vi.fn(async () => 'PONG'),
    };

    await expect(checkRedisConnection(client)).resolves.toBe(true);
    expect(client.connect).toHaveBeenCalledOnce();
    expect(client.ping).toHaveBeenCalledOnce();
  });

  it('does not reconnect an already ready client', async () => {
    const client = {
      status: 'ready',
      connect: vi.fn(),
      ping: vi.fn(async () => 'PONG'),
    };

    await expect(checkRedisConnection(client)).resolves.toBe(true);
    expect(client.connect).not.toHaveBeenCalled();
    expect(client.ping).toHaveBeenCalledOnce();
  });

  it('returns false for an unexpected ping response', async () => {
    const client = {
      status: 'ready',
      connect: vi.fn(),
      ping: vi.fn(async () => 'NOT_PONG'),
    };

    await expect(checkRedisConnection(client)).resolves.toBe(false);
  });

  it('returns false when Redis is disconnected', async () => {
    const client = {
      status: 'end',
      connect: vi.fn(),
      ping: vi.fn(),
    };

    await expect(checkRedisConnection(client)).resolves.toBe(false);
    expect(client.ping).not.toHaveBeenCalled();
  });

  it('returns false when the Redis health check exceeds its deadline', async () => {
    const client = {
      status: 'ready',
      connect: vi.fn(),
      ping: vi.fn(() => new Promise(() => {})),
    };

    await expect(checkRedisConnection(client, { timeoutMs: 15 })).resolves.toBe(false);
  });

  it('rejects an invalid health-check timeout', async () => {
    await expect(
      checkRedisConnection({ status: 'ready', connect: vi.fn(), ping: vi.fn() }, { timeoutMs: 0 }),
    ).rejects.toThrow('Redis health-check timeout must be a positive safe integer.');
  });

  it('disconnects a client that has not connected yet', async () => {
    const client = {
      status: 'wait',
      quit: vi.fn(),
      disconnect: vi.fn(),
    };

    await closeRedisClient(client);

    expect(client.disconnect).toHaveBeenCalledOnce();
    expect(client.quit).not.toHaveBeenCalled();
  });

  it('gracefully quits a connected client', async () => {
    const client = {
      status: 'ready',
      quit: vi.fn(async () => 'OK'),
      disconnect: vi.fn(),
    };

    await closeRedisClient(client);

    expect(client.quit).toHaveBeenCalledOnce();
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('disconnects when graceful Redis shutdown times out', async () => {
    const client = {
      status: 'ready',
      quit: vi.fn(() => new Promise(() => {})),
      disconnect: vi.fn(),
    };

    await closeRedisClient(client, { timeoutMs: 15 });

    expect(client.quit).toHaveBeenCalledOnce();
    expect(client.disconnect).toHaveBeenCalledOnce();
  });

  it('does nothing when the client is already closed', async () => {
    const client = {
      status: 'end',
      quit: vi.fn(),
      disconnect: vi.fn(),
    };

    await closeRedisClient(client);

    expect(client.quit).not.toHaveBeenCalled();
    expect(client.disconnect).not.toHaveBeenCalled();
  });
});
