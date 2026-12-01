import { Queue, UnrecoverableError, Worker } from 'bullmq';

import {
  createOutboxDispatcher,
  createOutboxQueue,
  redisUrlToBullConnection,
  withInboxTransaction,
} from '@threatnexus/outbox';

import { validateWorkerJob } from './job-contract.js';

const DEFAULTS = Object.freeze({
  batchSize: 25,
  concurrency: 5,
  jobTimeoutMs: 120_000,
  leaseMs: 30_000,
  pollIntervalMs: 1000,
});
const MAX_TIMER_DELAY_MS = 2_147_483_647;

const EVENT_TYPE_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*\.v[1-9]\d*$/i;
const CONSUMER_NAME_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/i;
const UUID_V7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * @typedef {import('bullmq').WorkerOptions} WorkerOptions
 * @typedef {new (
 *   name: string,
 *   processor: (job: import('bullmq').Job) => Promise<unknown>,
 *   options: WorkerOptions
 * ) => import('bullmq').Worker} WorkerConstructor
 */

/**
 * @typedef {object} WorkerJobHandler
 * @property {string} eventType
 * @property {string} [consumerName]
 * @property {number} [timeoutMs]
 * @property {(context: {
 *   tx: import('@threatnexus/database').PrismaTransactionClient,
 *   event: import('./job-contract.js').WorkerEvent,
 *   signal: AbortSignal
 * }) => Promise<unknown>} handle
 */

/**
 * @param {unknown} value
 * @param {string} field
 */
function assertPositiveSafeInteger(value, field) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new TypeError(`${field} must be a positive safe integer.`);
  }
}

/**
 * @param {unknown} error
 * @returns {string}
 */
function safeErrorMessage(error) {
  const message = error instanceof Error ? error.message : 'Unknown worker failure.';

  return message
    .replace(/\b(rediss?|postgres(?:ql)?):\/\/[^\s@]+@/gi, '$1://[REDACTED]@')
    .replace(
      /\b(password|secret|token|authorization|api[_-]?key)\b\s*([=:])\s*[^\s,;]+/gi,
      '$1$2[REDACTED]',
    )
    .slice(0, 2000);
}

/**
 * @param {{
 *   database: import('@threatnexus/database').PrismaClientInstance,
 *   redisUrl: string,
 *   queueName: string,
 *   handlers: WorkerJobHandler[],
 *   batchSize?: number,
 *   concurrency?: number,
 *   leaseMs?: number,
 *   pollIntervalMs?: number,
 *   WorkerClass?: WorkerConstructor,
 *   QueueClass?: typeof Queue,
 *   logger?: Pick<Console, 'info' | 'warn' | 'error'>
 * }} options
 */
