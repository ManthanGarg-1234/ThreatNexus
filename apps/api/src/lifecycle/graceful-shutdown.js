/**
 * Creates an idempotent graceful-shutdown handler for an HTTP server.
 *
 * @param {{
 *   close: (callback: (error?: Error) => void) => void,
 *   closeIdleConnections?: () => void,
 *   closeAllConnections?: () => void
 * }} server
 * @param {{
 *   timeoutMs?: number,
 *   logger?: Pick<Console, 'info' | 'warn' | 'error'>,
 *   onComplete?: (exitCode: number) => void
 * }} [options]
 * @returns {(signal?: string) => Promise<boolean>}
 */
export function createGracefulShutdown(
  server,
  { timeoutMs = 10_000, logger = console, onComplete = () => {} } = {},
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
      logger.info(`Received ${signal}. Starting graceful shutdown.`);

      const forceTimer = setTimeout(() => {
        logger.warn(
          `Graceful shutdown deadline exceeded after ${timeoutMs}ms. Forcing remaining connections closed.`,
        );

        server.closeAllConnections?.();
      }, timeoutMs);

      try {
        server.close((error) => {
          clearTimeout(forceTimer);

          if (error) {
            logger.error('HTTP server shutdown failed:', error);
            onComplete(1);
            resolve(false);
            return;
          }

          logger.info('HTTP server closed successfully.');
          onComplete(0);
          resolve(true);
        });

        server.closeIdleConnections?.();
      } catch (error) {
        clearTimeout(forceTimer);
        logger.error('Unable to initiate HTTP server shutdown:', error);
        onComplete(1);
        resolve(false);
      }
    });

    return shutdownPromise;
  };
}
