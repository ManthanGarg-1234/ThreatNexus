import { Router } from 'express';

import { ApplicationError, ERROR_CODES } from '@threatnexus/contracts/errors';
import { createSuccessResponse } from '@threatnexus/contracts/responses';

import { verifyEmail } from '../../modules/identity/verify-email.js';

/**
 * Creates public identity routes.
 *
 * @param {{ database?: import('@threatnexus/database').PrismaClientInstance }} [options]
 */
export function createIdentityRouter({ database } = {}) {
  const router = Router();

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

  return router;
}
