import { createServer } from 'node:http';

import { config } from '@threatnexus/config';
import { checkDatabaseConnection, createDatabaseClient } from '@threatnexus/database';
import { checkRedisConnection, closeRedisClient, createRedisClient } from '@threatnexus/redis';

import { createApp } from './app.js';
import { createGracefulShutdown } from './lifecycle/graceful-shutdown.js';

const database = createDatabaseClient({
  connectionString: config.database.url,
  poolOptions: {
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  },
});

const redis = createRedisClient({
  url: config.redis.url,
});

const app = createApp({
  database,
  environment: config.environment,
  allowedOrigin: config.app.url,
  checkDatabase: () => checkDatabaseConnection(database),
  checkRedis: () => checkRedisConnection(redis),
});

const server = createServer(app);

const shutdown = createGracefulShutdown(server, {
  timeoutMs: 10_000,
  closeResources: async () => {
    await Promise.all([database.$disconnect(), closeRedisClient(redis)]);
  },
  onComplete(exitCode) {
    process.exitCode = exitCode;
  },
  onTimeout() {
    // Last-resort termination: dependent resources may still be holding the event loop open.
    process.exit(1);
  },
});

process.once('SIGINT', () => {
  void shutdown('SIGINT');
});

process.once('SIGTERM', () => {
  void shutdown('SIGTERM');
});

server.on('error', (error) => {
  console.error('API server error:', error);
  process.exitCode = 1;
});

server.listen(config.api.port, () => {
  console.info(`${config.app.name} API listening on port ${config.api.port}`);
});
