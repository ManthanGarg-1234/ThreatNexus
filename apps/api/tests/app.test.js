import { describe, expect, it } from 'vitest';
import request from 'supertest';

import { createApp } from '../src/app.js';

const FRONTEND_ORIGIN = 'http://localhost:5173';

const app = createApp({
  environment: 'test',
  allowedOrigin: FRONTEND_ORIGIN,
  checkDatabase: async () => true,
  checkRedis: async () => true,
});

describe('API application', () => {
  it('returns the versioned API response envelope', async () => {
    const response = await request(app).get('/api/v1').expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.version).toBe('v1');
    expect(response.body.meta.requestId).toBe(response.headers['x-request-id']);
  });

  it('generates its own request ID instead of trusting an incoming ID', async () => {
    const response = await request(app)
      .get('/api/v1')
      .set('X-Request-ID', 'untrusted-client-value')
      .expect(200);

    expect(response.headers['x-request-id']).not.toBe('untrusted-client-value');

    expect(response.headers['x-request-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it('sets standard security headers', async () => {
    const response = await request(app).get('/api/v1').expect(200);

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBeDefined();
  });

  it('allows the configured frontend origin with credentials', async () => {
    const response = await request(app).get('/api/v1').set('Origin', FRONTEND_ORIGIN).expect(200);

    expect(response.headers['access-control-allow-origin']).toBe(FRONTEND_ORIGIN);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('does not reflect an unapproved origin', async () => {
    const response = await request(app)
      .get('/api/v1')
      .set('Origin', 'https://unapproved.example')
      .expect(200);

    expect(response.headers['access-control-allow-origin']).not.toBe('https://unapproved.example');
  });

  it('returns a standard 404 error envelope for unknown routes', async () => {
    const response = await request(app).get('/api/v1/unknown-resource').expect(404);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('RESOURCE_NOT_FOUND');
    expect(response.body.meta.requestId).toBe(response.headers['x-request-id']);
  });

  it('returns a standard validation error for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/v1')
      .set('Content-Type', 'application/json')
      .send('{"invalid":')
      .expect(400);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects JSON request bodies larger than 1 MB', async () => {
    const response = await request(app)
      .post('/api/v1')
      .send({
        value: 'x'.repeat(1024 * 1024),
      })
      .expect(413);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('returns a successful liveness response independently of database state', async () => {
    const unavailableApp = createApp({
      environment: 'test',
      allowedOrigin: FRONTEND_ORIGIN,
      checkDatabase: async () => {
        throw new Error('Database unavailable');
      },
    });

    const response = await request(unavailableApp).get('/health/live').expect(200);

    expect(response.body.status).toBe('alive');
    expect(response.headers['x-request-id']).toBeDefined();
  });

  it('returns a successful readiness response when PostgreSQL is healthy', async () => {
    const response = await request(app).get('/health/ready').expect(200);

    expect(response.body.status).toBe('ready');
    expect(response.body.checks.application).toBe('healthy');
    expect(response.body.checks.database).toBe('healthy');
    expect(response.body.checks.redis).toBe('healthy');
    expect(response.headers['x-request-id']).toBeDefined();
  });

  it('returns 503 readiness when PostgreSQL is unavailable', async () => {
    const unavailableApp = createApp({
      environment: 'test',
      allowedOrigin: FRONTEND_ORIGIN,
      checkDatabase: async () => {
        throw new Error('Private database failure detail');
      },
      checkRedis: async () => true,
    });

    const response = await request(unavailableApp).get('/health/ready').expect(503);

    expect(response.body.status).toBe('not_ready');
    expect(response.body.checks.application).toBe('healthy');
    expect(response.body.checks.database).toBe('unhealthy');
    expect(response.body.checks.redis).toBe('healthy');
    expect(JSON.stringify(response.body)).not.toContain('Private database failure detail');
  });
});

describe('API infrastructure readiness', () => {
  it('returns 503 when Redis is unavailable but PostgreSQL is healthy', async () => {
    const redisUnavailableApp = createApp({
      environment: 'test',
      allowedOrigin: FRONTEND_ORIGIN,
      checkDatabase: async () => true,
      checkRedis: async () => false,
    });

    const response = await request(redisUnavailableApp).get('/health/ready').expect(503);

    expect(response.body.status).toBe('not_ready');
    expect(response.body.checks.database).toBe('healthy');
    expect(response.body.checks.redis).toBe('unhealthy');
  });

  it('returns 503 when the Redis health check throws', async () => {
    const redisErrorApp = createApp({
      environment: 'test',
      allowedOrigin: FRONTEND_ORIGIN,
      checkDatabase: async () => true,
      checkRedis: async () => {
        throw new Error('Private Redis failure detail');
      },
    });

    const response = await request(redisErrorApp).get('/health/ready').expect(503);

    expect(response.body.checks.redis).toBe('unhealthy');
    expect(JSON.stringify(response.body)).not.toContain('Private Redis failure detail');
  });
});
