const EVENT_TYPE_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*\.v[1-9]\d*$/i;
const AGGREGATE_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/i;

/**
 * @typedef {import('@threatnexus/database').PrismaTransactionClient} PrismaTransactionClient
 * @typedef {import('@threatnexus/database').PrismaJsonObject} PrismaJsonObject
 * @typedef {PrismaTransactionClient} OutboxTransactionClient
 */

/**
 * @typedef {object} OutboxEventInput
 * @property {unknown} eventType
 * @property {unknown} aggregateType
 * @property {unknown} aggregateId
 * @property {unknown} payload
 * @property {unknown} [occurredAt]
 */

/**
 * @typedef {object} OutboxDatabase
 * @property {<T>(callback: (tx: PrismaTransactionClient) => Promise<T>) => Promise<T>} $transaction
 */

/**
 * @param {unknown} value
 * @param {string} field
 * @param {number} maxLength
 * @returns {asserts value is string}
 */
function assertNonEmptyString(value, field, maxLength) {
  if (typeof value !== 'string' || value.trim() === '' || value.length > maxLength) {
    throw new TypeError(`${field} must be a non-empty string of at most ${maxLength} characters.`);
  }
}

/**
 * Validates a value without invoking getters or silently transforming data.
 *
 * @param {unknown} value
 * @param {WeakSet<object>} ancestors
 * @returns {void}
 */
function assertJsonValue(value, ancestors) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new TypeError('JSON numbers must be finite.');
    }
    return;
  }

  if (typeof value !== 'object') {
    throw new TypeError('Value is not a JSON-compatible primitive.');
  }

  if (ancestors.has(value)) {
    throw new TypeError('Circular references are not valid JSON.');
  }

  ancestors.add(value);

  try {
    if (Array.isArray(value)) {
      if (Object.getPrototypeOf(value) !== Array.prototype) {
        throw new TypeError('Arrays must use the standard Array prototype.');
      }

      for (const key of Reflect.ownKeys(value)) {
        if (key === 'length') {
          continue;
        }

        if (typeof key !== 'string' || !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length) {
          throw new TypeError('Arrays must not contain custom properties.');
        }
      }

      for (let index = 0; index < value.length; index += 1) {
        if (!Object.prototype.hasOwnProperty.call(value, index)) {
          throw new TypeError('Sparse arrays are not valid JSON arrays.');
        }

        const descriptor = Object.getOwnPropertyDescriptor(value, String(index));

        if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) {
          throw new TypeError('Array entries must be enumerable data properties.');
        }

        assertJsonValue(descriptor.value, ancestors);
      }

      return;
    }

    const prototype = Object.getPrototypeOf(value);

    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError('Only plain objects are valid JSON objects.');
    }

    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== 'string') {
        throw new TypeError('Symbol keys are not valid JSON object keys.');
      }

      const descriptor = Object.getOwnPropertyDescriptor(value, key);

      if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) {
        throw new TypeError('Object properties must be enumerable data properties.');
      }

      assertJsonValue(descriptor.value, ancestors);
    }
  } finally {
    ancestors.delete(value);
  }
}

/**
 * @param {unknown} value
 * @returns {asserts value is PrismaJsonObject}
 */
function assertJsonObject(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)
  ) {
    throw new TypeError('Outbox payload must be a JSON object.');
  }

  try {
    assertJsonValue(value, new WeakSet());
  } catch {
    throw new TypeError('Outbox payload must be JSON-serializable.');
  }
}

/**
 * Executes application writes and outbox inserts in one Prisma transaction.
 *
 * The caller must perform all related business writes through `tx`, and use
 * `enqueue` for every event that must become visible after that commit.
 *
 * @template T
 * @param {OutboxDatabase} database
 * @param {(context: {
 *   tx: PrismaTransactionClient,
 *   enqueue: (event: OutboxEventInput) => Promise<Awaited<ReturnType<PrismaTransactionClient['outboxEvent']['create']>>>
 * }) => Promise<T>} operation
 * @returns {Promise<T>}
 */
export async function withOutboxTransaction(database, operation) {
  if (!database || typeof database.$transaction !== 'function') {
    throw new TypeError('A Prisma-compatible database client is required.');
  }

  if (typeof operation !== 'function') {
    throw new TypeError('A transaction operation callback is required.');
  }

  return database.$transaction(async (tx) => {
    if (!tx?.outboxEvent || typeof tx.outboxEvent.create !== 'function') {
      throw new TypeError('The Prisma transaction client does not expose the OutboxEvent model.');
    }

    /**
     * @param {OutboxEventInput} event
     * @returns {Promise<Awaited<ReturnType<PrismaTransactionClient['outboxEvent']['create']>>>}
     */
    const enqueue = async (event) => {
      if (!event || typeof event !== 'object') {
        throw new TypeError('An outbox event object is required.');
      }

      assertNonEmptyString(event.eventType, 'eventType', 160);
      assertNonEmptyString(event.aggregateType, 'aggregateType', 100);
      assertNonEmptyString(event.aggregateId, 'aggregateId', 200);

      if (
        !EVENT_TYPE_PATTERN.test(event.eventType) ||
        !AGGREGATE_PATTERN.test(event.aggregateType)
      ) {
        throw new TypeError(
          'eventType must be versioned and eventType/aggregateType must use supported identifiers.',
        );
      }

      assertJsonObject(event.payload);

      const occurredAt = Object.hasOwn(event, 'occurredAt') ? event.occurredAt : new Date();

      if (!(occurredAt instanceof Date) || Number.isNaN(occurredAt.getTime())) {
        throw new TypeError('occurredAt must be a valid Date.');
      }

      return tx.outboxEvent.create({
        data: {
          eventType: event.eventType,
          aggregateType: event.aggregateType,
          aggregateId: event.aggregateId,
          payload: event.payload,
          occurredAt,
        },
      });
    };

    return operation({ tx, enqueue });
  });
}
