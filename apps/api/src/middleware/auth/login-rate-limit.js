import { ApplicationError, ERROR_CODES } from '@threatnexus/contracts/errors';

const MAX_TRACKED_CLIENTS = 10_000;

/**
 * Limits login attempts per client IP for this API process.
 *
 * @param {{ maxRequests?: number, windowMs?: number, now?: () => number }} [options]
 * @returns {import('express').RequestHandler}
 */
export function createLoginRateLimiter({
  maxRequests = 5,
  windowMs = 15 * 60 * 1000,
  now = Date.now,
} = {}) {
  const clients = new Map();

  return (req, res, next) => {
    const currentTime = now();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    let client = clients.get(clientIp);

    if (!client && clients.size >= MAX_TRACKED_CLIENTS) {
      for (const [ip, entry] of clients) {
        if (entry.resetAt <= currentTime) clients.delete(ip);
      }
    }

    if (!client) {
      if (clients.size >= MAX_TRACKED_CLIENTS) {
        res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
        next(
          new ApplicationError(
            ERROR_CODES.RATE_LIMIT_EXCEEDED,
            'Too many login attempts. Please try again later.',
          ),
        );
        return;
      }
      client = { count: 0, resetAt: currentTime + windowMs };
      clients.set(clientIp, client);
    } else if (client.resetAt <= currentTime) {
      client.count = 0;
      client.resetAt = currentTime + windowMs;
    }

    if (client.count >= maxRequests) {
      res.setHeader(
        'Retry-After',
        String(Math.max(1, Math.ceil((client.resetAt - currentTime) / 1000))),
      );
      next(
        new ApplicationError(
          ERROR_CODES.RATE_LIMIT_EXCEEDED,
          'Too many login attempts. Please try again later.',
        ),
      );
      return;
    }

    client.count += 1;
    next();
  };
}
