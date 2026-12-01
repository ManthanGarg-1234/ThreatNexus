import { createHash } from 'node:crypto';

import { ApplicationError, ERROR_CODES } from '@threatnexus/contracts/errors';

/**
 * Authenticates a caller by the hashed value of an existing UserSession bearer token.
 *
 * @param {{ database?: import('@threatnexus/database').PrismaClientInstance, now?: () => Date }} [options]
 * @returns {import('express').RequestHandler}
 */
export function requireSession({ database, now = () => new Date() } = {}) {
  return async (req, res, next) => {
    try {
      if (!database?.userSession || typeof database.userSession.findFirst !== 'function') {
        throw new ApplicationError(
          ERROR_CODES.DEPENDENCY_UNAVAILABLE,
          'The authentication service is temporarily unavailable.',
        );
      }

      const authorization = req.get('authorization');
      const match =
        typeof authorization === 'string'
          ? /^Bearer ([A-Za-z0-9_-]{43})$/.exec(authorization)
          : null;

      if (!match) {
        throw new ApplicationError(
          ERROR_CODES.UNAUTHENTICATED,
          'A valid bearer session is required.',
        );
      }

      const sessionTokenHash = createHash('sha256').update(match[1], 'utf8').digest('hex');
      const issuedAt = now();

      if (!(issuedAt instanceof Date) || Number.isNaN(issuedAt.getTime())) {
        throw new TypeError('The authentication clock must return a valid Date.');
      }

      const session = await database.userSession.findFirst({
        where: {
          sessionTokenHash,
          revokedAt: null,
          expiresAt: { gt: issuedAt },
          user: {
            status: 'ACTIVE',
          },
        },
        select: {
          userId: true,
          user: {
            select: {
              id: true,
              status: true,
            },
          },
        },
      });

      if (!session || session.user.status !== 'ACTIVE') {
        throw new ApplicationError(
          ERROR_CODES.UNAUTHENTICATED,
          'The bearer session is invalid or has expired.',
        );
      }

      res.locals.userId = session.userId;
      next();
    } catch (error) {
      next(error);
    }
  };
}
