import { randomBytes, createHash } from 'node:crypto';

import { verifyPassword } from './password.js';

const INACTIVITY_MS = 7 * 24 * 60 * 60 * 1000;
const ABSOLUTE_MS = 30 * 24 * 60 * 60 * 1000;

export class AuthenticationError extends Error {
  constructor() {
    super('The email or password is invalid.');
    this.name = 'AuthenticationError';
  }
}

/**
 * Authenticates an active account and creates a 43-character bearer session.
 *
 * @param {{
 *   database: import('@threatnexus/database').PrismaClientInstance,
 *   email: string,
 *   password: unknown,
 *   ipAddress?: string,
 *   userAgent?: string,
 *   now?: () => Date
 * }} options
 */
export async function login({
  database,
  email,
  password,
  ipAddress,
  userAgent,
  now = () => new Date(),
}) {
  if (typeof database?.$transaction !== 'function') {
    throw new TypeError('A transaction-capable database client is required.');
  }

  if (
    typeof email !== 'string' ||
    email.length === 0 ||
    email.length > 320 ||
    email !== email.trim().toLowerCase()
  ) {
    throw new TypeError('A normalized email address is required.');
  }

  const issuedAt = now();
  if (!(issuedAt instanceof Date) || Number.isNaN(issuedAt.getTime())) {
    throw new TypeError('The clock must return a valid Date.');
  }

  return database.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { email },
      select: {
        id: true,
        status: true,
        credential: { select: { passwordHash: true } },
      },
    });

    if (!user || user.status !== 'ACTIVE' || !user.credential) {
      throw new AuthenticationError();
    }

    const valid = await verifyPassword(password, user.credential.passwordHash);
    if (!valid) {
      throw new AuthenticationError();
    }

    const plaintextToken = randomBytes(32).toString('base64url');
    if (plaintextToken.length !== 43) {
      throw new Error('Failed to generate a valid bearer session token.');
    }

    const sessionTokenHash = createHash('sha256').update(plaintextToken, 'utf8').digest('hex');
    const expiresAt = new Date(issuedAt.getTime() + INACTIVITY_MS);
    const absoluteExpiresAt = new Date(issuedAt.getTime() + ABSOLUTE_MS);

    await tx.userSession.create({
      data: {
        userId: user.id,
        sessionTokenHash,
        createdAt: issuedAt,
        expiresAt,
        absoluteExpiresAt,
        lastSeenAt: issuedAt,
        ipAddress: typeof ipAddress === 'string' ? ipAddress.slice(0, 64) : null,
        userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 512) : null,
      },
    });

    return {
      accessToken: plaintextToken,
      expiresAt,
      absoluteExpiresAt,
    };
  });
}
