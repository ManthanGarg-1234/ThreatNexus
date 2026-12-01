const CONSUMER_NAME_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/i;
const UUID_V7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * @typedef {import('@threatnexus/database').PrismaTransactionClient} InboxTransactionClient
 */

/**
 * @typedef {object} InboxDatabase
 * @property {<T>(
 *   callback: (tx: InboxTransactionClient) => Promise<T>,
 *   options?: { timeout?: number, maxWait?: number }
 * ) => Promise<T>} $transaction
 */

/**
 * Executes a consumer's database effects once per event and consumer.
 *
 * The statement timeout, inbox insert, and handler effects share a PostgreSQL
 * transaction. If processing fails, both the inbox marker and business writes
 * roll back.
 *
 * @template T
 * @param {InboxDatabase} database
 * @param {string} consumerName
 * @param {string} eventId
 * @param {(tx: InboxTransactionClient) => Promise<T>} operation
 * @param {{ timeoutMs?: number }} [options]
 * @returns {Promise<{ processed: boolean, result?: T }>}
 */
export async function withInboxTransaction(
  database,
  consumerName,
  eventId,
  operation,
  { timeoutMs } = {},
) {
  if (!database || typeof database.$transaction !== 'function') {
    throw new TypeError('A Prisma-compatible database client is required.');
  }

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

  if (typeof operation !== 'function') {
    throw new TypeError('An inbox operation callback is required.');
  }

  if (
    timeoutMs !== undefined &&
    (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_478_647)
  ) {
    throw new TypeError('timeoutMs must be a positive safe integer supported by Node.js timers.');
  }

  return database.$transaction(
    async (tx) => {
      if (timeoutMs !== undefined) {
        await tx.$queryRaw`
          SELECT set_config('statement_timeout', ${`${timeoutMs}ms`}, true)
        `;
      }

      const inserted = await tx.$queryRaw`
        INSERT INTO inbox_events (consumer_name, event_id)
        VALUES (${consumerName}, ${eventId}::uuid)
        ON CONFLICT (consumer_name, event_id) DO NOTHING
        RETURNING event_id
      `;

      if (!Array.isArray(inserted)) {
        throw new Error('Inbox insert did not return a database row set.');
      }

      if (inserted.length === 0) {
        return { processed: false };
      }

      return { processed: true, result: await operation(tx) };
    },
    timeoutMs === undefined ? undefined : { timeout: timeoutMs + 5000 },
  );
}
