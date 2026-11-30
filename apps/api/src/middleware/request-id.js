import { randomUUID } from 'node:crypto';

/**
 * Assigns a server-generated request ID to every incoming request.
 *
 * Incoming client-supplied IDs are deliberately not trusted.
 *
 * @type {import('express').RequestHandler}
 */
export function requestIdMiddleware(_req, res, next) {
  const requestId = randomUUID();

  res.locals.requestId = requestId;
  res.setHeader('X-Request-ID', requestId);

  return next();
}
