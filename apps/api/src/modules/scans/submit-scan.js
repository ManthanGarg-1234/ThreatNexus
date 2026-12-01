import { withOutboxTransaction } from '@threatnexus/outbox';

/**
 * Creates a scan and its outbox event atomically.
 *
 * @param {{
 *   database: import('@threatnexus/database').PrismaClientInstance,
 *   ownerId: string,
 *   submittedUrl: string,
 *   normalizedUrl: string
 * }} options
 */
export async function submitScan({ database, ownerId, submittedUrl, normalizedUrl }) {
  if (typeof database?.$transaction !== 'function') {
    throw new TypeError('A transaction-capable database client is required.');
  }

  return withOutboxTransaction(database, async ({ tx, enqueue }) => {
    const scan = await tx.scan.create({
      data: {
        ownerId,
        submittedUrl,
        normalizedUrl,
        status: 'PENDING',
      },
      select: {
        id: true,
        status: true,
      },
    });

    await enqueue({
      eventType: 'scan.requested.v1',
      aggregateType: 'scan',
      aggregateId: scan.id,
      payload: {
        scanId: scan.id,
      },
    });

    return scan;
  });
}
