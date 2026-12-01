import { describe, expect, it, vi } from 'vitest';

import { withInboxTransaction } from '../src/inbox.js';

const eventId = '018e0000-0000-7000-8000-000000000001';

function createDatabase({ inserted = true } = {}) {
  /** @type {string[]} */
  const queryOrder = [];

  const tx = {
    $queryRaw: vi.fn(async (strings) => {
      const query = strings.join('?');
      queryOrder.push(query);

      if (query.includes('set_config')) {
        return [{ set_config: '1000ms' }];
      }

      if (query.includes('INSERT INTO inbox_events')) {
        return inserted ? [{ event_id: eventId }] : [];
      }

      throw new Error(`Unexpected inbox query: ${query}`);
    }),
  };

  const database = {
    $transaction: vi.fn(async (callback) => callback(tx)),
  };

  return { database, tx, queryOrder };
}

describe('withInboxTransaction', () => {
  it('runs handler effects in the transaction that creates the inbox marker', async () => {
    const { database, tx } = createDatabase();
    const operation = vi.fn(async (transaction) => {
      expect(transaction).toBe(tx);
      return 'done';
    });

    await expect(
      withInboxTransaction(database, 'scan.consumer.v1', eventId, operation),
    ).resolves.toEqual({ processed: true, result: 'done' });

    expect(database.$transaction).toHaveBeenCalledOnce();
    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(operation).toHaveBeenCalledOnce();
  });

  it('skips handler effects when the event was already processed', async () => {
    const { database, tx } = createDatabase({ inserted: false });
    const operation = vi.fn();

    await expect(
      withInboxTransaction(database, 'scan.consumer.v1', eventId, operation),
    ).resolves.toEqual({ processed: false });

    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(operation).not.toHaveBeenCalled();
  });

  it('propagates handler errors so the transaction can roll back', async () => {
    const { database } = createDatabase();
    const failure = new Error('consumer failed');

    const operation = vi.fn(async () => {
      throw failure;
    });

    await expect(
      withInboxTransaction(database, 'scan.consumer.v1', eventId, operation),
    ).rejects.toBe(failure);
  });

  it('sets the statement timeout before inserting the inbox marker', async () => {
    const { database, tx, queryOrder } = createDatabase();

    await withInboxTransaction(database, 'scan.consumer.v1', eventId, async () => {}, {
      timeoutMs: 1000,
    });

    expect(database.$transaction).toHaveBeenCalledWith(expect.any(Function), { timeout: 6000 });

    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(queryOrder[0]).toContain("set_config('statement_timeout'");
    expect(queryOrder[1]).toContain('INSERT INTO inbox_events');
  });

  it('configures the statement timeout before checking a duplicate event', async () => {
    const { database, queryOrder } = createDatabase({ inserted: false });
    const operation = vi.fn();

    await expect(
      withInboxTransaction(database, 'scan.consumer.v1', eventId, operation, { timeoutMs: 1000 }),
    ).resolves.toEqual({ processed: false });

    expect(queryOrder).toHaveLength(2);
    expect(queryOrder[0]).toContain("set_config('statement_timeout'");
    expect(queryOrder[1]).toContain('INSERT INTO inbox_events');
    expect(operation).not.toHaveBeenCalled();
  });

  it('does not issue a statement-timeout query when timeoutMs is omitted', async () => {
    const { database, tx, queryOrder } = createDatabase();

    await withInboxTransaction(database, 'scan.consumer.v1', eventId, async () => {});

    expect(database.$transaction).toHaveBeenCalledWith(expect.any(Function), undefined);

    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(queryOrder[0]).toContain('INSERT INTO inbox_events');
  });

  it.each([
    ['consumer name', '', eventId],
    ['consumer name syntax', 'scan consumer', eventId],
    ['event identifier version', 'scan.consumer.v1', '018e0000-0000-6000-8000-000000000001'],
  ])('rejects invalid %s before opening a transaction', async (_label, consumerName, id) => {
    const { database } = createDatabase();

    await expect(
      withInboxTransaction(database, consumerName, id, async () => {}),
    ).rejects.toThrow();

    expect(database.$transaction).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER])(
    'rejects invalid numeric statement timeout %s before opening a transaction',
    async (timeoutMs) => {
      const { database } = createDatabase();

      await expect(
        withInboxTransaction(database, 'scan.consumer.v1', eventId, async () => {}, { timeoutMs }),
      ).rejects.toThrow('timeoutMs must be a positive safe integer');

      expect(database.$transaction).not.toHaveBeenCalled();
    },
  );

  it('rejects a string statement timeout before opening a transaction', async () => {
    const { database } = createDatabase();

    await expect(
      withInboxTransaction(
        database,
        'scan.consumer.v1',
        eventId,
        async () => {},
        /** @type {any} */ ({ timeoutMs: '1000' }),
      ),
    ).rejects.toThrow('timeoutMs must be a positive safe integer');

    expect(database.$transaction).not.toHaveBeenCalled();
  });
});
