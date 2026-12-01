import { config } from '@threatnexus/config';
import { checkDatabaseConnection, createDatabaseClient } from '@threatnexus/database';

import { createWorkerRuntime } from './runtime.js';
import { jobHandlers } from './consumers.js';

const logger = console;
const shutdownTimeoutMs = 30_000;

async function main() {
  const database = createDatabaseClient({
    connectionString: config.database.url,
    poolOptions: {
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    },
  });

  let runtime;

  try {
    runtime = createWorkerRuntime({
      database,
      redisUrl: config.redis.url,
      queueName: 'threatnexus-events',
      handlers: jobHandlers,
    });

    await database.$connect();
    await checkDatabaseConnection(database);
    await runtime.start();
  } catch (error) {
    await runtime?.forceClose();
    await database.$disconnect();
    throw error;
  }

  /** @type {Promise<void> | undefined} */
  let shutdownPromise;

  /** @param {string} signal */
  const shutdown = (signal) => {
    if (shutdownPromise) {
      return shutdownPromise;
    }

    logger.info(`Received ${signal}. Stopping worker and outbox dispatcher.`);

    const deadline = setTimeout(() => {
      logger.error(`Worker shutdown exceeded ${shutdownTimeoutMs}ms; forcing termination.`);
      void runtime
        .forceClose()
        .catch((error) => logger.error('Forced worker shutdown failed:', error))
        .finally(() => process.exit(1));
    }, shutdownTimeoutMs);

    shutdownPromise = (async () => {
      try {
        await runtime.stop();
        await database.$disconnect();
        logger.info('Worker and database connections closed.');
      } catch (error) {
        logger.error('Worker shutdown failed:', error);
        process.exitCode = 1;
      } finally {
        clearTimeout(deadline);
      }
    })();

    return shutdownPromise;
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error) => {
  logger.error('Worker startup failed:', error);
  process.exitCode = 1;
});
