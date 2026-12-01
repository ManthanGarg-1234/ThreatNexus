import { randomUUID } from 'node:crypto';

const DEFAULTS = Object.freeze({
  batchSize: 25,
  leaseMs: 30_000,
  maxPublishAttempts: 12,
  retryBaseMs: 1_000,
  retryMaxMs: 300_000,
});

/**
 * @typedef {object} OutboxDispatchEvent
 * @property {string} id
 * @property {string} eventType
 * @property {string} aggregateType
 * @property {string} aggregateId
 * @property {unknown} payload
 * @property {Date | string} occurredAt
 * @property {number} attempts
 */

/**
 * @typedef {object} DispatcherTransaction
 * @property {(strings: TemplateStringsArray, ...values: unknown[]) => Promise<number>} $executeRaw
 * @property {(strings: TemplateStringsArray, ...values: unknown[]) => Promise<OutboxDispatchEvent[]>} $queryRaw
 */

/**
 * @typedef {object} DispatcherDatabase
 * @property {<T>(callback: (tx: DispatcherTransaction) => Promise<T>) => Promise<T>} $transaction
 */

/**
 * @typedef {object} DispatcherQueue
 * @property {(name: string, data: Record<string, unknown>, options: Record<string, unknown>) => Promise<unknown>} add
 */

/**
 * @typedef {object} DispatcherOptions
 * @property {DispatcherDatabase} database
 * @property {DispatcherQueue} queue
 * @property {number} [batchSize]
 * @property {number} [leaseMs]
 * @property {number} [maxPublishAttempts]
 * @property {number} [retryBaseMs]
 * @property {number} [retryMaxMs]
 * @property {string} [workerId]
 */

/**
 * @typedef {object} ResolvedDispatcherOptions
 * @property {DispatcherDatabase} database
 * @property {DispatcherQueue} queue
 * @property {number} batchSize
 * @property {number} leaseMs
 * @property {number} maxPublishAttempts
 * @property {number} retryBaseMs
 * @property {number} retryMaxMs
 * @property {string} workerId
 */

/**
 * @typedef {object} DispatcherResult
 * @property {number} claimed
 * @property {number} published
 * @property {number} failed
 * @property {number} lostLease
 */

/**
 * @param {ResolvedDispatcherOptions} options
 */
function validateOptions(options) {
  const numericOptions = [
    options.batchSize,
    options.leaseMs,
    options.maxPublishAttempts,
    options.retryBaseMs,
    options.retryMaxMs,
  ];

  for (const value of numericOptions) {
    if (!Number.isSafeInteger(value) || value < 1) {
      throw new TypeError('Dispatcher numeric options must be positive safe integers.');
    }
  }

  if (options.retryMaxMs < options.retryBaseMs) {
    throw new TypeError('retryMaxMs must be greater than or equal to retryBaseMs.');
  }

  if (
    typeof options.workerId !== 'string' ||
    options.workerId.trim() === '' ||
    options.workerId.length > 100
  ) {
    throw new TypeError('workerId must be a non-empty string of at most 100 characters.');
  }
}

/**
 * @param {number} attempt
 * @param {number} baseMs
 * @param {number} maxMs
 * @returns {number}
 */
function retryDelay(attempt, baseMs, maxMs) {
  return Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt - 1));
}

/**
 * @param {unknown} error
 * @returns {string}
 */
function safeErrorMessage(error) {
  const message = error instanceof Error ? error.message : 'Unknown queue publication error.';

  return message
    .replace(/\b(rediss?|postgres(?:ql)?):\/\/[^\s@]+@/gi, '$1://[REDACTED]@')
    .replace(
      /\b(password|secret|token|authorization|api[_-]?key)\b\s*([=:])\s*[^\s,;]+/gi,
      '$1$2[REDACTED]',
    )
    .slice(0, 2000);
}

