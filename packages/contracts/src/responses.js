import { ApplicationError, ERROR_CODES, getHttpStatusForErrorCode } from './errors.js';

/**
 * @typedef {Object} PaginationMetadata
 * @property {number} limit
 * @property {boolean} hasMore
 * @property {string|null} nextCursor
 * @property {number|null} total
 */

/**
 * Validates a request identifier.
 *
 * @param {unknown} requestId
 * @returns {string}
 */
function validateRequestId(requestId) {
  if (typeof requestId !== 'string' || requestId.trim().length === 0 || requestId.length > 128) {
    throw new TypeError('A valid request ID is required.');
  }

  return requestId;
}

/**
 * Creates a standard JSON success envelope.
 *
 * @template T
 * @param {T} data
 * @param {string} requestId
 */
export function createSuccessResponse(data, requestId) {
  return {
    success: true,
    data,
    meta: {
      requestId: validateRequestId(requestId),
    },
  };
}

/**
 * Validates pagination metadata.
 *
 * @param {PaginationMetadata} pagination
 * @returns {PaginationMetadata}
 */
function validatePagination(pagination) {
  if (!pagination || typeof pagination !== 'object') {
    throw new TypeError('Pagination metadata is required.');
  }

  const { limit, hasMore, nextCursor, total } = pagination;

  if (!Number.isInteger(limit) || limit < 1) {
    throw new TypeError('Pagination limit must be a positive integer.');
  }

  if (typeof hasMore !== 'boolean') {
    throw new TypeError('Pagination hasMore must be a boolean.');
  }

  if (nextCursor !== null && (typeof nextCursor !== 'string' || nextCursor.length === 0)) {
    throw new TypeError('Pagination nextCursor must be a non-empty string or null.');
  }

  if (total !== null && (!Number.isInteger(total) || total < 0)) {
    throw new TypeError('Pagination total must be a non-negative integer or null.');
  }

  if (hasMore && nextCursor === null) {
    throw new TypeError('A next cursor is required when hasMore is true.');
  }

  return {
    limit,
    hasMore,
    nextCursor,
    total,
  };
}

/**
 * Creates a standard paginated success envelope.
 *
 * @param {unknown} data
 * @param {PaginationMetadata} pagination
 * @param {string} requestId
 */
export function createPaginatedResponse(data, pagination, requestId) {
  if (!Array.isArray(data)) {
    throw new TypeError('Paginated response data must be an array.');
  }

  return {
    success: true,
    data,
    meta: {
      requestId: validateRequestId(requestId),
      pagination: validatePagination(pagination),
    },
  };
}

/**
 * Creates a standard JSON error envelope.
 *
 * @param {unknown} error
 * @param {string} requestId
 */
export function createErrorResponse(error, requestId) {
  if (!(error instanceof ApplicationError)) {
    throw new TypeError('A valid ApplicationError is required.');
  }

  return {
    success: false,
    error: {
      code: error.code,
      message: error.message,
      ...(error.details?.length ? { details: error.details } : {}),
    },
    meta: {
      requestId: validateRequestId(requestId),
    },
  };
}

/**
 * Converts an arbitrary exception into a safe API error response.
 *
 * Unexpected errors never expose their original messages or stack traces.
 *
 * @param {unknown} error
 * @param {string} requestId
 */
export function serializeError(error, requestId) {
  const safeError =
    error instanceof ApplicationError
      ? error
      : new ApplicationError(
          ERROR_CODES.INTERNAL_SERVER_ERROR,
          'An unexpected internal error occurred.',
        );

  return {
    statusCode: getHttpStatusForErrorCode(safeError.code),
    body: createErrorResponse(safeError, requestId),
  };
}

/**
 * Creates a standard success response with HTTP status information.
 *
 * HTTP 204 is deliberately excluded because it must not have a body.
 *
 * @template T
 * @param {T} data
 * @param {string} requestId
 * @param {number} [statusCode]
 */
export function serializeSuccess(data, requestId, statusCode = 200) {
  if (![200, 201, 202].includes(statusCode)) {
    throw new TypeError('Unsupported success status code.');
  }

  return {
    statusCode,
    body: createSuccessResponse(data, requestId),
  };
}
