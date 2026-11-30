import { createServer } from 'node:http';

import { config } from '@threatnexus/config';
import { checkDatabaseConnection, createDatabaseClient } from '@threatnexus/database';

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

const app = createApp({
  environment: config.environment,
  allowedOrigin: config.app.url,
  checkDatabase: () => checkDatabaseConnection(database),
});

const server = createServer(app);

const shutdown = createGracefulShutdown(server, {
  timeoutMs: 10_000,
  closeResources: () => database.$disconnect(),
  onComplete(exitCode) {
    process.exitCode = exitCode;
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
