import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import { ERROR_CODES } from '@threatnexus/contracts/errors';

import { verifyEmail } from '../../../src/modules/identity/verify-email.js';

const TOKEN = 'A'.repeat(43);
const NOW = new Date('2026-12-02T02:00:00.000Z');
const EXPIRY = new Date('2026-12-02T03:00:00.000Z');

/**
 * @param {{
 *   expiresAt?: Date,
 *   consumedAt?: Date | null,
 *   user?: { status: string, emailVerifiedAt: Date | null }
 * }} [overrides]
 */
function createDependencies(overrides = {}) {
  const verification = {
    id: '018e0000-0000-7000-8000-000000000002',
    userId: '018e0000-0000-7000-8000-000000000001',
    expiresAt: EXPIRY,
    consumedAt: null,
    user: {
      status: 'PENDING',
      emailVerifiedAt: null,
    },
    ...overrides,
  };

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
  const database = {
    $transaction: transactionMock,
  };

  return { database, transaction, transactionMock, verification };
}

/**
 * @param {{
 *   verification?: {
 *     expiresAt?: Date,
 *     consumedAt?: Date | null,
 *     user?: { status: string, emailVerifiedAt: Date | null }
 *   },
 *   token?: string,
 *   now?: () => Date
 * }} [overrides]
 */
function createInput(overrides = {}) {
  const { verification: verificationOverrides, ...inputOverrides } = overrides;
  const dependencies = createDependencies(verificationOverrides);

  return {
    ...dependencies,
    database: /** @type {import('@threatnexus/database').PrismaClientInstance} */ (
      /** @type {unknown} */ (dependencies.database)
    ),
    token: TOKEN,
    now: () => NOW,
    ...inputOverrides,
  };
}

describe('Email verification service', () => {
  it('hashes the supplied token and atomically consumes it and activates the account', async () => {
    const input = createInput();

    await expect(verifyEmail(input)).resolves.toEqual({ verified: true });

    const expectedHash = createHash('sha256').update(TOKEN, 'utf8').digest('hex');

    expect(input.transaction.emailVerification.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: expectedHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        consumedAt: true,
        user: {
          select: {
            status: true,
            emailVerifiedAt: true,
          },
        },
      },
    });

    expect(input.transaction.emailVerification.updateMany).toHaveBeenCalledWith({
      where: {
        id: input.verification.id,
        consumedAt: null,
        expiresAt: { gt: NOW },
      },
      data: { consumedAt: NOW },
    });

    expect(input.transaction.user.updateMany).toHaveBeenCalledWith({
      where: {
        id: input.verification.userId,
        status: 'PENDING',
        emailVerifiedAt: null,
      },
      data: {
        status: 'ACTIVE',
        emailVerifiedAt: NOW,
      },
    });

    expect(input.database.$transaction).toHaveBeenCalledTimes(1);
  });

  it('rejects an unknown token without changing account state', async () => {
    const input = createInput();
    input.transaction.emailVerification.findUnique.mockResolvedValue(null);

    await expect(verifyEmail(input)).rejects.toMatchObject({
      code: ERROR_CODES.UNAUTHENTICATED,
    });

    expect(input.transaction.emailVerification.updateMany).not.toHaveBeenCalled();
    expect(input.transaction.user.updateMany).not.toHaveBeenCalled();
  });

  it('rejects an expired token', async () => {
    const input = createInput({
      verification: {
        expiresAt: new Date('2026-12-02T01:59:59.000Z'),
      },
    });

    await expect(verifyEmail(input)).rejects.toMatchObject({
      code: ERROR_CODES.UNAUTHENTICATED,
    });

    expect(input.transaction.emailVerification.updateMany).not.toHaveBeenCalled();
  });

  it('rejects an already consumed token', async () => {
    const input = createInput({
      verification: { consumedAt: new Date('2026-12-02T01:00:00.000Z') },
    });

    await expect(verifyEmail(input)).rejects.toMatchObject({
      code: ERROR_CODES.UNAUTHENTICATED,
    });

    expect(input.transaction.emailVerification.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a token belonging to an account that is not pending', async () => {
    const input = createInput({
      verification: {
        user: { status: 'ACTIVE', emailVerifiedAt: NOW },
      },
    });

    await expect(verifyEmail(input)).rejects.toMatchObject({
      code: ERROR_CODES.UNAUTHENTICATED,
    });

    expect(input.transaction.emailVerification.updateMany).not.toHaveBeenCalled();
  });

  it('rejects when another request has already consumed the token', async () => {
    const input = createInput();
    input.transaction.emailVerification.updateMany.mockResolvedValue({ count: 0 });

    await expect(verifyEmail(input)).rejects.toMatchObject({
      code: ERROR_CODES.UNAUTHENTICATED,
    });

    expect(input.transaction.user.updateMany).not.toHaveBeenCalled();
  });

  it('rolls back token consumption if account activation fails', async () => {
    const input = createInput();
    input.transaction.user.updateMany.mockResolvedValue({ count: 0 });

    await expect(verifyEmail(input)).rejects.toMatchObject({
      code: ERROR_CODES.UNAUTHENTICATED,
    });

    expect(input.transaction.emailVerification.updateMany).toHaveBeenCalledTimes(1);
    expect(input.transaction.user.updateMany).toHaveBeenCalledTimes(1);
  });

  it('rejects malformed tokens before opening a transaction', async () => {
    const input = createInput({ token: 'not-a-token' });

    await expect(verifyEmail(input)).rejects.toMatchObject({
      code: ERROR_CODES.VALIDATION_ERROR,
    });

    expect(input.database.$transaction).not.toHaveBeenCalled();
  });

  it('rejects invalid clock values', async () => {
    const input = createInput({ now: () => new Date('invalid') });

    await expect(verifyEmail(input)).rejects.toThrow(TypeError);
    expect(input.database.$transaction).not.toHaveBeenCalled();
  });

  it('propagates transaction failures', async () => {
    const input = createInput();
    const databaseError = new Error('Database transaction failed');
    input.transactionMock.mockRejectedValue(databaseError);

    await expect(verifyEmail(input)).rejects.toBe(databaseError);
  });
});
