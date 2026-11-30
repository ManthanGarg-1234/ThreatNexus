import { createServer } from 'node:http';

import { config } from '@threatnexus/config';
import { createApp } from './app.js';

const app = createApp({
  environment: config.environment,
  allowedOrigin: config.app.url,
});

const server = createServer(app);

server.on('error', (error) => {
  console.error('API server failed to start:', error);
  process.exitCode = 1;
});

server.listen(config.api.port, () => {
  console.info(`${config.app.name} API listening on port ${config.api.port}`);
});
