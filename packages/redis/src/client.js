import { Redis } from 'ioredis';

/**
 * Creates an independently managed Redis client.
 *
 * Connections are lazy: creating the client does not initiate network I/O.
 * The caller owns the lifecycle and must close the client during shutdown.
 *
 * @param {{
 *   url: string,
 *   options?: import('ioredis').RedisOptions,
 *   RedisClass?: typeof Redis
 * }} options
 */
export function createRedisClient({ url, options = {}, RedisClass = Redis }) {
  if (typeof url !== 'string' || url.trim() === '') {
    throw new TypeError('A Redis connection URL is required.');
  }

  let parsedUrl;

  try {
    parsedUrl = new URL(url);
  } catch {
    throw new TypeError('A valid Redis connection URL is required.');
  }

  if (!['redis:', 'rediss:'].includes(parsedUrl.protocol)) {
    throw new TypeError('Redis URL must use redis:// or rediss://.');
  }

  return new RedisClass(url, {
    lazyConnect: true,
    enableReadyCheck: true,
    connectTimeout: 5000,
    commandTimeout: 3000,
    maxRetriesPerRequest: 1,
    ...options,
  });
}

/**
 * Checks Redis connectivity within a bounded time.
 *
 * @param {{
 *   status: string,
 *   connect: () => Promise<unknown>,
 *   ping: () => Promise<string>
 * }} client
 * @param {{ timeoutMs?: number }} [options]
 * @returns {Promise<boolean>}
 */
export async function checkRedisConnection(client, { timeoutMs = 2000 } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) {
    throw new TypeError('Redis health-check timeout must be a positive safe integer.');
  }

  if (client.status === 'end') {
    return false;
  }

  let timeout;

  try {
    const result = await Promise.race([
      (async () => {
        if (client.status === 'wait') {
          await client.connect();
        }

        return (await client.ping()) === 'PONG';
      })(),
      new Promise((resolve) => {
        timeout = setTimeout(() => resolve(false), timeoutMs);
      }),
    ]);

    return result === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Gracefully closes a Redis client, falling back to disconnect on timeout.
 *
 * @param {{
 *   status: string,
 *   quit: () => Promise<unknown>,
 *   disconnect: () => unknown
 * }} client
 * @param {{ timeoutMs?: number }} [options]
 * @returns {Promise<void>}
 */
export async function closeRedisClient(client, { timeoutMs = 3000 } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) {
    throw new TypeError('Redis shutdown timeout must be a positive safe integer.');
  }

  if (client.status === 'end') {
    return;
  }

  if (client.status === 'wait') {
    client.disconnect();
    return;
  }

  let timeout;

  try {
    await Promise.race([
      client.quit(),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Redis shutdown timed out.')), timeoutMs);
      }),
    ]);
  } catch {
    client.disconnect();
  } finally {
    clearTimeout(timeout);
  }
}
