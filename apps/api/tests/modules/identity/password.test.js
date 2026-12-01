import { describe, expect, it } from 'vitest';

import { hashPassword, verifyPassword } from '../../../src/modules/identity/password.js';

describe('identity password hashing', () => {
  it('creates an encoded Argon2id hash', async () => {
    const password = 'ThreatNexus-Strong-Test-Password!';

    const encodedHash = await hashPassword(password);

    expect(encodedHash).toMatch(/^\$argon2id\$v=\d+\$/);
    expect(encodedHash).not.toBe(password);
    expect(encodedHash).not.toContain(password);
  });

  it('accepts the correct password', async () => {
    const encodedHash = await hashPassword('Correct-Password-123!');

    await expect(verifyPassword('Correct-Password-123!', encodedHash)).resolves.toBe(true);
  });

  it('rejects an incorrect password', async () => {
    const encodedHash = await hashPassword('Correct-Password-123!');

    await expect(verifyPassword('Incorrect-Password-123!', encodedHash)).resolves.toBe(false);
  }, 15_000);

  it('rejects malformed encoded hashes without throwing', async () => {
    await expect(verifyPassword('Some-Password-123!', 'not-a-valid-hash')).resolves.toBe(false);
    await expect(verifyPassword('Some-Password-123!', '$argon2id$malformed')).resolves.toBe(false);
  });

  it('rejects hashes using an unsupported algorithm', async () => {
    await expect(
      verifyPassword('Some-Password-123!', '$argon2i$v=19$m=65536,t=3,p=1$salt$hash'),
    ).resolves.toBe(false);
  });

  it('rejects non-string passwords', async () => {
    await expect(hashPassword(123)).rejects.toThrow(TypeError);
    await expect(verifyPassword(null, 'encoded-hash')).rejects.toThrow(TypeError);
  });

  it('rejects empty passwords', async () => {
    await expect(hashPassword('')).rejects.toThrow(RangeError);
    await expect(verifyPassword('', '$argon2id$malformed')).rejects.toThrow(RangeError);
  });

  it('rejects passwords exceeding the byte-length limit', async () => {
    const oversizedPassword = 'x'.repeat(1025);

    await expect(hashPassword(oversizedPassword)).rejects.toThrow(RangeError);
  });

  it('does not trim or normalize passwords before hashing', async () => {
    const password = '  Password-With-Surrounding-Spaces  ';
    const encodedHash = await hashPassword(password);

    await expect(verifyPassword(password, encodedHash)).resolves.toBe(true);
    await expect(verifyPassword(password.trim(), encodedHash)).resolves.toBe(false);
  });
});
