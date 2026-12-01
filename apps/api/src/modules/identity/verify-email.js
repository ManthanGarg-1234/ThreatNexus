import { createHash } from 'node:crypto';

import { ApplicationError, ERROR_CODES } from '@threatnexus/contracts/errors';

const INVALID_TOKEN_ERROR = () =>
  new ApplicationError(
    ERROR_CODES.UNAUTHENTICATED,
    'The verification link is invalid or has expired.',
  );

/**
 * Verifies an email address and activates its pending Individual account.
 *
 * Token consumption and account activation are performed in one transaction.
 *
 * @param {{
 *   database: import('@threatnexus/database').PrismaClientInstance,
 *   token: string,
 *   now?: () => Date
 * }} options
 * @returns {Promise<{ verified: true }>}
 */
export async function verifyEmail({ database, token, now = () => new Date() }) {
  if (typeof database?.$transaction !== 'function') {
    throw new TypeError('A transaction-capable database client is required.');
  }

  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new ApplicationError(
      ERROR_CODES.VALIDATION_ERROR,
      'A valid verification token is required.',
    );
  }

  if (typeof now !== 'function') {
    throw new TypeError('The clock must be a function.');
  }

  const verifiedAt = now();

  if (!(verifiedAt instanceof Date) || Number.isNaN(verifiedAt.getTime())) {
    throw new TypeError('The clock must return a valid Date.');
  }

  const tokenHash = createHash('sha256').update(token, 'utf8').digest('hex');

  return database.$transaction(async (transaction) => {
    const verification = await transaction.emailVerification.findUnique({
      where: { tokenHash },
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

    if (
      !verification ||
      verification.consumedAt !== null ||
      verification.expiresAt.getTime() <= verifiedAt.getTime() ||
      verification.user.status !== 'PENDING' ||
      verification.user.emailVerifiedAt !== null
    ) {
      throw INVALID_TOKEN_ERROR();
    }

    // Conditional update makes concurrent verification attempts single-use.
    const consumed = await transaction.emailVerification.updateMany({
      where: {
        id: verification.id,
        consumedAt: null,
        expiresAt: { gt: verifiedAt },
      },
      data: {
        consumedAt: verifiedAt,
      },
    });

    if (consumed.count !== 1) {
      throw INVALID_TOKEN_ERROR();
    }

    const activated = await transaction.user.updateMany({
      where: {
        id: verification.userId,
        status: 'PENDING',
        emailVerifiedAt: null,
      },
      data: {
        status: 'ACTIVE',
        emailVerifiedAt: verifiedAt,
      },
    });

    if (activated.count !== 1) {
      // Throwing rolls back token consumption as well.
      throw INVALID_TOKEN_ERROR();
    }

    return { verified: true };
  });
}
