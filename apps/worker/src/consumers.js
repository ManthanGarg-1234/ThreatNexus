import { UnrecoverableError } from 'bullmq';

const UUID_V7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * @typedef {{
 *   analyze: (context: {
 *     scanId: string,
 *     normalizedUrl: string,
 *     signal: AbortSignal
 *   }) => Promise<void>
 * }} ScanDetectionAdapter
 */

/**
 * Creates the scan-request consumer.
 *
 * No detection engine is implemented here. Until a real adapter is supplied,
 * processing remains retryable and the scan is never falsely marked completed.
 *
 * @param {{ detectionAdapter?: ScanDetectionAdapter }} [options]
 * @returns {import('./runtime.js').WorkerJobHandler}
 */
export function createScanRequestedHandler({ detectionAdapter } = {}) {
  return {
    eventType: 'scan.requested.v1',
    consumerName: 'scan.requested',
    handle: async ({ tx, event, signal }) => {
      const payload = event.payload;
      const scanId = payload.scanId;

      if (
        typeof scanId !== 'string' ||
        !UUID_V7_PATTERN.test(scanId) ||
        Object.keys(payload).some((key) => key !== 'scanId')
      ) {
        throw new UnrecoverableError('The scan.requested.v1 payload is invalid.');
      }

      const scan = await tx.scan.findUnique({
        where: { id: scanId },
        select: {
          id: true,
          status: true,
          normalizedUrl: true,
        },
      });

      if (!scan) {
        throw new UnrecoverableError('The requested scan record does not exist.');
      }

      if (scan.status === 'COMPLETED' || scan.status === 'FAILED') {
        return { ignored: true, reason: 'terminal-state' };
      }

      const claimed = await tx.scan.updateMany({
        where: {
          id: scanId,
          status: { in: ['PENDING', 'QUEUED'] },
        },
        data: {
          status: 'PROCESSING',
          processingAt: new Date(),
          failureMessage: null,
        },
      });

      if (claimed.count !== 1) {
        return { ignored: true, reason: 'already-claimed' };
      }

      if (!detectionAdapter) {
        throw new Error('The scan detection adapter is not configured.');
      }

      if (typeof detectionAdapter.analyze !== 'function') {
        throw new TypeError('The scan detection adapter must expose analyze().');
      }

      await detectionAdapter.analyze({
        scanId: scan.id,
        normalizedUrl: scan.normalizedUrl,
        signal,
      });

      return { processed: true };
    },
  };
}

/** @type {import('./runtime.js').WorkerJobHandler[]} */
export const jobHandlers = [createScanRequestedHandler()];
