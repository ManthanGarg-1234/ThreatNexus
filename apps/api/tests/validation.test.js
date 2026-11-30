import express from 'express';
import { describe, expect, it } from 'vitest';
import request from 'supertest';

import { paginationQuerySchema } from '@threatnexus/validation/pagination';

import { errorHandler } from '../src/middleware/errors/error-handler.js';
import { requestIdMiddleware } from '../src/middleware/request-id.js';
import { validateRequest } from '../src/middleware/validation/validate-request.js';

function createValidationTestApp() {
  const app = express();

  app.set('env', 'test');

  app.use(requestIdMiddleware);

  app.get(
    '/validate',
    validateRequest({
      query: paginationQuerySchema,
    }),
    (_req, res) => {
      res.status(200).json({
        success: true,
        data: res.locals.validated,
      });
    },
  );

  app.use(errorHandler);

  return app;
}

describe('Request validation middleware', () => {
  const app = createValidationTestApp();

  it('stores successfully parsed query values', async () => {
    const response = await request(app).get('/validate?limit=10&cursor=next-page').expect(200);

    expect(response.body.data.query).toEqual({
      limit: 10,
      cursor: 'next-page',
    });
  });

  it('returns the standard validation error envelope for invalid input', async () => {
    const response = await request(app).get('/validate?limit=0').expect(400);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toBeInstanceOf(Array);
    expect(response.body.meta.requestId).toBe(response.headers['x-request-id']);
  });
});
