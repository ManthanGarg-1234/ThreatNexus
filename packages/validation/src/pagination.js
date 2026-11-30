import { z } from 'zod';

/**
 * Validates cursor-based pagination query parameters.
 *
 * The cursor is opaque. It is intentionally not trimmed or transformed.
 * Maximum page-size enforcement belongs to the API/data-access layer.
 */
export const paginationQuerySchema = z.object({
  limit: z
    .string()
    .regex(/^[1-9]\d*$/, 'Limit must be a positive decimal integer.')
    .refine((value) => Number.isSafeInteger(Number(value)), {
      message: 'Limit must be a safe integer.',
    })
    .transform(Number)
    .optional(),

  cursor: z.string().min(1).optional(),
});

/**
 * @typedef {z.infer<typeof paginationQuerySchema>} PaginationQuery
 */
