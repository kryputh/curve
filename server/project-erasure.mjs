import { randomUUID } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ErasureRequestError extends Error {
  constructor(message, status = 400) { super(message); this.name = 'ErasureRequestError'; this.status = status; }
}

export class ErasureProviderError extends Error {
  constructor(cause) { super('External analytics deletion failed.'); this.name = 'ErasureProviderError'; this.cause = cause; this.status = 502; }
}

export class ErasureReceiptError extends Error {
  constructor(message) { super(message); this.name = 'ErasureReceiptError'; this.status = 500; }
}

function reject(message) { throw new ErasureRequestError(message); }

export function validateErasureRequest(input, projectId, requestIdGenerator) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) reject('Erasure request must be an object.');
  const keys = Object.keys(input);
  if (!Object.hasOwn(input, 'confirmation') || keys.some(key => !['confirmation', 'requestId'].includes(key))) reject('Erasure request accepts only confirmation and requestId.');
  if (typeof projectId !== 'string' || !projectId || input.confirmation !== projectId) reject('Erasure confirmation must exactly match the project ID.');
  let requestId = input.requestId;
  if (requestId === undefined) requestId = requestIdGenerator?.() ?? randomUUID();
  if (typeof requestId !== 'string' || !UUID.test(requestId)) reject('requestId must be a UUID.');
  return { confirmation: projectId, requestId: requestId.toLowerCase() };
}

export function validateExternalConfirmation(input, requestId) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== 2 || input.externalErasureConfirmed !== true || input.confirmation !== requestId) reject('External erasure confirmation is invalid.');
  return { externalErasureConfirmed: true, confirmation: requestId };
}

export function parseErasureQueueQuery(query = {}) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) reject('Erasure queue query must be an object.');
  for (const key of Object.keys(query)) if (!['limit', 'offset', 'status'].includes(key)) reject(`Unknown erasure queue parameter: ${key}.`);
  const scalar = (value, field) => {
    if (Array.isArray(value) || (value !== undefined && typeof value !== 'string' && typeof value !== 'number')) reject(`${field} must be scalar.`);
    return value;
  };
  const number = (value, field, fallback, max, min = 0) => {
    const raw = scalar(value, field);
    if (raw === undefined) return fallback;
    if (!/^\d+$/.test(String(raw))) reject(`${field} must be a non-negative integer.`);
    const result = Number(raw);
    if (!Number.isSafeInteger(result) || result > max) reject(`${field} is out of range.`);
    if (result < min) reject(`${field} is out of range.`);
    return result;
  };
  const status = scalar(query.status, 'status');
  if (status !== undefined && !['pending-external', 'completed'].includes(status)) reject('status must be pending-external or completed.');
  return { limit: number(query.limit, 'limit', 50, 50, 1), offset: number(query.offset, 'offset', 0, 100000), status: status ?? null };
}

export function buildErasurePlan(project) {
  if (!project || typeof project !== 'object' || typeof project.id !== 'string') throw new ErasureRequestError('Project is required.');
  if (project.manages_umami !== undefined && typeof project.manages_umami !== 'boolean') throw new ErasureReceiptError('Project Umami ownership state is invalid.');
  if (project.umami_website_id !== undefined && project.umami_website_id !== null && typeof project.umami_website_id !== 'string') throw new ErasureReceiptError('Project Umami website binding is invalid.');
  const externalWebsiteId = typeof project.umami_website_id === 'string' && project.umami_website_id ? project.umami_website_id : null;
  const managed = Boolean(project.manages_umami && externalWebsiteId);
  return {
    projectId: project.id,
    externalWebsiteId,
    externalMode: managed ? 'managed' : externalWebsiteId ? 'external' : 'none',
    tables: ['records', 'quality', 'instruments', 'api_daily', 'web_daily', 'web_quality'],
    pauseCollection: true,
    unlinkWebsite: true,
    revokeCredential: true,
  };
}

export function sanitizeErasureReceipt(row) {
  if (!row) return null;
  let counts = row.counts;
  if (typeof counts === 'string') {
    try { counts = JSON.parse(counts); } catch { counts = {}; }
  }
  const countKeys = ['records', 'quality', 'instruments', 'apiDaily', 'webDaily', 'webQuality'];
  if (!counts || typeof counts !== 'object' || Array.isArray(counts)) throw new ErasureReceiptError('Erasure receipt counts are invalid.');
  const safeCounts = Object.fromEntries(countKeys.map(key => {
    const value = counts[key];
    if (!Number.isSafeInteger(value) || value < 0) throw new ErasureReceiptError('Erasure receipt counts are invalid.');
    return [key, value];
  }));
  for (const key of ['reportSnapshots', 'reportScheduleRuns', 'evidenceArtifacts', 'projectReadKeysRevoked', 'projectNotifications', 'providerIntegrations']) if (Object.hasOwn(counts, key)) {
    if (!Number.isSafeInteger(counts[key]) || counts[key] < 0) throw new ErasureReceiptError('Erasure receipt counts are invalid.');
    safeCounts[key] = counts[key];
  }
  return {
    projectId: row.project_id,
    requestId: row.request_id,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    completedAt: row.completed_at ? (row.completed_at instanceof Date ? row.completed_at.toISOString() : row.completed_at) : null,
    status: row.status,
    externalWebsiteId: row.external_website_id ?? null,
    externalDisposition: row.external_disposition ?? null,
    counts: safeCounts,
  };
}
