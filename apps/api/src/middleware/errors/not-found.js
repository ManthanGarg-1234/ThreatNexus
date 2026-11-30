import { ApplicationError, ERROR_CODES } from '@threatnexus/contracts/errors';

/**
 * Handles requests that do not match a registered route.
 *
 * @type {import('express').RequestHandler}
 */
export function notFoundHandler(_req, _res, next) {
  return next(
    new ApplicationError(ERROR_CODES.RESOURCE_NOT_FOUND, 'The requested resource was not found.'),
  );
}
