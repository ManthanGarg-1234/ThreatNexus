/**
 * Stable application error codes.
 *
 * These identifiers are part of the public API contract.
 */
export const ERROR_CODES = Object.freeze({
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  RESOURCE_CONFLICT: 'RESOURCE_CONFLICT',
  INVALID_STATE_TRANSITION: 'INVALID_STATE_TRANSITION',
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  DEPENDENCY_UNAVAILABLE: 'DEPENDENCY_UNAVAILABLE',
  PROCESSING_FAILED: 'PROCESSING_FAILED',
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
});

/**
 * @typedef {typeof ERROR_CODES[keyof typeof ERROR_CODES]} ErrorCode
 */

/**
 * @typedef {Object} ErrorDetail
 * @property {string} field
 * @property {string} code
 * @property {string} message
 */

/**
 * Maps stable application error codes to HTTP status codes.
 *
 * @type {Readonly<Record<ErrorCode, number>>}
 */
export const ERROR_HTTP_STATUS = Object.freeze({
  [ERROR_CODES.VALIDATION_ERROR]: 400,
  [ERROR_CODES.UNAUTHENTICATED]: 401,
  [ERROR_CODES.FORBIDDEN]: 403,
  [ERROR_CODES.RESOURCE_NOT_FOUND]: 404,
  [ERROR_CODES.RESOURCE_CONFLICT]: 409,
  [ERROR_CODES.INVALID_STATE_TRANSITION]: 409,
  [ERROR_CODES.RATE_LIMIT_EXCEEDED]: 429,
  [ERROR_CODES.PAYLOAD_TOO_LARGE]: 413,
  [ERROR_CODES.UNSUPPORTED_MEDIA_TYPE]: 415,
  [ERROR_CODES.DEPENDENCY_UNAVAILABLE]: 503,
  [ERROR_CODES.PROCESSING_FAILED]: 500,
  [ERROR_CODES.INTERNAL_SERVER_ERROR]: 500,
});

/**
 * Returns whether a value is a supported application error code.
 *
 * @param {unknown} code
 * @returns {code is ErrorCode}
 */
export function isErrorCode(code) {
  return (
    typeof code === 'string' && Object.values(ERROR_CODES).some((knownCode) => knownCode === code)
  );
}

/**
 * Returns the HTTP status associated with an error code.
 *
 * @param {string} code
 * @returns {number}
 */
export function getHttpStatusForErrorCode(code) {
  if (!isErrorCode(code)) {
    throw new TypeError(`Unsupported application error code: ${code}`);
  }

  return ERROR_HTTP_STATUS[code];
}

/**
 * @typedef {Object} ApplicationErrorOptions
 * @property {ErrorDetail[]} [details]
 * @property {Error} [cause]
 */

/**
 * Application error with a stable code and safe client-facing message.
 */
export class ApplicationError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {ApplicationErrorOptions} [options]
   */
  constructor(code, message, options = {}) {
    if (!isErrorCode(code)) {
      throw new TypeError(`Unsupported application error code: ${code}`);
    }

    if (typeof message !== 'string' || message.trim().length === 0) {
      throw new TypeError('Application error message must be non-empty.');
    }

    if (options.details !== undefined && !Array.isArray(options.details)) {
      throw new TypeError('Application error details must be an array.');
    }

    if (options.details) {
      for (const detail of options.details) {
        if (
          !detail ||
          typeof detail.field !== 'string' ||
          typeof detail.code !== 'string' ||
          typeof detail.message !== 'string'
        ) {
          throw new TypeError('Invalid application error detail.');
        }
      }
    }

    super(message, options.cause ? { cause: options.cause } : undefined);

    this.name = 'ApplicationError';
    this.code = code;
    this.statusCode = getHttpStatusForErrorCode(code);

    /** @type {ErrorDetail[] | undefined} */
    this.details = options.details?.length
      ? options.details.map((detail) => ({
          field: detail.field,
          code: detail.code,
          message: detail.message,
        }))
      : undefined;
  }
}
