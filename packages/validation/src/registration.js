import { z } from 'zod';

const MAX_EMAIL_LENGTH = 320;
const MAX_PASSWORD_BYTES = 1024;

/**
 * Validates an Individual registration request.
 *
 * Email addresses are trimmed and lowercased for canonical storage.
 * Passwords are never trimmed or normalized.
 *
 * Password complexity policy is intentionally not invented here.
 * The maximum byte length matches the identity password module.
 */
export const registrationSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, 'Email address is required.')
      .max(MAX_EMAIL_LENGTH, 'Email address exceeds the maximum permitted length.')
      .email('A valid email address is required.')
      .transform((value) => value.toLowerCase()),

    password: z
      .string()
      .min(1, 'Password is required.')
      .refine((value) => new TextEncoder().encode(value).length <= MAX_PASSWORD_BYTES, {
        message: 'Password exceeds the maximum permitted byte length.',
      }),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, 'Email address is required.')
      .max(MAX_EMAIL_LENGTH, 'Email address exceeds the maximum permitted length.')
      .email('A valid email address is required.')
      .transform((value) => value.toLowerCase()),
    password: z
      .string()
      .min(1, 'Password is required.')
      .refine((value) => new TextEncoder().encode(value).length <= MAX_PASSWORD_BYTES, {
        message: 'Password exceeds the maximum permitted byte length.',
      }),
  })
  .strict();

/**
 * @typedef {z.infer<typeof registrationSchema>} RegistrationInput
 */
