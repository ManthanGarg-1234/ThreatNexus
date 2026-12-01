import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import {
  registerIndividual,
  VerificationEmailDeliveryError,
} from '../../../src/modules/identity/register-individual.js';

function createDependencies() {
  const user = {
    create: vi.fn().mockResolvedValue({
      id: '018e0000-0000-7000-8000-000000000001',
      email: 'person@example.com',
    }),
  };

  const database = { user };
  const deliverVerificationEmail = vi.fn().mockResolvedValue(undefined);

  return {
    database,
    user,
    deliverVerificationEmail,
  };
}

function createInput(overrides = {}) {
  const dependencies = createDependencies();

  return {
    ...dependencies,
    email: 'person@example.com',
    password: 'Strong-Test-Password-123!',
    verificationExpiresAt: new Date('2026-12-02T01:00:00.000Z'),
    now: () => new Date('2026-12-02T00:00:00.000Z'),
    ...overrides,
  };
}

describe('Individual registration service', () => {
  it('creates a pending Individual account and requests verification email', async () => {
    const input = createInput();

    const result = await registerIndividual(input);

    expect(result).toEqual({ accepted: true });
    expect(input.user.create).toHaveBeenCalledTimes(1);

    const createArguments = input.user.create.mock.calls[0][0];
    const data = createArguments.data;

    expect(data.email).toBe('person@example.com');
    expect(data.status).toBe('PENDING');
    expect(data.roles.create.role).toBe('INDIVIDUAL');

    expect(data.credential.create.passwordHash).toMatch(/^\$argon2id\$/);
    expect(data.credential.create.passwordHash).not.toBe(input.password);
    expect(data.credential.create.passwordChangedAt).toEqual(input.now());

    const verification = data.emailVerifications.create;

    expect(verification.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(verification.expiresAt).toEqual(input.verificationExpiresAt);

    expect(input.deliverVerificationEmail).toHaveBeenCalledTimes(1);

    const emailMessage = input.deliverVerificationEmail.mock.calls[0][0];

    expect(emailMessage.to).toBe(input.email);
    expect(emailMessage.verificationToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(emailMessage.expiresAt).toEqual(input.verificationExpiresAt);

    const expectedTokenHash = createHash('sha256')
      .update(emailMessage.verificationToken, 'utf8')
      .digest('hex');

    expect(verification.tokenHash).toBe(expectedTokenHash);

    // The raw verification token must not appear in the database write.
    expect(JSON.stringify(createArguments)).not.toContain(emailMessage.verificationToken);
  });

  it('does not reveal an existing email when the unique constraint rejects creation', async () => {
    const input = createInput();

    input.user.create.mockRejectedValue({
      code: 'P2002',
      meta: {
        modelName: 'User',
        driverAdapterError: {
          cause: {
            originalCode: '23505',
            kind: 'UniqueConstraintViolation',
            constraint: {
              index: 'users_email_key',
            },
            table: 'users',
          },
        },
      },
    });

    await expect(registerIndividual(input)).resolves.toEqual({
      accepted: true,
    });

    expect(input.deliverVerificationEmail).not.toHaveBeenCalled();
  });

  it('does not suppress unrelated database errors', async () => {
    const input = createInput();
    const databaseError = new Error('Database unavailable');

    input.user.create.mockRejectedValue(databaseError);

    await expect(registerIndividual(input)).rejects.toBe(databaseError);
    expect(input.deliverVerificationEmail).not.toHaveBeenCalled();
  });

  it('reports delivery failure without exposing the verification token', async () => {
    const input = createInput();

    input.deliverVerificationEmail.mockRejectedValue(
      new Error('Provider failure containing internal details'),
    );

    await expect(registerIndividual(input)).rejects.toBeInstanceOf(VerificationEmailDeliveryError);

    // The database operation already committed before email delivery began.
    expect(input.user.create).toHaveBeenCalledTimes(1);
    expect(input.deliverVerificationEmail).toHaveBeenCalledTimes(1);
  });

  it('rejects expired verification dates before writing to the database', async () => {
    const input = createInput({
      verificationExpiresAt: new Date('2026-12-01T00:00:00.000Z'),
    });

    await expect(registerIndividual(input)).rejects.toThrow(RangeError);

    expect(input.user.create).not.toHaveBeenCalled();
    expect(input.deliverVerificationEmail).not.toHaveBeenCalled();
  });

  it('requires an email-delivery function before writing to the database', async () => {
    const input = createInput({
      deliverVerificationEmail: undefined,
    });

    await expect(registerIndividual(input)).rejects.toThrow(TypeError);

    expect(input.user.create).not.toHaveBeenCalled();
  });

  it('rejects non-normalized email addresses', async () => {
    const input = createInput({
      email: ' Person@Example.com ',
    });

    await expect(registerIndividual(input)).rejects.toThrow(TypeError);

    expect(input.user.create).not.toHaveBeenCalled();
  });

  it('does not suppress unrelated user unique-constraint violations', async () => {
    const input = createInput();

    const uniqueConstraintError = {
      code: 'P2002',
      meta: {
        modelName: 'User',
        driverAdapterError: {
          cause: {
            originalCode: '23505',
            kind: 'UniqueConstraintViolation',
            constraint: {
              index: 'users_another_unique_key',
            },
            table: 'users',
          },
        },
      },
    };

    input.user.create.mockRejectedValue(uniqueConstraintError);

    await expect(registerIndividual(input)).rejects.toMatchObject({
      code: 'P2002',
    });

    expect(input.deliverVerificationEmail).not.toHaveBeenCalled();
  });
});
