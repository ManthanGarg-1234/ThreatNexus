import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { createApp } from '../../../src/app.js';

/** @param {import('@threatnexus/database').PrismaClientInstance | undefined} database */
function createAppWithDatabase(database) {
  return createApp({
    environment: 'test',
    database,
    checkDatabase: async () => true,
    checkRedis: async () => true,
  });
}

describe('Login HTTP route', () => {
  it('rejects malformed login input with the standard validation envelope', async () => {
    const app = createAppWithDatabase(undefined);
    const response = await request(app)
      .post('/api/v1/identity/login')
      .send({ email: 'not-an-email', password: '' })
      .expect(400);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns a generic authentication error for an unknown account', async () => {
    const tx = { user: { findUnique: vi.fn().mockResolvedValue(null) } };
    const database = {
      $transaction: vi.fn(async (callback) => callback(tx)),
    };
    const app = createAppWithDatabase(
      /** @type {import('@threatnexus/database').PrismaClientInstance} */ (
        /** @type {unknown} */ (database)
      ),
    );

    const response = await request(app)
      .post('/api/v1/identity/login')
      .send({ email: 'person@example.com', password: 'wrong-password' })
      .expect(401);

    expect(response.body.error.code).toBe('UNAUTHENTICATED');
    expect(response.body.error.message).toBe('The email or password is invalid.');
  });

  it('limits repeated login attempts and returns a retry delay', async () => {
    const app = createAppWithDatabase(undefined);
    const loginAttempt = () =>
      request(app)
        .post('/api/v1/identity/login')
        .send({ email: 'person@example.com', password: 'wrong-password' });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await loginAttempt().expect(503);
    }

    const response = await loginAttempt().expect(429);
    expect(response.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(response.headers['retry-after']).toBeTruthy();
  });
});
