import { ApplicationError, ERROR_CODES } from '@threatnexus/contracts/errors';

/**
 * @typedef {{
 *   safeParse: (input: unknown) =>
 *     | { success: true, data: unknown }
 *     | {
 *         success: false,
 *         error: {
 *           issues: Array<{
 *             path: PropertyKey[],
 *             code: string,
 *             message: string
 *           }>
 *         }
 *       }
 * }} ValidationSchema
 */

/**
 * @typedef {{
 *   body?: ValidationSchema,
 *   params?: ValidationSchema,
 *   query?: ValidationSchema
 * }} RequestSchemas
 */

/**
 * Validates selected request sections using shared Zod-compatible schemas.
 *
 * Validated values are stored in res.locals.validated.
 * The original Express request properties are not overwritten.
 *
 * @param {RequestSchemas} schemas
 * @returns {import('express').RequestHandler}
 */
export function validateRequest(schemas) {
  return (req, res, next) => {
    /** @type {Record<string, unknown>} */
    const validated = {};

    /** @type {Array<'body' | 'params' | 'query'>} */
    const sections = ['body', 'params', 'query'];

    for (const section of sections) {
      const schema = schemas[section];

      if (!schema) {
        continue;
      }

      const result = schema.safeParse(req[section]);

      if (!result.success) {
        const details = result.error.issues.map((issue) => ({
          field: issue.path.map(String).join('.') || section,
          code: issue.code,
          message: issue.message,
        }));

        next(
          new ApplicationError(ERROR_CODES.VALIDATION_ERROR, 'Request validation failed.', {
            details,
          }),
        );

        return;
      }

      validated[section] = result.data;
    }

    res.locals.validated = validated;
    next();
  };
}
