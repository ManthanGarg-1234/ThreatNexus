import { config as loadEnvironment } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Load the root-level .env file.
// Existing system environment variables take precedence.
loadEnvironment({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  override: false,
});

/**
 * Converts blank optional environment variables into undefined.
 *
 * @type {import('zod').ZodType<string | undefined>}
 */
const optionalString = z.preprocess(
  /**
   * @param {unknown} value
   * @returns {unknown}
   */
  (value) => {
    if (typeof value === 'string' && value.trim() === '') {
      return undefined;
    }

    return value;
  },
  z.string().trim().min(1).optional(),
);

/**
 * Creates a URL validator restricted to specified protocols.
 *
 * @param {string[]} protocols
 * @returns {import('zod').ZodType<string>}
 */
const absoluteUrl = (protocols) =>
  z
    .string()
    .trim()
    .url()
    .refine((value) => protocols.includes(new URL(value).protocol), {
      message: `URL must use one of these protocols: ${protocols.join(', ')}`,
    });

const environmentSchema = z.object({
  // Application
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

  APP_NAME: z.string().trim().min(1),
  APP_URL: absoluteUrl(['http:', 'https:']),
  API_URL: absoluteUrl(['http:', 'https:']),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),

  // PostgreSQL
  DATABASE_URL: z
    .string()
    .trim()
    .min(1)
    .refine(
      (value) => {
        try {
          const protocol = new URL(value).protocol;

          return protocol === 'postgres:' || protocol === 'postgresql:';
        } catch {
          return false;
        }
      },
      {
        message: 'DATABASE_URL must be a valid PostgreSQL connection URL.',
      },
    ),

  // Redis
  REDIS_URL: z
    .string()
    .trim()
    .min(1)
    .refine(
      (value) => {
        try {
          const protocol = new URL(value).protocol;

          return protocol === 'redis:' || protocol === 'rediss:';
        } catch {
          return false;
        }
      },
      {
        message: 'REDIS_URL must use redis:// or rediss://.',
      },
    ),

  // S3-compatible object storage
  S3_ENDPOINT: absoluteUrl(['http:', 'https:']),
  S3_REGION: z.string().trim().min(1),
  S3_BUCKET: z.string().trim().min(1),
  S3_ACCESS_KEY: z.string().trim().min(1),
  S3_SECRET_KEY: z.string().min(1),

  // AI providers
  AI_PROVIDER: optionalString,
  AI_API_KEY: optionalString,
  AI_MODEL: optionalString,

  // Threat intelligence providers
  VIRUSTOTAL_API_KEY: optionalString,
  URLHAUS_API_KEY: optionalString,
  PHISHTANK_API_KEY: optionalString,
  ABUSEIPDB_API_KEY: optionalString,
  ALIENVAULT_OTX_API_KEY: optionalString,

  // Email
  EMAIL_PROVIDER: optionalString,
  EMAIL_API_KEY: optionalString,
  EMAIL_FROM: optionalString,
});

/**
 * Error raised when application environment configuration is invalid.
 */
export class ConfigurationError extends Error {
  /**
   * @param {import('zod').ZodIssue[]} issues
   */
  constructor(issues) {
    const description = issues
      .map((issue) => {
        const path = issue.path.join('.') || 'environment';

        return `- ${path}: ${issue.message}`;
      })
      .join('\n');

    super(`Invalid application configuration:\n${description}`);

    this.name = 'ConfigurationError';
    this.issues = issues;
  }
}

/**
 * Validates environment variables and returns normalized configuration.
 *
 * @param {NodeJS.ProcessEnv} [environment]
 */
export function loadConfig(environment = process.env) {
  const result = environmentSchema.safeParse(environment);

  if (!result.success) {
    throw new ConfigurationError(result.error.issues);
  }

  const values = result.data;

  return Object.freeze({
    environment: values.NODE_ENV,

    app: Object.freeze({
      name: values.APP_NAME,
      url: values.APP_URL,
    }),

    api: Object.freeze({
      url: values.API_URL,
      port: values.PORT,
    }),

    database: Object.freeze({
      url: values.DATABASE_URL,
    }),

    redis: Object.freeze({
      url: values.REDIS_URL,
    }),

    storage: Object.freeze({
      endpoint: values.S3_ENDPOINT,
      region: values.S3_REGION,
      bucket: values.S3_BUCKET,
      accessKey: values.S3_ACCESS_KEY,
      secretKey: values.S3_SECRET_KEY,
    }),

    ai: Object.freeze({
      provider: values.AI_PROVIDER,
      apiKey: values.AI_API_KEY,
      model: values.AI_MODEL,
    }),

    threatIntelligence: Object.freeze({
      virusTotalApiKey: values.VIRUSTOTAL_API_KEY,
      urlhausApiKey: values.URLHAUS_API_KEY,
      phishTankApiKey: values.PHISHTANK_API_KEY,
      abuseIpDbApiKey: values.ABUSEIPDB_API_KEY,
      alienVaultOtxApiKey: values.ALIENVAULT_OTX_API_KEY,
    }),

    email: Object.freeze({
      provider: values.EMAIL_PROVIDER,
      apiKey: values.EMAIL_API_KEY,
      from: values.EMAIL_FROM,
    }),
  });
}

// Validate configuration immediately when this module is imported.
export const config = loadConfig();
