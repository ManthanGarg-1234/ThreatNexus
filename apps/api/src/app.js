import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';

import { requestIdMiddleware } from './middleware/request-id.js';
import { notFoundHandler } from './middleware/errors/not-found.js';
import { errorHandler } from './middleware/errors/error-handler.js';
import v1Router from './routes/v1/index.js';
import healthRouter from './routes/health.js';
/**
 * Normalizes and validates the configured frontend origin.
 *
 * @param {string} value
 * @returns {string}
 */
function normalizeOrigin(value) {
  let parsedUrl;

  try {
    parsedUrl = new URL(value);
  } catch {
    throw new TypeError('A valid frontend origin must be configured.');
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new TypeError('Frontend origin must use HTTP or HTTPS.');
  }

  return parsedUrl.origin;
}

/**
 * Creates an isolated, testable Express application.
 *
 * This function does not load environment configuration, open network
 * listeners, or connect to external infrastructure.
 *
 * @param {{
 *   environment?: 'development' | 'test' | 'production',
 *   allowedOrigin?: string
 * }} [options]
 * @returns {import('express').Express}
 */
export function createApp({
  environment = 'development',
  allowedOrigin = 'http://localhost:5173',
} = {}) {
  const frontendOrigin = normalizeOrigin(allowedOrigin);

  const app = express();

  app.set('env', environment);
  app.disable('x-powered-by');

  // Generate a trusted request ID before request logging.
  app.use(requestIdMiddleware);

  // Log request metadata without recording cookies or authorization headers.
  app.use(
    pinoHttp({
      autoLogging: environment !== 'test',

      customProps: (_req, res) => ({
        requestId: res.getHeader('X-Request-ID'),
      }),

      serializers: {
        req(req) {
          return {
            method: req.method,
            url: req.url,
          };
        },

        res(res) {
          return {
            statusCode: res.statusCode,
          };
        },
      },
    }),
  );

  app.use(helmet());

  app.use(
    cors({
      origin: frontendOrigin,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
      exposedHeaders: ['X-Request-ID'],
      maxAge: 600,
    }),
  );

  // Keep JSON request bodies bounded. File uploads will use a separate,
  // explicitly controlled upload workflow.
  app.use(
    express.json({
      limit: '1mb',
      strict: true,
    }),
  );

  app.use('/health', healthRouter);
  app.use('/api/v1', v1Router);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
