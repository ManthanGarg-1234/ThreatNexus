import { describe, expect, it } from 'vitest';

import {
  ApplicationError,
  ERROR_CODES,
  ERROR_HTTP_STATUS,
  createErrorResponse,
  createPaginatedResponse,
  createSuccessResponse,
  getHttpStatusForErrorCode,
  isErrorCode,
  serializeError,
  serializeSuccess,
} from '../src/index.js';

describe('Application error registry', () => {
  it('contains all approved stable error codes', () => {
    expect(Object.keys(ERROR_CODES)).toHaveLength(12);
  });

  it('recognizes supported error codes', () => {
    expect(isErrorCode(ERROR_CODES.VALIDATION_ERROR)).toBe(true);
    expect(isErrorCode('UNKNOWN_ERROR')).toBe(false);
  });

  it('maps error codes to their approved HTTP statuses', () => {
    expect(ERROR_HTTP_STATUS.VALIDATION_ERROR).toBe(400);
    expect(ERROR_HTTP_STATUS.UNAUTHENTICATED).toBe(401);
    expect(ERROR_HTTP_STATUS.FORBIDDEN).toBe(403);
    expect(ERROR_HTTP_STATUS.RESOURCE_NOT_FOUND).toBe(404);
    expect(ERROR_HTTP_STATUS.RESOURCE_CONFLICT).toBe(409);
    expect(ERROR_HTTP_STATUS.INVALID_STATE_TRANSITION).toBe(409);
    expect(ERROR_HTTP_STATUS.RATE_LIMIT_EXCEEDED).toBe(429);
    expect(ERROR_HTTP_STATUS.PAYLOAD_TOO_LARGE).toBe(413);
    expect(ERROR_HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE).toBe(415);
    expect(ERROR_HTTP_STATUS.DEPENDENCY_UNAVAILABLE).toBe(503);
    expect(ERROR_HTTP_STATUS.PROCESSING_FAILED).toBe(500);
    expect(ERROR_HTTP_STATUS.INTERNAL_SERVER_ERROR).toBe(500);
  });

  it('rejects unknown error codes', () => {
    expect(() => getHttpStatusForErrorCode('UNKNOWN_ERROR')).toThrow(
      'Unsupported application error code',
    );
  });

  it('rejects invalid application errors', () => {
    expect(() => new ApplicationError('UNKNOWN_ERROR', 'Invalid error')).toThrow();

    expect(() => new ApplicationError(ERROR_CODES.VALIDATION_ERROR, '')).toThrow();
  });
});

describe('Success response contracts', () => {
  it('creates the standard success envelope', () => {
    const result = createSuccessResponse({ id: 'resource-1' }, 'request-123');

    expect(result).toEqual({
      success: true,
      data: { id: 'resource-1' },
      meta: {
        requestId: 'request-123',
      },
    });
  });

  it('creates the standard paginated envelope', () => {
    const result = createPaginatedResponse(
      [{ id: 'scan-1', status: 'COMPLETED' }],
      {
        limit: 20,
        hasMore: true,
        nextCursor: 'opaque-cursor',
        total: null,
      },
      'request-123',
    );

    expect(result.meta.pagination).toEqual({
      limit: 20,
      hasMore: true,
      nextCursor: 'opaque-cursor',
      total: null,
    });

    expect(result.meta.requestId).toBe('request-123');
  });

  it('supports a nullable total and cursor', () => {
    const result = createPaginatedResponse(
      [],
      {
        limit: 20,
        hasMore: false,
        nextCursor: null,
        total: null,
      },
      'request-123',
    );

    expect(result.meta.pagination.total).toBeNull();
    expect(result.meta.pagination.nextCursor).toBeNull();
  });

  it('rejects invalid pagination metadata', () => {
    expect(() =>
      createPaginatedResponse(
        [],
        {
          limit: 0,
          hasMore: false,
          nextCursor: null,
          total: null,
        },
        'request-123',
      ),
    ).toThrow('positive integer');

    expect(() =>
      createPaginatedResponse(
        [],
        {
          limit: 20,
          hasMore: true,
          nextCursor: null,
          total: null,
        },
        'request-123',
      ),
    ).toThrow('next cursor is required');
  });

  it('rejects non-array paginated data', () => {
    expect(() =>
      createPaginatedResponse(
        {},
        {
          limit: 20,
          hasMore: false,
          nextCursor: null,
          total: null,
        },
        'request-123',
      ),
    ).toThrow('must be an array');
  });

  it('rejects invalid request identifiers', () => {
    expect(() => createSuccessResponse({}, '')).toThrow('valid request ID');
  });

  it('serializes supported success statuses', () => {
    expect(serializeSuccess({}, 'request-123', 201).statusCode).toBe(201);
    expect(serializeSuccess({}, 'request-123', 202).statusCode).toBe(202);
    expect(() => serializeSuccess({}, 'request-123', 204)).toThrow();
  });
});

describe('Error response contracts', () => {
  it('creates the standard error envelope', () => {
    const error = new ApplicationError(
      ERROR_CODES.VALIDATION_ERROR,
      'The request contains invalid fields.',
      {
        details: [
          {
            field: 'url',
            code: 'INVALID_FORMAT',
            message: 'A valid URL is required.',
          },
        ],
      },
    );

    expect(createErrorResponse(error, 'request-123')).toEqual({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'The request contains invalid fields.',
        details: [
          {
            field: 'url',
            code: 'INVALID_FORMAT',
            message: 'A valid URL is required.',
          },
        ],
      },
      meta: {
        requestId: 'request-123',
      },
    });
  });

  it('omits details when none are provided', () => {
    const error = new ApplicationError(
      ERROR_CODES.FORBIDDEN,
      'You do not have permission to perform this action.',
    );

    const result = createErrorResponse(error, 'request-123');

    expect(result.error).not.toHaveProperty('details');
  });

  it('maps application errors to their HTTP statuses', () => {
    const error = new ApplicationError(ERROR_CODES.RESOURCE_NOT_FOUND, 'Resource not found.');

    const result = serializeError(error, 'request-123');

    expect(result.statusCode).toBe(404);
    expect(result.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('does not expose unexpected internal error messages', () => {
    const internalError = new Error('Sensitive database connection information');

    const result = serializeError(internalError, 'request-123');

    expect(result.statusCode).toBe(500);
    expect(result.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(result.body.error.message).toBe('An unexpected internal error occurred.');
    expect(JSON.stringify(result.body)).not.toContain('Sensitive database connection information');
  });

  it('rejects non-application errors in the direct error serializer', () => {
    expect(() => createErrorResponse(new Error('Failure'), 'request-123')).toThrow(
      'ApplicationError',
    );
  });
});
