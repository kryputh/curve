import { normalizePath, percentile, statusDistribution } from './core.mjs';

function invalid(message) {
  throw new Error(`Invalid API metrics: ${message}`);
}

function nonNegativeSafeInteger(value, field) {
  if (!Number.isSafeInteger(value) || value < 0) invalid(`${field} must be a non-negative safe integer`);
  return value;
}

function addSafe(left, right, field) {
  const result = left + right;
  if (!Number.isSafeInteger(result)) invalid(`${field} exceeds the safe integer range`);
  return result;
}

function validateHistogram(row) {
  if (row.buckets === undefined) return;
  if (!Array.isArray(row.buckets)) invalid('histogram buckets must be an array');
  // Rollups encode counter-only observations as an empty bucket array.
  if (row.buckets.length === 0) return;

  let previous = -Infinity;
  let total = 0;
  let unbounded = false;
  for (const [index, bucket] of row.buckets.entries()) {
    if (!bucket || typeof bucket !== 'object' || Array.isArray(bucket)) invalid('histogram bucket must be an object');
    const { bound, count } = bucket;
    nonNegativeSafeInteger(count, 'histogram bucket count');
    if (bound === null) {
      if (unbounded || index !== row.buckets.length - 1) invalid('unbounded histogram bucket must be last');
      unbounded = true;
    } else {
      if (typeof bound !== 'number' || !Number.isFinite(bound) || bound < 0 || bound <= previous) {
        invalid('histogram bounds must be finite, non-negative, and strictly increasing');
      }
      previous = bound;
    }
    total = addSafe(total, count, 'histogram bucket total');
  }
  if (total !== row.count) invalid('histogram bucket counts must sum to request count');
}

function validateRow(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) invalid('each row must be an object');
  nonNegativeSafeInteger(row.count, 'count');
  if (!Number.isInteger(row.status) || row.status < 100 || row.status > 599) invalid('status must be an integer from 100 to 599');
  if (typeof row.path !== 'string' || !row.path || row.path.length > 1023 || !row.path.startsWith('/') || normalizePath(row.path) !== row.path) {
    invalid('path must be a normalized path string');
  }
  if (row.source === 'synthetic' && row.errors !== undefined) {
    nonNegativeSafeInteger(row.errors, 'synthetic errors');
    if (row.errors > row.count) invalid('synthetic errors cannot exceed request count');
  }
  validateHistogram(row);
  return row;
}

function hasCompleteHistogram(rows) {
  return rows.every(row => row.count === 0 || (Array.isArray(row.buckets) && row.buckets.length > 0));
}

function latency(rows, fraction) {
  // Counters provide request volume but no latency distribution. A percentile
  // is only reported when every positive-count row has a usable histogram.
  return hasCompleteHistogram(rows) ? percentile(rows, fraction) : null;
}

function groupRows(rows) {
  const groups = new Map();
  for (const row of rows) {
    const group = groups.get(row.path) ?? [];
    group.push(row);
    groups.set(row.path, group);
  }
  return groups;
}

function endpoint(rows, path) {
  const requests = rows.reduce((total, row) => addSafe(total, row.count, 'endpoint request count'), 0);
  const errors = errorCount(rows);
  return {
    path,
    requests,
    statusCodes: statusDistribution(rows),
    errorRate: requests ? errors / requests * 100 : 0,
    successRate: requests ? (requests - errors) / requests * 100 : null,
    p50Latency: latency(rows, .5),
    p95Latency: latency(rows, .95),
  };
}

function errorCount(rows) {
  return rows.reduce((total, row) => {
    const syntheticErrors = row.source === 'synthetic' ? (row.errors ?? 0) : 0;
    const errors = row.status >= 400 ? row.count : syntheticErrors;
    return addSafe(total, errors, 'error count');
  }, 0);
}

/**
 * Build the API portion of a dashboard report from daily or synthetic rows.
 * This function has no transport, persistence, or UI dependencies.
 */
export function buildApiMetrics(rows) {
  if (!Array.isArray(rows)) invalid('rows must be an array');
  rows.forEach(validateRow);

  const apiRequests = rows.reduce((total, row) => addSafe(total, row.count, 'request count'), 0);
  const groups = groupRows(rows);
  const endpoints = [...groups.entries()]
    .map(([path, grouped]) => endpoint(grouped, path))
    .sort((a, b) => b.requests - a.requests || a.path.localeCompare(b.path));

  return {
    apiRequests,
    errorRate: apiRequests ? errorCount(rows) / apiRequests * 100 : 0,
    successRate: apiRequests ? (apiRequests - errorCount(rows)) / apiRequests * 100 : null,
    p50Latency: latency(rows, .5),
    p95Latency: latency(rows, .95),
    statusCodes: statusDistribution(rows),
    endpoints,
  };
}
