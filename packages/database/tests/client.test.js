import { describe, expect, it, vi } from 'vitest';

import { checkDatabaseConnection, createDatabaseClient } from '../src/index.js';

describe('database client', () => {
  it('rejects an empty connection string', () => {
    expect(() => createDatabaseClient({ connectionString: '' })).toThrow(
      'A PostgreSQL connection string is required.',
    );
  });

  it('creates a Prisma Client without opening a connection immediately', async () => {
    const client = createDatabaseClient({
      connectionString: 'postgresql://test:test@127.0.0.1:5433/test',
    });

    expect(client).toBeDefined();
    expect(typeof client.$connect).toBe('function');
    expect(typeof client.$disconnect).toBe('function');

    await client.$disconnect();
  });

  it('returns true when the database connectivity query succeeds', async () => {
    const client = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    };

    await expect(checkDatabaseConnection(client)).resolves.toBe(true);
    expect(client.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('propagates database connectivity failures', async () => {
    const client = {
      $queryRaw: vi.fn().mockRejectedValue(new Error('Database unavailable')),
    };

    await expect(checkDatabaseConnection(client)).rejects.toThrow('Database unavailable');
  });
});
