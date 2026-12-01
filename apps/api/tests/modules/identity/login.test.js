import { describe, expect, it, vi } from 'vitest';

import { hashPassword } from '../../../src/modules/identity/password.js';
import { login, AuthenticationError } from '../../../src/modules/identity/login.js';

describe('identity login', () => {
  it('issues a bearer token whose digest is stored in PostgreSQL', async () => {
    const passwordHash = await hashPassword('correct horse');
    const now = new Date('2026-12-01T00:00:00.000Z');
    const tx = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: '018e0000-0000-7000-8000-000000000001',
          status: 'ACTIVE',
          credential: { passwordHash },
        }),
      },
      userSession: {
        create: vi.fn().mockResolvedValue({ id: '018e0000-0000-7000-8000-000000000002' }),
      },
    };
    const database = { $transaction: vi.fn(async (callback) => callback(tx)) };

    const result = await login({
      database: /** @type {import('@threatnexus/database').PrismaClientInstance} */ (
        /** @type {unknown} */ (database)
      ),
      email: 'person@example.com',
      password: 'correct horse',
      now: () => now,
    });

    expect(result.accessToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tx.userSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sessionTokenHash: expect.not.stringContaining(result.accessToken),
        }),
      }),
    );
  });

  it.each(['PENDING', 'SUSPENDED', 'DELETED'])(
    'rejects %s accounts generically',
    async (status) => {
      const database = {
        $transaction: vi.fn(async (callback) =>
          callback({
            user: {
              findUnique: vi.fn().mockResolvedValue({
                id: '018e0000-0000-7000-8000-000000000001',
                status,
                credential: { passwordHash: await hashPassword('password') },
              }),
            },
          }),
        ),
      };

      await expect(
        login({
          database: /** @type {import('@threatnexus/database').PrismaClientInstance} */ (
            /** @type {unknown} */ (database)
          ),
          email: 'person@example.com',
          password: 'password',
        }),
      ).rejects.toBeInstanceOf(AuthenticationError);
    },
  );

  it('uses the same generic error for unknown accounts and incorrect passwords', async () => {
    const unknownDatabase = {
      $transaction: vi.fn(async (callback) =>
        callback({ user: { findUnique: vi.fn().mockResolvedValue(null) } }),
      ),
    };
    await expect(
      login({
        database: /** @type {import('@threatnexus/database').PrismaClientInstance} */ (
          /** @type {unknown} */ (unknownDatabase)
        ),
        email: 'person@example.com',
        password: 'wrong',
      }),
    ).rejects.toMatchObject({ message: 'The email or password is invalid.' });
  });
});
