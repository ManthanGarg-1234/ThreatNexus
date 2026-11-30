import { createServer } from 'node:http';

import { config } from '@threatnexus/config';
import { createApp } from './app.js';
import { createGracefulShutdown } from './lifecycle/graceful-shutdown.js';

const app = createApp({
  environment: config.environment,
  allowedOrigin: config.app.url,
});

const server = createServer(app);

const shutdown = createGracefulShutdown(server, {
  timeoutMs: 10_000,
  onComplete(exitCode) {
    process.exitCode = exitCode;
  },
});

// Register signal handlers once. Shutdown itself is idempotent.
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
