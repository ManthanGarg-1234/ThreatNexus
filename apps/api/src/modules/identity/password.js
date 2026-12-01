import argon2 from 'argon2';

const ARGON2_OPTIONS = Object.freeze({
  type: argon2.argon2id,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 1,
  hashLength: 32,
});

const MAX_PASSWORD_BYTES = 1024;

/**
 * Validates the raw password input without modifying it.
 *
 * Passwords must never be trimmed or normalized before hashing.
 *
 * @param {unknown} password
 * @returns {asserts password is string}
 */
function assertPassword(password) {
  if (typeof password !== 'string') {
    throw new TypeError('Password must be a string.');
  }

  if (password.length === 0) {
    throw new RangeError('Password must not be empty.');
  }

  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new RangeError('Password exceeds the maximum permitted byte length.');
  }
}

/**
 * Creates an Argon2id password hash.
 *
 * The returned encoded hash contains its algorithm and parameters.
 * Only the encoded hash should be persisted; never persist the raw password.
 *
 * @param {unknown} password
 * @returns {Promise<string>}
 */
export async function hashPassword(password) {
  assertPassword(password);

  return argon2.hash(password, ARGON2_OPTIONS);
}

/**
 * Verifies a password against an encoded Argon2id hash.
 *
 * Invalid or unsupported encoded hashes fail closed.
 *
 * @param {unknown} password
 * @param {string} encodedHash
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(password, encodedHash) {
  assertPassword(password);

  if (typeof encodedHash !== 'string' || !encodedHash.startsWith('$argon2id$')) {
    return false;
  }

  try {
    return await argon2.verify(encodedHash, password);
  } catch {
    return false;
  }
}