export function createWorkerRuntime({
  database,
  redisUrl,
  queueName,
  handlers,
  batchSize = DEFAULTS.batchSize,
  concurrency = DEFAULTS.concurrency,
  leaseMs = DEFAULTS.leaseMs,
  pollIntervalMs = DEFAULTS.pollIntervalMs,
  WorkerClass = Worker,
  QueueClass = Queue,
  logger = console,
}) {
  assertPositiveSafeInteger(batchSize, 'batchSize');
  assertPositiveSafeInteger(concurrency, 'concurrency');
  assertPositiveSafeInteger(leaseMs, 'leaseMs');
  assertPositiveSafeInteger(pollIntervalMs, 'pollIntervalMs');

  if (pollIntervalMs > MAX_TIMER_DELAY_MS) {
    throw new TypeError(`pollIntervalMs must not exceed ${MAX_TIMER_DELAY_MS}.`);
  }

  if (!database || typeof database.$transaction !== 'function') {
    throw new TypeError('A Prisma-compatible database client is required.');
  }

  if (!Array.isArray(handlers) || handlers.length === 0) {
    throw new TypeError('At least one versioned job handler must be registered.');
  }

  const handlerMap = new Map();

  for (const handler of handlers) {
    if (
      !handler ||
      typeof handler.eventType !== 'string' ||
      !EVENT_TYPE_PATTERN.test(handler.eventType) ||
      typeof handler.handle !== 'function' ||
      handlerMap.has(handler.eventType)
    ) {
      throw new TypeError(
        'Job handlers must have unique, versioned event types and handler functions.',
      );
    }

    const consumerName = handler.consumerName ?? handler.eventType;
    const timeoutMs = handler.timeoutMs ?? DEFAULTS.jobTimeoutMs;

    if (
      typeof consumerName !== 'string' ||
      consumerName.length > 160 ||
      !CONSUMER_NAME_PATTERN.test(consumerName)
    ) {
      throw new TypeError('Job handler consumerName must be a valid event-style identifier.');
    }

    if (
      !Number.isSafeInteger(timeoutMs) ||
      timeoutMs < 1 ||
      timeoutMs > MAX_TIMER_DELAY_MS - 5000
    ) {
      throw new TypeError(
        `Job handler timeoutMs must be a positive safe integer below ${MAX_TIMER_DELAY_MS - 5000}.`,
      );
    }

    handlerMap.set(handler.eventType, { ...handler, consumerName, timeoutMs });
  }

  const connection = redisUrlToBullConnection(redisUrl);
  const queue = createOutboxQueue({ name: queueName, redisUrl, QueueClass });
  const dispatcher = createOutboxDispatcher({
    database,
    queue,
    batchSize,
    leaseMs,
  });

  /**
   * @param {import('bullmq').Job} job
   */
  async function processJob(job) {
    const event = validateWorkerJob(job);
    const handler = handlerMap.get(event.eventType);

    if (!handler) {
      throw new UnrecoverableError(`No consumer is registered for ${event.eventType}.`);
    }

    try {
      return await withInboxTransaction(
        database,
        handler.consumerName,
        event.eventId,
        async (tx) => {
          const controller = new AbortController();
          /** @type {ReturnType<typeof setTimeout> | undefined} */
          let timeout;
          const timedOut = new Promise((_, reject) => {
            timeout = setTimeout(() => {
              const error = new Error(
                `Worker job exceeded its configured ${handler.timeoutMs}ms timeout.`,
              );
              controller.abort(error);
              reject(error);
            }, handler.timeoutMs);
          });

          try {
            return await Promise.race([
              handler.handle({ tx, event, signal: controller.signal }),
              timedOut,
            ]);
          } finally {
            clearTimeout(timeout);
          }
        },
        { timeoutMs: handler.timeoutMs },
      );
    } catch (error) {
      if (
        event.eventType === 'scan.requested.v1' &&
        event.payload &&
        typeof event.payload.scanId === 'string'
      ) {
        try {
          await database.scan.updateMany({
            where: {
              id: event.payload.scanId,
              status: 'PROCESSING',
            },
            data: {
              status: 'QUEUED',
              processingAt: null,
              failureMessage: 'Secure analysis could not be completed safely.',
            },
          });
        } catch (persistenceError) {
          logger.error(
            'Unable to persist sanitized scan processing failure:',
            safeErrorMessage(persistenceError),
          );
        }
      }
      throw error;
    }
  }

  const worker = new WorkerClass(queueName, processJob, {
    connection,
    concurrency,
    autorun: false,
  });
  /** @type {Set<Promise<void>>} */
  const deadLetterWrites = new Set();
  /** @type {Error[]} */
  const deadLetterFailures = [];

  worker.on('error', (error) => {
    logger.error('BullMQ worker error:', safeErrorMessage(error));
  });

  worker.on('failed', (job, error) => {
    if (!job) {
      logger.error('A worker job failed without a job record:', safeErrorMessage(error));
      return;
    }

    const eventId = job.data?.eventId;
    const eventType = job.data?.eventType;
    const handler = typeof eventType === 'string' ? handlerMap.get(eventType) : undefined;
    const terminal =
      error instanceof UnrecoverableError ||
      (typeof job.opts.attempts === 'number' &&
        Number.isSafeInteger(job.opts.attempts) &&
        job.attemptsMade >= job.opts.attempts);

    if (!terminal) {
      return;
    }

    if (
      typeof eventId !== 'string' ||
      !UUID_V7_PATTERN.test(eventId) ||
      typeof eventType !== 'string' ||
      eventType.length > 160
    ) {
      logger.error(
        'Unable to persist terminal worker failure because its event metadata is invalid.',
      );
      return;
    }

    const consumerName = handler?.consumerName ?? eventType;
    const attempts = Math.max(1, job.attemptsMade);
    const scanId = job.data?.payload?.scanId;

    /** @type {Promise<void>} */
    let write;
    write = Promise.resolve()
      .then(() => {
        /** @type {Promise<unknown>[]} */
        const writes = [
          database.workerDeadLetter.upsert({
            where: {
              consumerName_eventId: { consumerName, eventId },
            },
            create: {
              consumerName,
              eventId,
              eventType,
              attempts,
              lastError: safeErrorMessage(error),
            },
            update: {
              attempts,
              lastError: safeErrorMessage(error),
              status: 'OPEN',
              replayedAt: null,
              resolvedAt: null,
            },
          }),
        ];

        if (
          eventType === 'scan.requested.v1' &&
          typeof scanId === 'string' &&
          UUID_V7_PATTERN.test(scanId)
        ) {
          writes.push(
            database.scan.updateMany({
              where: {
                id: scanId,
                status: { in: ['PENDING', 'QUEUED', 'PROCESSING'] },
              },
              data: {
                status: 'FAILED',
                completedAt: new Date(),
                processingAt: null,
                failureMessage: 'Secure analysis could not be completed safely.',
              },
            }),
          );
        }

        return Promise.all(writes);
      })
      .then(() => undefined)
      .catch((storeError) => {
        const message = safeErrorMessage(storeError);
        logger.error('Unable to persist terminal worker failure:', message);
        deadLetterFailures.push(
          new Error(`Dead-letter persistence failed for ${consumerName}/${eventId}: ${message}`),
        );
      })
      .finally(() => {
        deadLetterWrites.delete(write);
      });
    deadLetterWrites.add(write);
  });

  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let dispatchTimer;
  /** @type {Promise<unknown> | undefined} */
  let dispatchPromise;
  /** @type {Promise<void> | undefined} */
  let stopPromise;
  let started = false;
  let stopping = false;

  /** @param {number} delay */
  function scheduleDispatch(delay) {
    if (stopping) {
      return;
    }

    dispatchTimer = setTimeout(() => {
      dispatchTimer = undefined;
      dispatchPromise = dispatcher
        .dispatchBatch()
        .catch((error) => {
          logger.error('Outbox dispatch batch failed:', safeErrorMessage(error));
        })
        .finally(() => {
          dispatchPromise = undefined;
          scheduleDispatch(pollIntervalMs);
        });
    }, delay);

    dispatchTimer.unref?.();
  }

  return Object.freeze({
    async start() {
      if (stopping) {
        throw new Error('Worker runtime has already begun shutting down.');
      }

      if (started) {
        return;
      }

      await Promise.all([queue.waitUntilReady(), worker.waitUntilReady()]);
      void worker.run().catch((error) => {
        logger.error('BullMQ worker processor stopped unexpectedly:', safeErrorMessage(error));
      });
      started = true;
      logger.info(`Worker ready on queue "${queueName}".`);
      scheduleDispatch(0);
    },

    async stop() {
      if (stopPromise) {
        return stopPromise;
      }

      stopping = true;
      started = false;
      clearTimeout(dispatchTimer);

      stopPromise = (async () => {
        await dispatchPromise;
        const results = await Promise.allSettled([worker.close(), queue.close()]);
        await Promise.all([...deadLetterWrites]);
        const failures = results
          .filter((result) => result.status === 'rejected')
          .map((result) => result.reason);
        failures.push(...deadLetterFailures);

        if (failures.length > 0) {
          throw new AggregateError(failures, 'Worker shutdown encountered failures.');
        }
      })();

      return stopPromise;
    },

    async forceClose() {
      stopping = true;
      started = false;
      clearTimeout(dispatchTimer);

      const results = await Promise.allSettled([worker.close(true), queue.close()]);
      await Promise.all([...deadLetterWrites]);
      const failures = results
        .filter((result) => result.status === 'rejected')
        .map((result) => result.reason);
      failures.push(...deadLetterFailures);

      if (failures.length > 0) {
        throw new AggregateError(failures, 'Worker shutdown encountered failures.');
      }
    },

    isReady() {
      return started && !stopping;
    },
  });
}
