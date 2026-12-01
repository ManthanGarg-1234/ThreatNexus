import { z } from 'zod';

const MAX_URL_LENGTH = 2048;

/**
 * Validates a URL submitted for analysis.
 *
 * This schema validates the submitted URL's syntax and protocol.
 * It does not replace worker-side SSRF, DNS, IP-address or redirect checks.
 */
export const scanSubmissionSchema = z
  .object({
    url: z
      .string()
      .trim()
      .min(1, 'URL is required.')
      .max(MAX_URL_LENGTH, 'URL exceeds the maximum permitted length.')
      .url('A valid absolute URL is required.')
      .superRefine((value, context) => {
        let parsed;

        try {
          parsed = new URL(value);
        } catch {
          context.addIssue({
            code: 'custom',
            message: 'A valid absolute URL is required.',
          });
          return;
        }

        if (!['http:', 'https:'].includes(parsed.protocol)) {
          context.addIssue({
            code: 'custom',
            message: 'Only HTTP and HTTPS URLs are supported.',
          });
        }

        if (parsed.username || parsed.password) {
          context.addIssue({
            code: 'custom',
            message: 'URLs containing embedded credentials are not permitted.',
          });
        }

        if (
          parsed.port &&
          (!/^\d+$/.test(parsed.port) || Number(parsed.port) < 1 || Number(parsed.port) > 65535)
        ) {
          context.addIssue({
            code: 'custom',
            message: 'The URL contains an invalid port.',
          });
        }
      })
      .transform((value) => {
        const parsed = new URL(value);
        parsed.hash = '';
        parsed.hostname = parsed.hostname.toLowerCase();
        const pathname = parsed.pathname === '/' ? '' : parsed.pathname;
        return `${parsed.origin}${pathname}${parsed.search}`;
      }),
  })
  .strict();

export const scanIdSchema = z
  .object({
    scanId: z
      .string()
      .regex(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
        'A valid scan identifier is required.',
      ),
  })
  .strict();

export const scanListQuerySchema = z
  .object({
    limit: z
      .string()
      .regex(/^[1-9]\d*$/, 'Limit must be a positive decimal integer.')
      .refine((value) => Number.isSafeInteger(Number(value)) && Number(value) <= 100, {
        message: 'Limit must be between 1 and 100.',
      })
      .transform(Number)
      .optional(),
    cursor: z
      .string()
      .regex(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
        'Cursor must be a valid scan identifier.',
      )
      .optional(),
    status: z.enum(['PENDING', 'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED']).optional(),
  })
  .strict();

/**
 * @typedef {z.infer<typeof scanSubmissionSchema>} ScanSubmission
 */
