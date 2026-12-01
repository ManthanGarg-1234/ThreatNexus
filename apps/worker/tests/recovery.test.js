import { describe, expect, it, vi } from 'vitest';

import { replayWorkerDeadLetter } from '../src/recovery.js';

const eventId = '018e0000-0000-7000-8000-000000000001';

/**
 * @param {{ processed?: boolean, jobState?: string }} [options]
 */
function setup({ processed = false, jobState } = {}) {
  const deadLetter = {
    status: 'OPEN',
    replayCount: 0,
  };

  const event = {
    id: eventId,
    eventType: 'scan.submitted.v1',
    aggregateType: 'scan',
    aggregateId: 'scan-1',
    payload: { scanId: 'scan-1' },
    occurredAt: new Date('2026-12-01T00:00:00.000Z'),
  };

  let job = jobState
    ? {
        getState: vi.fn(async () => jobState),
        retry: vi.fn(async () => {}),
      }
    : undefined;

  const database = /** @type {any} */ ({
    workerDeadLetter: {
      findUnique: vi.fn(async () => deadLetter),
      update: vi.fn(async ({ data }) => {
        if (data.status) {
          deadLetter.status = data.status;
        }

        if (data.replayCount?.increment) {
          deadLetter.replayCount += data.replayCount.increment;
        }

        return deadLetter;
      }),
    },
    outboxEvent: {
      findUnique: vi.fn(async () => event),
    },
    inboxEvent: {
      findUnique: vi.fn(async () => (processed ? { eventId } : null)),
    },
  });

  const transaction = {
    ...database,
    $queryRaw: vi.fn(async () => []),
  };

  let transactionTail = Promise.resolve();

  database.$transaction = vi.fn(async (callback) => {
    /** @type {() => void} */
    let release = () => {};
    const previous = transactionTail;

    transactionTail = new Promise((resolve) => {
      release = resolve;
    });

    await previous;

    const previousStatus = deadLetter.status;
    const previousReplayCount = deadLetter.replayCount;

    try {
      return await callback(transaction);
    } catch (error) {
      deadLetter.status = previousStatus;
      deadLetter.replayCount = previousReplayCount;
      throw error;
    } finally {
      release();
    }
  });

  const queue = {
    getJob: vi.fn(async () => job),
    add: vi.fn(async () => {
      job = {
        getState: vi.fn(async () => 'waiting'),
        retry: vi.fn(async () => {}),
      };
    }),
  };

  return { database, transaction, queue, deadLetter, job: () => job };
}

/**
 * @param {ReturnType<typeof setup>} options
 * @param {(context: { actorId: string, deadLetter: Record<string, unknown> }) => boolean | Promise<boolean>} [authorize]
 */
function replay(options, authorize = async () => true) {
  return replayWorkerDeadLetter({
    database: /** @type {import('@threatnexus/database').PrismaClientInstance} */ (
      /** @type {unknown} */ (options.database)
    ),
    queue: /** @type {Parameters<typeof replayWorkerDeadLetter>[0]['queue']} */ (
      /** @type {unknown} */ (options.queue)
    ),
    consumerName: 'scan.submitted.v1',
    eventId,
    actorId: 'admin-1',
    authorize,
  });
}

describe('worker dead-letter recovery', () => {
  it('locks the dead-letter row before reading its current status', async () => {
    const state = setup();

    await expect(replay(state)).resolves.toBe('REPLAYED');

    expect(state.transaction.$queryRaw).toHaveBeenCalledOnce();
    expect(state.database.workerDeadLetter.findUnique).toHaveBeenCalledOnce();
    expect(state.transaction.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      state.database.workerDeadLetter.findUnique.mock.invocationCallOrder[0],
    );
  });

  it('re-enqueues a missing queue job with its original event identifier', async () => {
    const state = setup();

    await expect(replay(state)).resolves.toBe('REPLAYED');

    expect(state.queue.add).toHaveBeenCalledWith(
      'scan.submitted.v1',
      expect.objectContaining({ eventId }),
      { jobId: eventId },
    );

    expect(state.database.workerDeadLetter.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'REPLAYED',
          lastReplayedBy: 'admin-1',
        }),
      }),
    );
  });

  it('retries an existing failed BullMQ job instead of publishing a duplicate', async () => {
    const state = setup({ jobState: 'failed' });

    await expect(replay(state)).resolves.toBe('REPLAYED');
    expect(state.job()?.retry).toHaveBeenCalledWith('failed');
    expect(state.queue.add).not.toHaveBeenCalled();
  });

  it('does not retry or republish an already active job', async () => {
    const state = setup({ jobState: 'active' });

    await expect(replay(state)).resolves.toBe('REPLAYED');
    expect(state.queue.add).not.toHaveBeenCalled();
    expect(state.job()?.retry).not.toHaveBeenCalled();
    expect(state.deadLetter.replayCount).toBe(1);
  });

  it('recovers after queue publication succeeded but the database update failed', async () => {
    const state = setup();
    state.database.workerDeadLetter.update.mockRejectedValueOnce(
      new Error('database update unavailable'),
    );

    await expect(replay(state)).rejects.toThrow('database update unavailable');

    expect(state.queue.add).toHaveBeenCalledOnce();
    expect(state.deadLetter.status).toBe('OPEN');

    await expect(replay(state)).resolves.toBe('REPLAYED');

    expect(state.queue.add).toHaveBeenCalledOnce();
    expect(state.deadLetter.status).toBe('REPLAYED');
    expect(state.deadLetter.replayCount).toBe(1);
  });

  it('serializes concurrent replay attempts and rejects the second after the first transition', async () => {
    const state = setup();

    const results = await Promise.allSettled([replay(state), replay(state)]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(state.queue.add).toHaveBeenCalledOnce();
    expect(state.deadLetter.status).toBe('REPLAYED');
    expect(state.deadLetter.replayCount).toBe(1);
    expect(state.transaction.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it('resolves an event that already has a committed inbox marker', async () => {
    const state = setup({ processed: true });

    await expect(replay(state)).resolves.toBe('RESOLVED');
    expect(state.queue.getJob).not.toHaveBeenCalled();
    expect(state.queue.add).not.toHaveBeenCalled();
    expect(state.deadLetter.status).toBe('RESOLVED');
  });

  it('requires an authorization callback to approve replay', async () => {
    const state = setup();

    await expect(replay(state, async () => false)).rejects.toThrow('not authorized');

    expect(state.queue.add).not.toHaveBeenCalled();
    expect(state.database.workerDeadLetter.update).not.toHaveBeenCalled();
  });

  it('rejects a dead-letter job in an unsupported queue state', async () => {
    const state = setup({ jobState: 'completed' });

    await expect(replay(state)).rejects.toThrow('cannot be replayed');
    expect(state.database.workerDeadLetter.update).not.toHaveBeenCalled();
  });
});
