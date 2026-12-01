import { describe, expect, it, vi } from 'vitest';
import { UnrecoverableError } from 'bullmq';

import { createScanRequestedHandler } from '../src/consumers.js';

const EVENT_ID = '018e0000-0000-7000-8000-000000000001';
const SCAN_ID = '018e0000-0000-7000-8000-000000000002';

function event(payload = { scanId: SCAN_ID }) {
  return {
    eventId: EVENT_ID,
    eventType: 'scan.requested.v1',
    aggregateType: 'scan',
    aggregateId: SCAN_ID,
    payload,
    occurredAt: '2026-12-01T00:00:00.000Z',
  };
}

describe('scan requested consumer', () => {
  it('persists findings and completes only after successful deterministic analysis', async () => {
    const tx = {
      scan: {
        findUnique: vi.fn().mockResolvedValue({
          id: SCAN_ID,
          status: 'PENDING',
          normalizedUrl: 'https://example.com/login',
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({ id: SCAN_ID }),
      },
      scanFinding: {
        upsert: vi.fn().mockResolvedValue({ id: 'finding-1' }),
      },
    };
    const handler = createScanRequestedHandler({
      detectionAdapter: {
        analyze: vi.fn().mockResolvedValue({
          observations: {
            status: 200,
            contentType: 'text/html',
            finalUrl: 'https://example.com/login',
            redirectChain: [],
            passwordInputs: 0,
            formActions: [],
            externalLinks: [],
            iframeSources: [],
            securityHeaders: {
              contentSecurityPolicy: 'default-src self',
              strictTransportSecurity: 'max-age=31536000',
              xContentTypeOptions: 'nosniff',
              frameOptions: 'DENY',
            },
          },
        }),
      },
    });

    await expect(
      handler.handle({
        tx: /** @type {import('@threatnexus/database').PrismaTransactionClient} */ (
          /** @type {unknown} */ (tx)
        ),
        event: event(),
        signal: new AbortController().signal,
      }),
    ).resolves.toMatchObject({ processed: true });
    expect(tx.scan.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'COMPLETED', riskScore: expect.any(Number) }),
      }),
    );
  });
  it('claims a pending scan and leaves it non-terminal without an adapter', async () => {
    const tx = {
      scan: {
        findUnique: vi.fn().mockResolvedValue({
          id: SCAN_ID,
          status: 'PENDING',
          normalizedUrl: 'https://example.com/',
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({ id: SCAN_ID }),
      },
    };
    const handler = createScanRequestedHandler({
      detectionAdapter: {
        analyze: vi.fn().mockRejectedValue(new Error('adapter unavailable')),
      },
    });

    await expect(
      handler.handle({
        tx: /** @type {import('@threatnexus/database').PrismaTransactionClient} */ (
          /** @type {unknown} */ (tx)
        ),
        event: event(),
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow('Secure URL analysis failed.');
    expect(tx.scan.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: SCAN_ID }),
      }),
    );
  });

  it('rejects an invalid payload as non-retryable', async () => {
    const handler = createScanRequestedHandler();

    await expect(
      handler.handle({
        tx: /** @type {import('@threatnexus/database').PrismaTransactionClient} */ (
          /** @type {unknown} */ ({ scan: {} })
        ),
        event: event({ scanId: 'bad' }),
        signal: new AbortController().signal,
      }),
    ).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it('treats a missing scan as a non-retryable event', async () => {
    const tx = {
      scan: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };
    const handler = createScanRequestedHandler();

    await expect(
      handler.handle({
        tx: /** @type {import('@threatnexus/database').PrismaTransactionClient} */ (
          /** @type {unknown} */ (tx)
        ),
        event: event(),
        signal: new AbortController().signal,
      }),
    ).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it('ignores already terminal scans', async () => {
    const tx = {
      scan: {
        findUnique: vi.fn().mockResolvedValue({
          id: SCAN_ID,
          status: 'COMPLETED',
          normalizedUrl: 'https://example.com/',
        }),
        updateMany: vi.fn(),
      },
    };
    const handler = createScanRequestedHandler();

    await expect(
      handler.handle({
        tx: /** @type {import('@threatnexus/database').PrismaTransactionClient} */ (
          /** @type {unknown} */ (tx)
        ),
        event: event(),
        signal: new AbortController().signal,
      }),
    ).resolves.toEqual({ ignored: true, reason: 'terminal-state' });
    expect(tx.scan.updateMany).not.toHaveBeenCalled();
  });

  it('does not claim a scan already being processed', async () => {
    const tx = {
      scan: {
        findUnique: vi.fn().mockResolvedValue({
          id: SCAN_ID,
          status: 'PROCESSING',
          normalizedUrl: 'https://example.com/',
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const handler = createScanRequestedHandler();

    await expect(
      handler.handle({
        tx: /** @type {import('@threatnexus/database').PrismaTransactionClient} */ (
          /** @type {unknown} */ (tx)
        ),
        event: event(),
        signal: new AbortController().signal,
      }),
    ).resolves.toEqual({ ignored: true, reason: 'already-claimed' });
  });
});
