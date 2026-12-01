import { Queue } from 'bullmq';
import { parseRedisUrl } from '@threatnexus/redis';

/**
 * @typedef {import('bullmq').ConnectionOptions} BullConnectionOptions
 * @typedef {import('bullmq').QueueOptions<BullConnectionOptions>} OutboxQueueOptions
 * @typedef {new (name: string, options: OutboxQueueOptions) => Queue} QueueConstructor
 */

/**
 * Converts a Redis URL into BullMQ/ioredis connection options.
 *
 * @param {string} redisUrl
 * @returns {import('bullmq').RedisOptions}
 */
export function redisUrlToBullConnection(redisUrl) {
  /** @type {import('bullmq').RedisOptions} */
  const connection = {
    ...parseRedisUrl(redisUrl),
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  };

  return connection;
}

/**
 * Creates the shared outbox BullMQ queue.
 *
 * @param {{
 *   name: string,
 *   redisUrl: string,
 *   QueueClass?: QueueConstructor
 * }} options
 * @returns {Queue}
 */
export function createOutboxQueue({ name, redisUrl, QueueClass = Queue }) {
  if (typeof name !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(name)) {
    throw new TypeError('Queue name must contain 1-100 letters, digits, underscores, or hyphens.');
  }

  const connection = redisUrlToBullConnection(redisUrl);

  return new QueueClass(name, {
    connection,
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: { age: 7 * 24 * 60 * 60, count: 10000 },
      removeOnFail: { age: 30 * 24 * 60 * 60, count: 10000 },
    },
  });
}
