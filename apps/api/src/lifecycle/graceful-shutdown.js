/**
 * Creates an idempotent graceful-shutdown handler for an HTTP server
 * and its dependent resources.
 *
 * @param {{
 *   close: (callback: (error?: Error) => void) => void,
 *   closeIdleConnections?: () => void,
 *   closeAllConnections?: () => void
 * }} server
 * @param {{
 *   timeoutMs?: number,
 *   logger?: Pick<Console, 'info' | 'warn' | 'error'>,
 *   onComplete?: (exitCode: number) => void,
 *   onTimeout?: () => void,
 *   closeResources?: () => Promise<void>
 * }} [options]
 * @returns {(signal?: string) => Promise<boolean>}
 */
export function createGracefulShutdown(
  server,
  {
    timeoutMs = 10_000,
    logger = console,
    onComplete = () => {},
    onTimeout = () => {},
    closeResources = async () => {},
  } = {},
) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) {
    throw new TypeError('Shutdown timeout must be a positive safe integer.');
  }

  /** @type {Promise<boolean> | undefined} */
  let shutdownPromise;

  return function shutdown(signal = 'SIGTERM') {
    if (shutdownPromise) {
      return shutdownPromise;
    }

    shutdownPromise = new Promise((resolve) => {
      let completed = false;

      /** @param {boolean} success */
      const finish = (success) => {
        if (completed) {
          return;
        }

        completed = true;
        clearTimeout(forceTimer);

        const exitCode = success ? 0 : 1;

        try {
          onComplete(exitCode);
        } catch (error) {
          logger.error('Shutdown completion callback failed:', error);
          resolve(false);
          return;
        }

        resolve(success);
      };

      logger.info(`Received ${signal}. Starting graceful shutdown.`);

      const forceTimer = setTimeout(() => {
        logger.warn(
          `Graceful shutdown deadline exceeded after ${timeoutMs}ms. Forcing process termination.`,
        );

        try {
          server.closeAllConnections?.();
        } catch (error) {
          logger.error('Unable to force-close remaining HTTP connections:', error);
        }

        finish(false);

        try {
          onTimeout();
        } catch (error) {
          logger.error('Shutdown timeout callback failed:', error);
        }
      }, timeoutMs);

      try {
        server.close((error) => {
          if (completed) {
            return;
          }

          if (error) {
            logger.error('HTTP server shutdown failed:', error);
            finish(false);
            return;
          }

          logger.info('HTTP server closed. Releasing dependent resources.');

          Promise.resolve()
            .then(closeResources)
            .then(() => {
              if (!completed) {
                logger.info('Dependent resources closed successfully.');
                finish(true);
              }
            })
            .catch((resourceError) => {
              logger.error('Dependent resource shutdown failed:', resourceError);
              finish(false);
            });
        });

        server.closeIdleConnections?.();
      } catch (error) {
        logger.error('Unable to initiate HTTP server shutdown:', error);
        finish(false);
      }
    });

    return shutdownPromise;
  };
}
