const UUID_V7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONSUMER_NAME_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/i;
const ACTIVE_QUEUE_STATES = ['waiting', 'delayed', 'active', 'waiting-children', 'prioritized'];

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isJsonObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  );
}

/**
 * Replays or resolves an open dead-letter event after an explicit authorization check.
 *
 * A PostgreSQL row lock serializes replay attempts for the same consumer/event pair.
 * The lock is held until the corresponding BullMQ operation and database update finish.
 *
 * @param {{
 *   database: import('@threatnexus/database').PrismaClientInstance,
 *   queue: {
 *     getJob: (id: string) => Promise<{
 *       getState: () => Promise<string>,
 *       retry: (state: 'failed') => Promise<unknown>
 *     } | undefined>,
 *     add: (name: string, data: Record<string, unknown>, options: Record<string, unknown>) => Promise<unknown>
 *   },
 *   consumerName: string,
 *   eventId: string,
 *   actorId: string,
 *   authorize: (context: { actorId: string, deadLetter: Record<string, unknown> }) => Promise<boolean> | boolean
 * }} options
 * @returns {Promise<'REPLAYED' | 'RESOLVED'>}
 */
export async function replayWorkerDeadLetter({
  database,
  queue,
  consumerName,
  eventId,
  actorId,
  authorize,
}) {
  if (
    typeof consumerName !== 'string' ||
    consumerName.length > 160 ||
    !CONSUMER_NAME_PATTERN.test(consumerName)
  ) {
    throw new TypeError('consumerName must be a valid event-style identifier.');
  }

  if (typeof eventId !== 'string' || !UUID_V7_PATTERN.test(eventId)) {
    throw new TypeError('eventId must be a UUIDv7 identifier.');
  }

  if (typeof actorId !== 'string' || actorId.trim() === '' || actorId.length > 200) {
    throw new TypeError('actorId must be a non-empty identifier of at most 200 characters.');
  }

  if (
    !database ||
    typeof database.$transaction !== 'function' ||
    typeof database.workerDeadLetter.findUnique !== 'function' ||
    typeof database.workerDeadLetter.update !== 'function' ||
    typeof database.outboxEvent.findUnique !== 'function' ||
    typeof database.inboxEvent.findUnique !== 'function'
  ) {
    throw new TypeError('A worker dead-letter database client is required.');
  }

  if (!queue || typeof queue.getJob !== 'function' || typeof queue.add !== 'function') {
    throw new TypeError('A BullMQ-compatible queue is required.');
  }

  if (typeof authorize !== 'function') {
    throw new TypeError('A dead-letter replay authorization callback is required.');
  }

  const identity = { consumerName_eventId: { consumerName, eventId } };

  return database.$transaction(async (transaction) => {
    await transaction.$queryRaw`
      SELECT "id"
      FROM "worker_dead_letters"
      WHERE "consumer_name" = ${consumerName}
        AND "event_id" = ${eventId}::uuid
      FOR UPDATE
    `;

    const deadLetter = await transaction.workerDeadLetter.findUnique({
      where: identity,
    });

    if (!deadLetter || deadLetter.status !== 'OPEN') {
      throw new Error('Only an open worker dead letter can be replayed.');
    }

    if (!(await authorize({ actorId, deadLetter }))) {
      throw new Error('The actor is not authorized to replay this worker dead letter.');
    }

    const event = await transaction.outboxEvent.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new Error('The source outbox event is unavailable for replay.');
    }

    if (
      typeof event.eventType !== 'string' ||
      typeof event.aggregateType !== 'string' ||
      typeof event.aggregateId !== 'string' ||
      !isJsonObject(event.payload) ||
      !(event.occurredAt instanceof Date) ||
      Number.isNaN(event.occurredAt.getTime())
    ) {
      throw new Error('The source outbox event has invalid replay metadata.');
    }

    const processedEvent = await transaction.inboxEvent.findUnique({
      where: { consumerName_eventId: { consumerName, eventId } },
    });

    if (processedEvent) {
      await transaction.workerDeadLetter.update({
        where: identity,
        data: {
          status: 'RESOLVED',
          resolvedAt: new Date(),
          lastReplayedBy: actorId,
        },
      });

      return 'RESOLVED';
    }

    const job = await queue.getJob(eventId);

    if (job) {
      const state = await job.getState();

      if (state === 'failed') {
        await job.retry('failed');
      } else if (!ACTIVE_QUEUE_STATES.includes(state)) {
        throw new Error(`Worker dead-letter job cannot be replayed from the "${state}" state.`);
      }
    } else {
      await queue.add(
        event.eventType,
        {
          eventId: event.id,
          eventType: event.eventType,
          aggregateType: event.aggregateType,
          aggregateId: event.aggregateId,
          payload: event.payload,
          occurredAt: event.occurredAt.toISOString(),
        },
        { jobId: event.id },
      );
    }

    await transaction.workerDeadLetter.update({
      where: identity,
      data: {
        status: 'REPLAYED',
        replayCount: { increment: 1 },
        replayedAt: new Date(),
        resolvedAt: null,
        lastReplayedBy: actorId,
      },
    });

    return 'REPLAYED';
  });
}
