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

  it('fails shutdown and force-closes connections when the HTTP server exceeds the deadline', async () => {
    const server = {
      close: vi.fn(),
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

    await expect(shutdownResult).resolves.toBe(false);

    expect(server.close).toHaveBeenCalledTimes(1);
    expect(server.closeIdleConnections).toHaveBeenCalledTimes(1);
    expect(server.closeAllConnections).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete).toHaveBeenCalledWith(1);
  });

  it('invokes the last-resort timeout callback when dependent cleanup hangs', async () => {
    const server = {
      close: vi.fn((callback) => callback()),
      closeIdleConnections: vi.fn(),
      closeAllConnections: vi.fn(),
    };
    const onTimeout = vi.fn();
    const onComplete = vi.fn();

    const shutdown = createGracefulShutdown(server, {
      timeoutMs: 20,
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      closeResources: () => new Promise(() => {}),
      onComplete,
      onTimeout,
    });

    await expect(shutdown('SIGTERM')).resolves.toBe(false);

    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete).toHaveBeenCalledWith(1);
    expect(onTimeout).toHaveBeenCalledOnce();
  });

  it('does not invoke the timeout callback after a successful shutdown', async () => {
    const server = {
      close: vi.fn((callback) => callback()),
      closeIdleConnections: vi.fn(),
    };
    const onTimeout = vi.fn();

    const shutdown = createGracefulShutdown(server, {
      timeoutMs: 1000,
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      onTimeout,
    });

    await expect(shutdown('SIGTERM')).resolves.toBe(true);
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it('enforces the shutdown deadline when dependent resource cleanup hangs', async () => {
    const server = {
      close: vi.fn((callback) => callback()),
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
      closeResources: () => new Promise(() => {}),
    });

    await expect(shutdown('SIGTERM')).resolves.toBe(false);

    expect(server.closeAllConnections).toHaveBeenCalledOnce();
    expect(logger.warn).toHaveBeenCalledOnce();
    expect(onComplete).toHaveBeenCalledWith(1);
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

  it('closes dependent resources after the HTTP server closes', async () => {
    /** @type {string[]} */
    const order = [];
    const server = {
      close: vi.fn((callback) => {
        order.push('http');
        callback();
      }),
      closeIdleConnections: vi.fn(),
    };

    const closeResources = vi.fn(async () => {
      order.push('resources');
    });
    const onComplete = vi.fn();

    const shutdown = createGracefulShutdown(server, {
      timeoutMs: 1000,
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      closeResources,
      onComplete,
    });

    await expect(shutdown('SIGTERM')).resolves.toBe(true);

    expect(order).toEqual(['http', 'resources']);
    expect(closeResources).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(0);
  });

  it('reports failure when dependent resource cleanup fails', async () => {
    const server = {
      close: vi.fn((callback) => callback()),
      closeIdleConnections: vi.fn(),
    };
    const onComplete = vi.fn();

    const shutdown = createGracefulShutdown(server, {
      timeoutMs: 1000,
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      closeResources: async () => {
        throw new Error('Database disconnect failed');
      },
      onComplete,
    });

    await expect(shutdown('SIGTERM')).resolves.toBe(false);
    expect(onComplete).toHaveBeenCalledWith(1);
  });
});
