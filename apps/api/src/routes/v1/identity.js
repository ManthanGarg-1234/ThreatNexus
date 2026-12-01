import { Router } from 'express';

import { ApplicationError, ERROR_CODES } from '@threatnexus/contracts/errors';
import { createSuccessResponse } from '@threatnexus/contracts/responses';

import { verifyEmail } from '../../modules/identity/verify-email.js';
import { login, AuthenticationError } from '../../modules/identity/login.js';
import { validateRequest } from '../../middleware/validation/validate-request.js';
import { loginSchema } from '@threatnexus/validation';
import { requireSession } from '../../middleware/auth/require-session.js';
import { createLoginRateLimiter } from '../../middleware/auth/login-rate-limit.js';

/**
 * Creates public identity routes.
 *
 * @param {{ database?: import('@threatnexus/database').PrismaClientInstance }} [options]
 */
export function createIdentityRouter({ database } = {}) {
  const router = Router();
  const loginRateLimiter = createLoginRateLimiter();

  router.post('/verify-email', async (req, res, next) => {
    try {
      if (!database) {
        throw new ApplicationError(
          ERROR_CODES.DEPENDENCY_UNAVAILABLE,
          'The identity service is temporarily unavailable.',
        );
      }

      const result = await verifyEmail({
        database,
        token: req.body?.token,
      });
      res.status(200).json(createSuccessResponse(result, res.locals.requestId));
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/login',
    loginRateLimiter,
    validateRequest({ body: loginSchema }),
    async (req, res, next) => {
      try {
        if (!database) {
          throw new ApplicationError(
            ERROR_CODES.DEPENDENCY_UNAVAILABLE,
            'The identity service is temporarily unavailable.',
          );
        }

        const { email, password } = res.locals.validated.body;
        try {
          const result = await login({
            database,
            email,
            password,
            ipAddress: req.ip,
            userAgent: req.get('user-agent'),
          });
          res.status(200).json(
            createSuccessResponse(
              {
                accessToken: result.accessToken,
                expiresAt: result.expiresAt.toISOString(),
              },
              res.locals.requestId,
            ),
          );
        } catch (error) {
          if (error instanceof AuthenticationError) {
            throw new ApplicationError(
              ERROR_CODES.UNAUTHENTICATED,
              'The email or password is invalid.',
            );
          }
          throw error;
        }
      } catch (error) {
        next(error);
      }
    },
  );

  router.post('/logout', requireSession({ database }), async (_req, res, next) => {
    try {
      if (!database) {
        throw new ApplicationError(
          ERROR_CODES.DEPENDENCY_UNAVAILABLE,
          'The identity service is temporarily unavailable.',
        );
      }
      await database.userSession.updateMany({
        where: { id: res.locals.sessionId, userId: res.locals.userId, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'USER_LOGOUT' },
      });
      res.status(200).json(createSuccessResponse({ loggedOut: true }, res.locals.requestId));
    } catch (error) {
      next(error);
    }
  });

  return router;
}
