import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { createApp } from '../src/app.js';

const OWNER_ID = '018e0000-0000-7000-8000-000000000001';
const SCAN_ID = '018e0000-0000-7000-8000-000000000002';
const TOKEN = 'A'.repeat(43);
const NOW = new Date('2026-12-01T00:00:00.000Z');

/**
 * @param {{
 *   submitError?: Error,
 *   getScan?: Record<string, unknown> | null,
 *   list?: Record<string, unknown>[]
 * }} [options]
 */
function createDatabase({ submitError, getScan, list = [] } = {}) {
  const transaction = {
    scan: {
      create: submitError
        ? vi.fn().mockRejectedValue(submitError)
        : vi.fn().mockResolvedValue({ id: SCAN_ID, status: 'PENDING' }),
    },
    outboxEvent: {
      create: vi.fn().mockResolvedValue({ id: '018e0000-0000-7000-8000-000000000003' }),
    },
  };

  const database = {
    $transaction: vi.fn(async (callback) => callback(transaction)),
    userSession: {
      findFirst: vi.fn().mockResolvedValue({
        id: '018e0000-0000-7000-8000-000000000004',
        userId: OWNER_ID,
        createdAt: NOW,
        absoluteExpiresAt: new Date(NOW.getTime() + 30 * 24 * 60 * 60 * 1000),
        lastSeenAt: NOW,
        user: { id: OWNER_ID, status: 'ACTIVE' },
      }),
      update: vi.fn().mockResolvedValue({}),
    },
    scan: {
      findUnique: vi.fn().mockResolvedValue(getScan),
      findMany: vi.fn().mockResolvedValue(list),
    },
  };

  return {
    database: /** @type {import('@threatnexus/database').PrismaClientInstance} */ (
      /** @type {unknown} */ (database)
    ),
    transaction,
  };
}

/**
 * @param {import('@threatnexus/database').PrismaClientInstance} database
 */
function createTestApp(database) {
  return createApp({
    environment: 'test',
    database,
    checkDatabase: async () => true,
    checkRedis: async () => true,
  });
}

/**
 * @param {import('express').Express} app
 * @param {'get' | 'post'} method
 * @param {string} path
 */
function auth(app, method, path) {
  const test = method === 'post' ? request(app).post(path) : request(app).get(path);
  return test.set('Authorization', `Bearer ${TOKEN}`);
}

describe('scan HTTP routes', () => {
  it('submits a valid URL and creates scan plus outbox atomically', async () => {
    const input = createDatabase();
    const response = await auth(createTestApp(input.database), 'post', '/api/v1/scans')
      .send({ url: ' HTTPS://Example.COM:443/a/../b#frag ' })
      .expect(202);

    expect(response.body.success).toBe(true);
    expect(response.body.data).toEqual({ scanId: SCAN_ID, status: 'PENDING' });
    expect(input.database.$transaction).toHaveBeenCalledOnce();
    expect(input.transaction.scan.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ownerId: OWNER_ID,
          normalizedUrl: 'https://example.com/b',
        }),
      }),
    );
    expect(input.transaction.outboxEvent.create).toHaveBeenCalledOnce();
  });

  it('rejects invalid URL input before opening a transaction', async () => {
    const input = createDatabase();
    const response = await auth(createTestApp(input.database), 'post', '/api/v1/scans')
      .send({ url: 'ftp://example.com/file' })
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(input.database.$transaction).not.toHaveBeenCalled();
  });

  it('sanitizes database submission failures', async () => {
    const input = createDatabase({ submitError: new Error('private database details') });
    const response = await auth(createTestApp(input.database), 'post', '/api/v1/scans')
      .send({ url: 'https://example.com' })
      .expect(500);

    expect(response.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(JSON.stringify(response.body)).not.toContain('private database details');
  });

  it('returns a scan only to its owner', async () => {
    const input = createDatabase({
      getScan: {
        id: SCAN_ID,
        ownerId: OWNER_ID,
        status: 'PENDING',
        submittedUrl: 'https://example.com',
        normalizedUrl: 'https://example.com/',
        processingAt: null,
        completedAt: null,
        failureMessage: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
    });
    const response = await auth(
      createTestApp(input.database),
      'get',
      `/api/v1/scans/${SCAN_ID}`,
    ).expect(200);

    expect(response.body.data.id).toBe(SCAN_ID);
  });

  it('does not disclose a scan owned by another user', async () => {
    const input = createDatabase({
      getScan: {
        id: SCAN_ID,
        ownerId: '018e0000-0000-7000-8000-000000000099',
        status: 'PENDING',
        submittedUrl: 'https://example.com',
        normalizedUrl: 'https://example.com/',
        processingAt: null,
        completedAt: null,
        failureMessage: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
    });
    const response = await auth(
      createTestApp(input.database),
      'get',
      `/api/v1/scans/${SCAN_ID}`,
    ).expect(404);

    expect(response.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('returns 404 for an unknown scan', async () => {
    const input = createDatabase({ getScan: null });
    const response = await auth(
      createTestApp(input.database),
      'get',
      `/api/v1/scans/${SCAN_ID}`,
    ).expect(404);

    expect(response.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('lists bounded newest-first scans with status filtering', async () => {
    const input = createDatabase({
      list: [
        {
          id: SCAN_ID,
          status: 'FAILED',
          submittedUrl: 'https://example.com',
          normalizedUrl: 'https://example.com/',
          processingAt: null,
          completedAt: NOW,
          failureMessage: 'Scan could not be completed.',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
    });
    const response = await auth(
      createTestApp(input.database),
      'get',
      '/api/v1/scans?limit=10&status=FAILED',
    ).expect(200);

    expect(response.body.data).toHaveLength(1);
    expect(input.database.scan.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ ownerId: OWNER_ID, status: 'FAILED' }),
        take: 11,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    );
  });

  it('requires an active bearer session', async () => {
    const input = createDatabase();
    vi.mocked(input.database.userSession.findFirst).mockResolvedValue(null);

    const response = await request(createTestApp(input.database))
      .get('/api/v1/scans')
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(401);

    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
