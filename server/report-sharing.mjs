import { createHash, randomBytes } from 'node:crypto';

export class ReportShareError extends Error {
  constructor(message) { super(message); this.name = 'ReportShareError'; this.status = 400; }
}

const TOKEN_PATTERN = /^[a-f0-9]{64}$/;
function invalid(message) { throw new ReportShareError(message); }

export function validateShareRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== 1 || !Object.hasOwn(input, 'expiresInHours')) invalid('Share request must contain only expiresInHours.');
  const hours = input.expiresInHours;
  if (!Number.isSafeInteger(hours) || hours < 1 || hours > 720) invalid('expiresInHours must be an integer from 1 through 720.');
  return { expiresInHours: hours };
}

export function validateShareToken(token) {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) invalid('Share token is invalid.');
  return token;
}

export function createShareToken({ now = new Date(), expiresInHours = 1, randomBytesFn = randomBytes, hashFn } = {}) {
  const clock = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(clock.getTime())) invalid('Share clock is invalid.');
  const bytes = randomBytesFn(32);
  if (!(bytes instanceof Uint8Array) || bytes.length !== 32) throw new ReportShareError('Share token generator must return 32 random bytes.');
  const token = Buffer.from(bytes).toString('hex');
  const hash = (hashFn ?? (value => createHash('sha256').update(value).digest('hex')))(token);
  return { token, hash, expiresAt: shareExpiry(clock, expiresInHours) };
}

export function shareExpiry(now, hours) {
  const clock = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(clock.getTime()) || !Number.isSafeInteger(hours) || hours < 1 || hours > 720) invalid('Share expiry is invalid.');
  return new Date(clock.getTime() + hours * 3600000).toISOString();
}

export function sanitizeShare(row) {
  return { id: row.id, projectId: row.project_id, reportId: row.report_id, snapshotId: row.snapshot_id, createdBy: row.created_by, createdAt: row.created_at, expiresAt: row.expires_at, revokedAt: row.revoked_at ?? null };
}
