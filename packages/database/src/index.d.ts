export { checkDatabaseConnection, createDatabaseClient } from './client.js';

export type PrismaTransactionClient =
  import('../generated/prisma/client.js').Prisma.TransactionClient;

export type PrismaClientInstance = import('../generated/prisma/client.js').PrismaClient;

export type PrismaJsonObject = import('../generated/prisma/client.js').Prisma.InputJsonObject;
