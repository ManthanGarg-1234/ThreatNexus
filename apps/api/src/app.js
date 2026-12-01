import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';

import { requestIdMiddleware } from './middleware/request-id.js';
import { notFoundHandler } from './middleware/errors/not-found.js';
import { errorHandler } from './middleware/errors/error-handler.js';
import v1Router from './routes/v1/index.js';
import { createHealthRouter } from './routes/health.js';
import { createIdentityRouter } from './routes/v1/identity.js';
import { createScansRouter } from './routes/v1/scans.js';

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
 * @param {{
 *   environment?: 'development' | 'test' | 'production',
 *   allowedOrigin?: string,
 *   checkDatabase?: () => Promise<boolean>,
 *   checkRedis?: () => Promise<boolean>,
 *   database?: import('@threatnexus/database').PrismaClientInstance
 * }} [options]
 * @returns {import('express').Express}
 */
export function createApp({
  environment = 'development',
  allowedOrigin = 'http://localhost:5173',
  checkDatabase = async () => false,
  checkRedis = async () => false,
  database,
} = {}) {
  const frontendOrigin = normalizeOrigin(allowedOrigin);
  const app = express();

  app.set('env', environment);
  app.disable('x-powered-by');

  app.use(requestIdMiddleware);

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
      allowedHeaders: ['Authorization', 'Content-Type', 'X-CSRF-Token'],
      exposedHeaders: ['X-Request-ID'],
      maxAge: 600,
    }),
  );

  app.use(
    express.json({
      limit: '1mb',
      strict: true,
    }),
  );

  app.use(
    '/health',
    createHealthRouter({
      checkDatabase,
      checkRedis,
    }),
  );

  app.use('/api/v1', v1Router);
  app.use('/api/v1/identity', createIdentityRouter({ database }));
  app.use('/api/v1/scans', createScansRouter({ database }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
