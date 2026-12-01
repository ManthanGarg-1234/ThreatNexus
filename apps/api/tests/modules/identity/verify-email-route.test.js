import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { createApp } from '../../../src/app.js';

const TOKEN = 'A'.repeat(43);
const NOW = new Date();
const EXPIRY = new Date(NOW.getTime() + 5 * 60 * 1000);

/**
 * @param {{
 *   id: string,
 *   userId: string,
 *   expiresAt: Date,
 *   consumedAt: Date | null,
 *   user: { status: string, emailVerifiedAt: Date | null }
 * } | null} [verification]
 */
function createDatabase(
  verification = {
    id: '018e0000-0000-7000-8000-000000000002',
    userId: '018e0000-0000-7000-8000-000000000001',
    expiresAt: EXPIRY,
    consumedAt: null,
    user: {
      status: 'PENDING',
      emailVerifiedAt: null,
    },
  },
) {
  const transaction = {
    emailVerification: {
      findUnique: vi.fn().mockResolvedValue(verification),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    user: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };

  const transactionMock = vi.fn(async (callback) => callback(transaction));

  const database = /** @type {import('@threatnexus/database').PrismaClientInstance} */ (
    /** @type {unknown} */ ({ $transaction: transactionMock })
  );

  return { database, transaction, transactionMock };
}

/**
 * @param {import('@threatnexus/database').PrismaClientInstance | undefined} database
 */
function createTestApp(database) {
  return createApp({
    environment: 'test',
    database,
    checkDatabase: async () => true,
    checkRedis: async () => true,
  });
}

describe('Email verification HTTP route', () => {
  it('verifies a valid token and returns the standard success envelope', async () => {
    const input = createDatabase();
    const app = createTestApp(input.database);

    const response = await request(app)
      .post('/api/v1/identity/verify-email')
      .send({ token: TOKEN })
      .expect(200);

    expect(response.body).toEqual({
      success: true,
      data: { verified: true },
      meta: { requestId: response.headers['x-request-id'] },
    });

    expect(response.headers['x-request-id']).toBeDefined();
    expect(input.transactionMock).toHaveBeenCalledTimes(1);
    expect(input.transaction.emailVerification.updateMany).toHaveBeenCalledTimes(1);
    expect(input.transaction.user.updateMany).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(response.body)).not.toContain(TOKEN);
  });

  it('rejects a missing token with a validation error', async () => {
    const input = createDatabase();
    const app = createTestApp(input.database);

    const response = await request(app).post('/api/v1/identity/verify-email').send({}).expect(400);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.meta.requestId).toBe(response.headers['x-request-id']);
    expect(input.transactionMock).not.toHaveBeenCalled();
  });

  it('rejects a malformed token with a validation error', async () => {
    const input = createDatabase();
    const app = createTestApp(input.database);

    const response = await request(app)
      .post('/api/v1/identity/verify-email')
      .send({ token: 'malformed-token' })
      .expect(400);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(input.transactionMock).not.toHaveBeenCalled();
  });

  it('returns a generic unauthorized response for an unknown token', async () => {
    const input = createDatabase(null);
    const app = createTestApp(input.database);

    const response = await request(app)
      .post('/api/v1/identity/verify-email')
      .send({ token: TOKEN })
      .expect(401);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
    expect(response.body.error.message).toBe('The verification link is invalid or has expired.');
    expect(response.body.meta.requestId).toBe(response.headers['x-request-id']);
  });

  it('returns dependency unavailable when the database is not configured', async () => {
    const app = createTestApp(undefined);

    const response = await request(app)
      .post('/api/v1/identity/verify-email')
      .send({ token: TOKEN })
      .expect(503);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(JSON.stringify(response.body)).not.toContain(TOKEN);
  });

  it('sanitizes unexpected database errors', async () => {
    const privateFailure = new Error('Private database connection details');
    const database = /** @type {import('@threatnexus/database').PrismaClientInstance} */ (
      /** @type {unknown} */ ({
        $transaction: vi.fn().mockRejectedValue(privateFailure),
      })
    );

    const app = createTestApp(database);

    const response = await request(app)
      .post('/api/v1/identity/verify-email')
      .send({ token: TOKEN })
      .expect(500);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(JSON.stringify(response.body)).not.toContain('Private database connection details');
  });
});
