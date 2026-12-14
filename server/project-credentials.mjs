import { createHash, randomBytes } from 'node:crypto';

const KEY_PATTERN = /^cv_[a-f0-9]{64}$/;

/** Generate a one-time project credential and its stored hash. */
export function createProjectCredential({ randomBytesFn = randomBytes, hashFn } = {}) {
  const bytes = randomBytesFn(32);
  if (!(bytes instanceof Uint8Array) || bytes.length !== 32) throw new Error('Credential generator must return 32 random bytes.');
  const secret = `cv_${Buffer.from(bytes).toString('hex')}`;
  const hash = (hashFn ?? (value => createHash('sha256').update(value).digest('hex')))(secret);
  if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) throw new Error('Credential hash must be a SHA-256 hex digest.');
  return { secret, hash };
}

export function isProjectCredential(value) {
  return typeof value === 'string' && KEY_PATTERN.test(value);
}

