import { createHash, randomBytes } from 'node:crypto';

import { hashPassword } from './password.js';

/**
 * Signals that the account was committed but verification-email delivery failed.
 *
 * The error deliberately excludes the email address and verification token.
 */
export class VerificationEmailDeliveryError extends Error {
  constructor() {
    super('The account was created, but verification email delivery failed.');
    this.name = 'VerificationEmailDeliveryError';
  }
}

/**
 * Determines whether a Prisma unique-constraint error concerns the email field.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
function isEmailUniqueConflict(error) {
  if (
    error === null ||
    typeof error !== 'object' ||
    !('code' in error) ||
    error.code !== 'P2002' ||
    !('meta' in error) ||
    error.meta === null ||
    typeof error.meta !== 'object'
  ) {
    return false;
  }

  const metadata = error.meta;
  const target = 'target' in metadata ? metadata.target : undefined;

  // Support Prisma metadata formats that expose the unique target directly.
  if (Array.isArray(target)) {
    if (
      target.some((field) => typeof field === 'string' && field.toLowerCase().includes('email'))
    ) {
      return true;
    }
  } else if (typeof target === 'string' && target.toLowerCase().includes('email')) {
    return true;
  }

  // Prisma 7.10 PostgreSQL adapter reports the named constraint here.
  // Match the exact User email constraint; do not hide other P2002 failures.
  const modelName = 'modelName' in metadata ? metadata.modelName : undefined;
  const driverAdapterError =
    'driverAdapterError' in metadata ? metadata.driverAdapterError : undefined;

  if (
    modelName !== 'User' ||
    driverAdapterError === null ||
    typeof driverAdapterError !== 'object' ||
    !('cause' in driverAdapterError)
  ) {
    return false;
  }

  const cause = driverAdapterError.cause;

  if (cause === null || typeof cause !== 'object' || !('constraint' in cause)) {
    return false;
  }

  const constraint = cause.constraint;

  return (
    constraint !== null &&
    typeof constraint === 'object' &&
    'index' in constraint &&
    constraint.index === 'users_email_key'
  );
}

/**
 * Creates an Individual account and requests email verification.
 *
 * Prisma nested writes commit the user, credential, role and verification
 * record atomically. The raw verification token is delivered only in memory
 * and is never persisted.
 *
 * The caller must supply a verification expiry policy and an email-delivery
 * adapter. No default expiry duration or email provider is assumed.
 *
 * If delivery fails after the database commit, the account remains PENDING.
 * The caller must handle VerificationEmailDeliveryError without exposing
 * account-existence information to the requester.
 *
 * @param {{
 *   database: {
 *     user: {
 *       create: (args: {
 *         data: {
 *           email: string,
 *           status: 'PENDING',
 *           credential: {
 *             create: {
 *               passwordHash: string,
 *               passwordChangedAt: Date
 *             }
 *           },
 *           roles: {
 *             create: {
 *               role: 'INDIVIDUAL'
 *             }
 *           },
 *           emailVerifications: {
 *             create: {
 *               tokenHash: string,
 *               expiresAt: Date
 *             }
 *           }
 *         },
 *         select: {
 *           id: true,
 *           email: true
 *         }
 *       }) => Promise<{ id: string, email: string }>
 *     }
 *   },
 *   email: string,
 *   password: unknown,
 *   verificationExpiresAt: Date,
 *   deliverVerificationEmail: (message: {
 *     to: string,
 *     verificationToken: string,
 *     expiresAt: Date
 *   }) => Promise<void>,
 *   now?: () => Date
 * }} options
 * @returns {Promise<{ accepted: true }>}
 */
export async function registerIndividual({
  database,
  email,
  password,
  verificationExpiresAt,
  deliverVerificationEmail,
  now = () => new Date(),
}) {
  if (!database?.user || typeof database.user.create !== 'function') {
    throw new TypeError('A Prisma-compatible database client is required.');
  }

  if (
    typeof email !== 'string' ||
    email.length === 0 ||
    email.length > 320 ||
    email !== email.trim().toLowerCase()
  ) {
    throw new TypeError('A normalized email address is required.');
  }

  if (!(verificationExpiresAt instanceof Date) || Number.isNaN(verificationExpiresAt.getTime())) {
    throw new TypeError('A valid verification expiry date is required.');
  }

  if (typeof deliverVerificationEmail !== 'function') {
    throw new TypeError('An email-delivery function is required.');
  }

  if (typeof now !== 'function') {
    throw new TypeError('The clock must be a function.');
  }

  const issuedAt = now();

  if (!(issuedAt instanceof Date) || Number.isNaN(issuedAt.getTime())) {
    throw new TypeError('The clock must return a valid Date.');
  }

  if (verificationExpiresAt.getTime() <= issuedAt.getTime()) {
    throw new RangeError('Verification expiry must be in the future.');
  }

  const passwordHash = await hashPassword(password);

  const verificationToken = randomBytes(32).toString('base64url');

  const tokenHash = createHash('sha256').update(verificationToken, 'utf8').digest('hex');

  let user;

  try {
    user = await database.user.create({
      data: {
        email,
        status: 'PENDING',

        credential: {
          create: {
            passwordHash,
            passwordChangedAt: issuedAt,
          },
        },

        roles: {
          create: {
            role: 'INDIVIDUAL',
          },
        },

        emailVerifications: {
          create: {
            tokenHash,
            expiresAt: verificationExpiresAt,
          },
        },
      },

      select: {
        id: true,
        email: true,
      },
    });
  } catch (error) {
    if (isEmailUniqueConflict(error)) {
      // Keep the response indistinguishable from a successful registration.
      return { accepted: true };
    }

    throw error;
  }

  try {
    await deliverVerificationEmail({
      to: user.email,
      verificationToken,
      expiresAt: verificationExpiresAt,
    });
  } catch {
    // Do not attach provider errors that could contain sensitive message data.
    throw new VerificationEmailDeliveryError();
  }

  return { accepted: true };
}
