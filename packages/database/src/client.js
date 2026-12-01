import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/runtime/client.js';

/**
 * Creates an independent Prisma Client for an API or worker process.
 *
 * The caller owns the client lifecycle and must call $disconnect()
 * during graceful shutdown.
 *
 * @param {{
 *   connectionString: string,
 *   poolOptions?: {
 *     max?: number,
 *     idleTimeoutMillis?: number,
 *     connectionTimeoutMillis?: number
 *   }
 * }} options
 * @returns {import('../generated/prisma/client.js').PrismaClient}
 */
export function createDatabaseClient({ connectionString, poolOptions = {} }) {
  if (typeof connectionString !== 'string' || connectionString.trim() === '') {
    throw new TypeError('A PostgreSQL connection string is required.');
  }

  const adapter = new PrismaPg({
    connectionString,
    ...poolOptions,
  });

  return /** @type {import('../generated/prisma/client.js').PrismaClient} */ (
    /** @type {unknown} */ (new PrismaClient({ adapter }))
  );
}

/**
 * Performs a lightweight database connectivity check.
 *
 * @param {{ $queryRaw: (query: TemplateStringsArray, ...values: unknown[]) => Promise<unknown> }} client
 * @returns {Promise<boolean>}
 */
export async function checkDatabaseConnection(client) {
  await client.$queryRaw`SELECT 1`;
  return true;
}
