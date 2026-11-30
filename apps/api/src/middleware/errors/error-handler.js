import { ApplicationError, ERROR_CODES } from '@threatnexus/contracts/errors';

import { serializeError } from '@threatnexus/contracts/responses';

/**
 * Safely extracts a parser error type.
 *
 * @param {unknown} error
 * @returns {string | undefined}
 */
function getErrorType(error) {
  if (
    error !== null &&
    typeof error === 'object' &&
    'type' in error &&
    typeof error.type === 'string'
  ) {
    return error.type;
  }

  return undefined;
}

/**
 * Converts known request-parser failures into stable application errors.
 *
 * @param {unknown} error
 * @returns {unknown}
 */
function normalizeRequestError(error) {
  const type = getErrorType(error);

  if (type === 'entity.parse.failed') {
    return new ApplicationError(
      ERROR_CODES.VALIDATION_ERROR,
      'Request body contains invalid JSON.',
    );
  }

  if (type === 'entity.too.large') {
    return new ApplicationError(
      ERROR_CODES.PAYLOAD_TOO_LARGE,
      'Request body exceeds the permitted size.',
    );
  }

  if (type === 'charset.unsupported' || type === 'encoding.unsupported') {
    return new ApplicationError(
      ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
      'Request body uses an unsupported encoding.',
    );
  }

  return error;
}

/**
 * Centralized Express error handler.
 *
 * Unexpected errors are sanitized by the shared response serializer.
 *
 * @type {import('express').ErrorRequestHandler}
 */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  const normalizedError = normalizeRequestError(error);
  const requestId = res.locals.requestId;

  const result = serializeError(normalizedError, requestId);

  if (result.statusCode >= 500 && res.app.get('env') !== 'test') {
    req.log?.error(
      {
        err: error,
        requestId,
      },
      'HTTP request failed',
    );
  }

  res.status(result.statusCode).json(result.body);
}
