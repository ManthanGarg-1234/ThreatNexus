import { describe, expect, it } from 'vitest';

import { registrationSchema } from '../src/registration.js';

describe('Individual registration validation', () => {
  it('accepts a valid registration payload', () => {
    const result = registrationSchema.parse({
      email: 'person@example.com',
      password: 'Password-With-Surrounding-Spaces!',
    });

    expect(result.email).toBe('person@example.com');
    expect(result.password).toBe('Password-With-Surrounding-Spaces!');
  });

  it('trims and lowercases the email address', () => {
    const result = registrationSchema.parse({
      email: '  Person@Example.COM  ',
      password: 'Password-123!',
    });

    expect(result.email).toBe('person@example.com');
  });

  it('preserves password whitespace exactly', () => {
    const password = '  Password-With-Surrounding-Spaces  ';

    const result = registrationSchema.parse({
      email: 'person@example.com',
      password,
    });

    expect(result.password).toBe(password);
  });

  it('rejects a missing email address', () => {
    expect(
      registrationSchema.safeParse({
        password: 'Password-123!',
      }).success,
    ).toBe(false);
  });

  it('rejects an invalid email address', () => {
    expect(
      registrationSchema.safeParse({
        email: 'not-an-email',
        password: 'Password-123!',
      }).success,
    ).toBe(false);
  });

  it('rejects an email address exceeding the maximum length', () => {
    const email = `${'a'.repeat(309)}@example.com`;

    expect(
      registrationSchema.safeParse({
        email,
        password: 'Password-123!',
      }).success,
    ).toBe(false);
  });

  it('rejects an empty password', () => {
    expect(
      registrationSchema.safeParse({
        email: 'person@example.com',
        password: '',
      }).success,
    ).toBe(false);
  });

  it('rejects a password exceeding the maximum UTF-8 byte length', () => {
    const password = 'x'.repeat(1025);

    expect(
      registrationSchema.safeParse({
        email: 'person@example.com',
        password,
      }).success,
    ).toBe(false);
  });

  it('measures password length in UTF-8 bytes rather than characters', () => {
    const password = '€'.repeat(342);

    expect(new TextEncoder().encode(password).length).toBe(1026);

    expect(
      registrationSchema.safeParse({
        email: 'person@example.com',
        password,
      }).success,
    ).toBe(false);
  });

  it('rejects unexpected registration fields', () => {
    expect(
      registrationSchema.safeParse({
        email: 'person@example.com',
        password: 'Password-123!',
        role: 'ADMIN',
      }).success,
    ).toBe(false);
  });
});
