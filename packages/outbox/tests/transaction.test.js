import { describe, expect, it, vi } from 'vitest';

import { withOutboxTransaction } from '../src/transaction.js';

/**
 * @typedef {Record<string, unknown> & { id: string }} CreatedRecord
 */

function createDatabase() {
  /** @type {CreatedRecord[]} */
  const createdEvents = [];

  /** @type {CreatedRecord[]} */
  const createdScans = [];

  const tx = {
    scan: {
      create: vi.fn(async ({ data }) => {
        const scan = { id: `scan-${createdScans.length + 1}`, ...data };
        createdScans.push(scan);
        return scan;
      }),
    },
    outboxEvent: {
      create: vi.fn(async ({ data }) => {
        const event = { id: `event-${createdEvents.length + 1}`, ...data };
        createdEvents.push(event);
        return event;
      }),
    },
  };

  return {
    createdEvents,
    createdScans,
    tx,
    database: {
      $transaction: vi.fn(async (callback) => callback(tx)),
    },
  };
}

describe('withOutboxTransaction', () => {
  it('writes the business record and outbox event through the same transaction client', async () => {
    const { database, tx, createdEvents, createdScans } = createDatabase();

    const result = await withOutboxTransaction(
      /** @type {import('../src/transaction.js').OutboxDatabase} */ (
        /** @type {unknown} */ (database)
      ),
      async ({ tx: transaction, enqueue }) => {
        expect(transaction).toBe(tx);

        const scanTransaction =
          /** @type {import('../src/transaction.js').OutboxTransactionClient & {
           *   scan: { create: (args: { data: Record<string, unknown> }) => Promise<{ id: string }> }
           * }} */ (transaction);

        const scan = await scanTransaction.scan.create({
          data: { source: 'api' },
        });

        await enqueue({
          eventType: 'scan.submitted.v1',
          aggregateType: 'scan',
          aggregateId: scan.id,
          payload: { scanId: scan.id, source: 'api' },
        });

        return scan;
      },
    );

    expect(result).toEqual({ id: 'scan-1', source: 'api' });
    expect(database.$transaction).toHaveBeenCalledOnce();
    expect(tx.scan.create).toHaveBeenCalledOnce();
    expect(tx.outboxEvent.create).toHaveBeenCalledOnce();
    expect(createdScans).toHaveLength(1);
    expect(createdEvents).toHaveLength(1);
    expect(createdEvents[0].aggregateId).toBe(createdScans[0].id);
  });

  it('supports multiple events in one transaction', async () => {
    const { database, createdEvents } = createDatabase();

    await withOutboxTransaction(
      /** @type {import('../src/transaction.js').OutboxDatabase} */ (
        /** @type {unknown} */ (database)
      ),
      async ({ enqueue }) => {
        await enqueue({
          eventType: 'case.created.v1',
          aggregateType: 'case',
          aggregateId: 'case-1',
          payload: {},
        });

        await enqueue({
          eventType: 'case.audit.v1',
          aggregateType: 'case',
          aggregateId: 'case-1',
          payload: { action: 'created' },
        });
      },
    );

    expect(createdEvents).toHaveLength(2);
  });

  it('rejects invalid event identifiers and top-level payloads', async () => {
    const { database } = createDatabase();

    const typedDatabase = /** @type {import('../src/transaction.js').OutboxDatabase} */ (
      /** @type {unknown} */ (database)
    );

    await expect(
      withOutboxTransaction(typedDatabase, ({ enqueue }) =>
        enqueue({
          eventType: ' bad event ',
          aggregateType: 'scan',
          aggregateId: 'scan-1',
          payload: {},
        }),
      ),
    ).rejects.toThrow(/eventType must be versioned/);

    await expect(
      withOutboxTransaction(typedDatabase, ({ enqueue }) =>
        enqueue({
          eventType: 'scan.submitted.v1',
          aggregateType: 'scan',
          aggregateId: 'scan-1',
          payload: null,
        }),
      ),
    ).rejects.toThrow('Outbox payload must be a JSON object.');

    await expect(
      withOutboxTransaction(typedDatabase, ({ enqueue }) =>
        enqueue({
          eventType: 'scan.submitted.v1',
          aggregateType: 'scan',
          aggregateId: 'scan-1',
          payload: [],
        }),
      ),
    ).rejects.toThrow('Outbox payload must be a JSON object.');
  });

  it('rejects explicit invalid occurrence timestamps instead of defaulting them', async () => {
    const { database, tx } = createDatabase();

    await expect(
      withOutboxTransaction(
        /** @type {import('../src/transaction.js').OutboxDatabase} */ (
          /** @type {unknown} */ (database)
        ),
        ({ enqueue }) =>
          enqueue({
            eventType: 'scan.submitted.v1',
            aggregateType: 'scan',
            aggregateId: 'scan-1',
            payload: {},
            occurredAt: null,
          }),
      ),
    ).rejects.toThrow('occurredAt must be a valid Date.');

    expect(tx.outboxEvent.create).not.toHaveBeenCalled();
  });

  it.each([
    ['undefined object property', { value: undefined }],
    ['undefined array entry', { value: [undefined] }],
    ['NaN', { value: Number.NaN }],
    ['positive infinity', { value: Number.POSITIVE_INFINITY }],
    ['negative infinity', { value: Number.NEGATIVE_INFINITY }],
    ['nested Date instance', { value: { createdAt: new Date('2026-01-01T00:00:00.000Z') } }],
    ['function value', { value: () => 'not JSON' }],
    ['bigint value', { value: 123n }],
    ['symbol value', { value: Symbol('invalid') }],
  ])('rejects %s in the payload', async (_description, payload) => {
    const { database, tx } = createDatabase();

    await expect(
      withOutboxTransaction(
        /** @type {import('../src/transaction.js').OutboxDatabase} */ (
          /** @type {unknown} */ (database)
        ),
        ({ enqueue }) =>
          enqueue({
            eventType: 'scan.submitted.v1',
            aggregateType: 'scan',
            aggregateId: 'scan-1',
            payload,
          }),
      ),
    ).rejects.toThrow('Outbox payload must be JSON-serializable.');

    expect(tx.outboxEvent.create).not.toHaveBeenCalled();
  });

  it('rejects circular payload references', async () => {
    const { database, tx } = createDatabase();

    /** @type {Record<string, unknown>} */
    const payload = { value: 'test' };
    payload.self = payload;

    await expect(
      withOutboxTransaction(
        /** @type {import('../src/transaction.js').OutboxDatabase} */ (
          /** @type {unknown} */ (database)
        ),
        ({ enqueue }) =>
          enqueue({
            eventType: 'scan.submitted.v1',
            aggregateType: 'scan',
            aggregateId: 'scan-1',
            payload,
          }),
      ),
    ).rejects.toThrow('Outbox payload must be JSON-serializable.');

    expect(tx.outboxEvent.create).not.toHaveBeenCalled();
  });

  it('rejects sparse arrays and accessor properties', async () => {
    const { database, tx } = createDatabase();

    const sparseArray = [];
    sparseArray.length = 2;
    sparseArray[1] = 'present';

    /** @type {unknown[]} */
    const modifiedPrototypeArray = [];
    Object.setPrototypeOf(modifiedPrototypeArray, Object.create(Array.prototype));

    const accessorPayload = {
      get value() {
        throw new Error('Getter must not execute.');
      },
    };

    for (const payload of [
      { value: sparseArray },
      { value: modifiedPrototypeArray },
      accessorPayload,
    ]) {
      await expect(
        withOutboxTransaction(
          /** @type {import('../src/transaction.js').OutboxDatabase} */ (
            /** @type {unknown} */ (database)
          ),
          ({ enqueue }) =>
            enqueue({
              eventType: 'scan.submitted.v1',
              aggregateType: 'scan',
              aggregateId: 'scan-1',
              payload,
            }),
        ),
      ).rejects.toThrow('Outbox payload must be JSON-serializable.');
    }

    expect(tx.outboxEvent.create).not.toHaveBeenCalled();
  });

  it('allows shared references that do not form a circular reference', async () => {
    const { database, tx } = createDatabase();
    const shared = { source: 'api' };
    const payload = { first: shared, second: shared };

    await withOutboxTransaction(
      /** @type {import('../src/transaction.js').OutboxDatabase} */ (
        /** @type {unknown} */ (database)
      ),
      ({ enqueue }) =>
        enqueue({
          eventType: 'scan.submitted.v1',
          aggregateType: 'scan',
          aggregateId: 'scan-1',
          payload,
        }),
    );

    expect(tx.outboxEvent.create).toHaveBeenCalledOnce();
  });

  it('rejects a transaction client without the generated OutboxEvent model', async () => {
    /** @type {import('../src/transaction.js').OutboxDatabase} */
    const database = {
      $transaction: async (callback) =>
        callback(
          /** @type {import('../src/transaction.js').OutboxTransactionClient} */ (
            /** @type {unknown} */ ({})
          ),
        ),
    };

    await expect(withOutboxTransaction(database, async () => {})).rejects.toThrow(
      'does not expose the OutboxEvent model',
    );
  });

  it('propagates operation errors so Prisma rolls back the transaction', async () => {
    const { database } = createDatabase();

    await expect(
      withOutboxTransaction(
        /** @type {import('../src/transaction.js').OutboxDatabase} */ (
          /** @type {unknown} */ (database)
        ),
        async () => {
          throw new Error('domain write failed');
        },
      ),
    ).rejects.toThrow('domain write failed');
  });
});