/**
 * Creates a single-batch outbox dispatcher. Scheduling/polling belongs to the
 * worker process introduced in Phase 7C.
 *
 * Each dispatcher instance receives a unique default worker ID, including
 * multiple instances created inside the same Node.js process.
 *
 * Delivery is at-least-once. Consumers must deduplicate by `eventId`.
 *
 * @param {DispatcherOptions} options
 * @returns {{ dispatchBatch: () => Promise<DispatcherResult> }}
 */
export function createOutboxDispatcher(options) {
  if (!options || typeof options !== 'object') {
    throw new TypeError('Dispatcher options are required.');
  }

  const settings = {
    ...DEFAULTS,
    ...options,
    workerId: options?.workerId ?? `outbox-${randomUUID()}`,
  };

  validateOptions(settings);

  if (!settings.database || typeof settings.database.$transaction !== 'function') {
    throw new TypeError('A Prisma-compatible database client is required.');
  }

  if (!settings.queue || typeof settings.queue.add !== 'function') {
    throw new TypeError('A BullMQ-compatible queue is required.');
  }

  /**
   * @param {string} leaseOwner
   * @returns {Promise<OutboxDispatchEvent[]>}
   */
  async function claimBatch(leaseOwner) {
    return settings.database.$transaction(async (tx) => {
      await tx.$executeRaw`
        UPDATE outbox_events
        SET status = 'DEAD',
            locked_at = NULL,
            locked_by = NULL,
            last_error = COALESCE(last_error, 'Publication lease expired after maximum attempts.'),
            updated_at = NOW()
        WHERE status = 'PROCESSING'
          AND locked_at <= NOW() - (${settings.leaseMs} * INTERVAL '1 millisecond')
          AND attempts >= ${settings.maxPublishAttempts}
      `;

      return tx.$queryRaw`
        WITH candidates AS (
          SELECT id
          FROM outbox_events
          WHERE attempts < ${settings.maxPublishAttempts}
            AND (
              (status = 'PENDING' AND available_at <= NOW())
              OR
              (status = 'PROCESSING'
                AND locked_at <= NOW() - (${settings.leaseMs} * INTERVAL '1 millisecond'))
            )
          ORDER BY created_at ASC, id ASC
          FOR UPDATE SKIP LOCKED
          LIMIT ${settings.batchSize}
        )
        UPDATE outbox_events AS event
        SET status = 'PROCESSING',
            attempts = event.attempts + 1,
            locked_at = NOW(),
            locked_by = ${leaseOwner},
            updated_at = NOW()
        FROM candidates
        WHERE event.id = candidates.id
        RETURNING
          event.id,
          event.event_type AS "eventType",
          event.aggregate_type AS "aggregateType",
          event.aggregate_id AS "aggregateId",
          event.payload,
          event.occurred_at AS "occurredAt",
          event.attempts
      `;
    });
  }

  /**
   * @param {string} eventId
   * @param {string} leaseOwner
   * @returns {Promise<number>}
   */
  async function markPublished(eventId, leaseOwner) {
    return settings.database.$transaction(
      async (tx) =>
        tx.$executeRaw`
        UPDATE outbox_events
        SET status = 'PUBLISHED',
            published_at = NOW(),
            locked_at = NULL,
            locked_by = NULL,
            last_error = NULL,
            updated_at = NOW()
        WHERE id = ${eventId}::uuid
          AND status = 'PROCESSING'
          AND locked_by = ${leaseOwner}
      `,
    );
  }

  /**
   * @param {OutboxDispatchEvent} event
   * @param {unknown} error
   * @param {string} leaseOwner
   * @returns {Promise<number>}
   */
  async function markFailed(event, error, leaseOwner) {
    const terminal = event.attempts >= settings.maxPublishAttempts;
    const delay = retryDelay(event.attempts, settings.retryBaseMs, settings.retryMaxMs);
    const message = safeErrorMessage(error);

    return settings.database.$transaction(
      async (tx) =>
        tx.$executeRaw`
        UPDATE outbox_events
        SET status = ${terminal ? 'DEAD' : 'PENDING'}::outbox_event_status,
            available_at = NOW() + (${delay} * INTERVAL '1 millisecond'),
            locked_at = NULL,
            locked_by = NULL,
            last_error = ${message},
            updated_at = NOW()
        WHERE id = ${event.id}::uuid
          AND status = 'PROCESSING'
          AND locked_by = ${leaseOwner}
      `,
    );
  }

  /**
   * Renews every still-active event claimed by this batch.
   *
   * @param {string} leaseOwner
   * @returns {Promise<number>}
   */
  async function renewBatchLease(leaseOwner) {
    return settings.database.$transaction(
      async (tx) =>
        tx.$executeRaw`
        UPDATE outbox_events
        SET locked_at = NOW(),
            updated_at = NOW()
        WHERE status = 'PROCESSING'
          AND locked_by = ${leaseOwner}
      `,
    );
  }

  /**
   * @returns {Promise<DispatcherResult>}
   */
  async function dispatchBatch() {
    const leaseOwner = `${settings.workerId.slice(0, 63)}-${randomUUID()}`;
    const events = await claimBatch(leaseOwner);
    const result = { claimed: events.length, published: 0, failed: 0, lostLease: 0 };

    if (events.length === 0) {
      return result;
    }

    /** @type {unknown} */
    let heartbeatError;
    /** @type {Promise<number | void> | undefined} */
    let heartbeatInFlight;
    /** @type {unknown} */
    let dispatchError;

    const heartbeatIntervalMs = Math.min(
      2_147_483_647,
      Math.max(1, Math.floor(settings.leaseMs / 3)),
    );

    const heartbeat = setInterval(() => {
      if (heartbeatInFlight || heartbeatError) {
        return;
      }

      heartbeatInFlight = renewBatchLease(leaseOwner)
        .catch((error) => {
          heartbeatError = error;
        })
        .finally(() => {
          heartbeatInFlight = undefined;
        });
    }, heartbeatIntervalMs);

    try {
      for (const event of events) {
        if (heartbeatError) {
          break;
        }

        try {
          await settings.queue.add(
            event.eventType,
            {
              eventId: event.id,
              eventType: event.eventType,
              aggregateType: event.aggregateType,
              aggregateId: event.aggregateId,
              payload: event.payload,
              occurredAt:
                event.occurredAt instanceof Date
                  ? event.occurredAt.toISOString()
                  : new Date(event.occurredAt).toISOString(),
            },
            {
              jobId: event.id,
              removeOnComplete: { age: 7 * 24 * 60 * 60, count: 10000 },
              removeOnFail: { age: 30 * 24 * 60 * 60, count: 10000 },
            },
          );
        } catch (publicationError) {
          let updated;

          try {
            updated = await markFailed(event, publicationError, leaseOwner);
          } catch (persistenceError) {
            throw new AggregateError(
              [publicationError, persistenceError],
              'Queue publication failed and the outbox failure state could not be persisted.',
              { cause: persistenceError },
            );
          }

          if (updated === 0) {
            result.lostLease += 1;
          } else {
            result.failed += 1;
          }

          continue;
        }

        if (heartbeatError) {
          break;
        }

        const updated = await markPublished(event.id, leaseOwner);

        if (updated === 0) {
          result.lostLease += 1;
        } else {
          result.published += 1;
        }
      }
    } catch (error) {
      dispatchError = error;
    } finally {
      clearInterval(heartbeat);

      if (heartbeatInFlight) {
        await heartbeatInFlight;
      }
    }

    if (dispatchError && heartbeatError) {
      throw new AggregateError(
        [dispatchError, heartbeatError],
        'Outbox batch dispatch and lease renewal both failed.',
      );
    }

    if (dispatchError) {
      throw dispatchError;
    }

    if (heartbeatError) {
      throw heartbeatError;
    }

    return result;
  }

  return Object.freeze({ dispatchBatch });
}
