import { METRIC_SORT_FIELDS } from './ecosystem-metrics.mjs';
import { parseApiService } from './api-services.mjs';
const SORT_COLUMNS = {
  createdAt: 'created_at',
  name: 'name',
  domain: 'domain',
  network: 'network',
  enrollment: 'enrollment',
};
const ALLOWED_KEYS = new Set(['limit', 'offset', 'search', 'network', 'enrollment', 'sort', 'direction', 'days', 'from', 'to', 'service']);

export class ComparisonQueryError extends Error {
  status = 400;
}

function invalid(message) {
  throw new ComparisonQueryError(message);
}

function scalar(query, key) {
  const value = query[key];
  if (Array.isArray(value)) invalid(`${key} must be specified once`);
  return value;
}

function integer(value, key, minimum, maximum, fallback) {
  if (value === undefined) return fallback;
  if ((typeof value !== 'string' && typeof value !== 'number') || (typeof value === 'string' && !/^(?:0|[1-9]\d*)$/.test(value))) invalid(`${key} must be an integer`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) invalid(`${key} is outside its allowed range`);
  return parsed;
}

/** Parse and normalize operator comparison filters without building SQL. */
export function parseComparisonQuery(query = {}) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) invalid('comparison query must be an object');
  for (const key of Object.keys(query)) {
    if (!ALLOWED_KEYS.has(key)) invalid(`unsupported comparison parameter: ${key}`);
    scalar(query, key);
  }
  const limit = integer(scalar(query, 'limit'), 'limit', 1, 50, 25);
  const offset = integer(scalar(query, 'offset'), 'offset', 0, 100000, 0);
  const rawSearch = scalar(query, 'search');
  if (rawSearch !== undefined && typeof rawSearch !== 'string') invalid('search must be a string');
  const search = rawSearch?.trim() || undefined;
  if (search && search.length > 80) invalid('search must be 80 characters or fewer');
  const network = scalar(query, 'network');
  if (network !== undefined && !['mainnet', 'testnet'].includes(network)) invalid('network must be mainnet or testnet');
  const enrollment = scalar(query, 'enrollment');
  if (enrollment !== undefined && !['approved', 'pending'].includes(enrollment)) invalid('enrollment must be approved or pending');
  const sort = scalar(query, 'sort') ?? 'createdAt';
  if (typeof sort !== 'string' || (!Object.hasOwn(SORT_COLUMNS, sort) && !METRIC_SORT_FIELDS.includes(sort))) invalid('sort must be a supported metadata or metric field');
  const direction = scalar(query, 'direction') ?? 'asc';
  if (!['asc', 'desc'].includes(direction)) invalid('direction must be asc or desc');
  const service=parseApiService(scalar(query,'service'));
  return { limit, offset, search, network, enrollment, sort, direction, ...(service !== undefined && {service}) };
}

/** Build shared parameterized WHERE/ORDER fragments from parsed input. */
export function comparisonSql(query) {
  const parsed = parseComparisonQuery(query);
  const clauses = [];
  const params = [];
  if (parsed.search !== undefined) {
    params.push(parsed.search);
    clauses.push(`(strpos(lower(name), lower($${params.length})) > 0 OR strpos(lower(domain), lower($${params.length})) > 0)`);
  }
  if (parsed.network !== undefined) {
    params.push(parsed.network);
    clauses.push(`network = $${params.length}`);
  }
  if (parsed.enrollment !== undefined) {
    params.push(parsed.enrollment);
    clauses.push(`enrollment = $${params.length}`);
  }
  return {
    ...parsed,
    where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    params,
    metricSort: METRIC_SORT_FIELDS.includes(parsed.sort),
    orderBy: Object.hasOwn(SORT_COLUMNS,parsed.sort) ? `${SORT_COLUMNS[parsed.sort]} ${parsed.direction.toUpperCase()}, id ASC` : null,
  };
}

/** Aggregate endpoints accept metadata filters and reporting periods, never paging/sorting. */
export function ecosystemQuery(query = {}) {
  const parsed=comparisonSql(query);
  for (const key of ['limit','offset','sort','direction']) if (Object.hasOwn(query,key)) invalid(`${key} is not supported for ecosystem aggregates`);
  return parsed;
}

