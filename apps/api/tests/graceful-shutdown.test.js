import { createServer } from 'node:http';

import { describe, expect, it, vi } from 'vitest';

import { createGracefulShutdown } from '../src/lifecycle/graceful-shutdown.js';

describe('graceful shutdown', () => {
  it('closes the HTTP server and handles repeated shutdown requests once', async () => {
    const server = createServer();
    const onComplete = vi.fn();
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen({ port: 0, host: '127.0.0.1' }, () => resolve(undefined));
    });

    const shutdown = createGracefulShutdown(server, {
      timeoutMs: 1000,
      logger,
      onComplete,
    });

    const firstShutdown = shutdown('SIGTERM');
    const secondShutdown = shutdown('SIGINT');

    expect(secondShutdown).toBe(firstShutdown);
    await expect(firstShutdown).resolves.toBe(true);

    expect(server.listening).toBe(false);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(0);
  });

  it('force-closes remaining connections after the shutdown deadline', async () => {
    /** @type {((error?: Error) => void) | undefined} */
    let closeCallback;

    const server = {
      close: vi.fn((/** @type {(error?: Error) => void} */ callback) => {
        closeCallback = callback;
      }),
      closeIdleConnections: vi.fn(),
      closeAllConnections: vi.fn(),
    };

    const onComplete = vi.fn();
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    const shutdown = createGracefulShutdown(server, {
      timeoutMs: 20,
      logger,
      onComplete,
    });

    const shutdownResult = shutdown('SIGTERM');

    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(server.close).toHaveBeenCalledTimes(1);
    expect(server.closeIdleConnections).toHaveBeenCalledTimes(1);
    expect(server.closeAllConnections).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledTimes(1);

    closeCallback?.();

    await expect(shutdownResult).resolves.toBe(true);
    expect(onComplete).toHaveBeenCalledWith(0);
  });

  it('rejects invalid shutdown timeouts', () => {
    const server = {
      close: vi.fn(),
    };

    expect(() =>
      createGracefulShutdown(server, {
        timeoutMs: 0,
      }),
    ).toThrow('Shutdown timeout must be a positive safe integer.');
  });
});
