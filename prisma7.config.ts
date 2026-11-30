import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { defineConfig, env } from 'prisma/config';

loadEnv({
  path: fileURLToPath(new URL('./.env', import.meta.url)),
  override: false,
});

export default defineConfig({
  schema: 'packages/database/prisma/schema.prisma',
  migrations: {
    path: 'packages/database/prisma/migrations',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
