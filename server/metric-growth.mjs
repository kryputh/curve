import { applyMeasurementAvailability } from './measurement-results.mjs';
import { reportServiceFilter, UNATTRIBUTED_SERVICE, validateApiServiceCoverage } from './api-services.mjs';

const DAY = 86400000;
const PRESETS = new Set([1, 7, 30, 90, 365, 731]);
const QUERY_KEYS = new Set(['days', 'from', 'to']);
const RETENTION_MONTHS = 24;

export class GrowthQueryError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GrowthQueryError';
    this.status = 400;
  }
}

function invalid(message) {
  throw new GrowthQueryError(message);
}

function scalar(value, field) {
  if (Array.isArray(value) || (value !== undefined && typeof value !== 'string' && typeof value !== 'number')) invalid(`${field} must be scalar.`);
  return value;
}

function utcDay(value) {
  const day = new Date(value);
  day.setUTCHours(0, 0, 0, 0);
  return day;
}

function calendarDate(value, field) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid(`${field} must be a UTC YYYY-MM-DD date.`);
  const result = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(result.getTime()) || result.toISOString().slice(0, 10) !== value) invalid(`${field} must be a valid UTC calendar date.`);
  return result;
}

function subtractCalendarMonths(date, months) {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCFullYear(result.getUTCFullYear(), result.getUTCMonth() - months, 1);
  const last = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, last));
  return result;
}

function period(start, days) {
  const end = new Date(start.getTime() + (days * DAY) - 1);
  return { start: new Date(start), end, days };
}

function serialPeriod(value) {
  if (!value || !(value.start instanceof Date) || !(value.end instanceof Date) || !Number.isFinite(value.start.getTime()) || !Number.isFinite(value.end.getTime()) || !Number.isSafeInteger(value.days) || value.days < 1 || value.days > 731 || value.start.getTime() !== utcDay(value.start).getTime() || value.end.getTime() - value.start.getTime() !== value.days * DAY - 1) invalid('Resolved growth period is invalid.');
  return { start: new Date(value.start), end: new Date(value.end), days: value.days };
}

/** Resolve equal completed UTC-day windows and retention eligibility. */
export function growthPeriods(query = {}, now = new Date()) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) invalid('Growth query must be an object.');
  for (const key of Object.keys(query)) if (!QUERY_KEYS.has(key)) invalid(`Unknown growth query parameter: ${key}.`);
  const clock = now instanceof Date ? new Date(now) : new Date(now);
  if (!Number.isFinite(clock.getTime())) invalid('Growth clock must be a valid date.');
  const today = utcDay(clock);
  const daysValue = scalar(query.days, 'days');
  const fromValue = scalar(query.from, 'from');
  const toValue = scalar(query.to, 'to');
  const custom = fromValue !== undefined || toValue !== undefined;
  let current;
  if (custom) {
    if (daysValue !== undefined || fromValue === undefined || toValue === undefined) invalid('Use from/to or days, not both.');
    const start = calendarDate(fromValue, 'from');
    const last = calendarDate(toValue, 'to');
    if (last < start) invalid('Growth dates must be ordered.');
    if (last >= today) invalid('Growth ranges must end before the current UTC day.');
    const days = Math.floor((last.getTime() - start.getTime()) / DAY) + 1;
    if (days > 731) invalid('Choose a growth range of at most 731 UTC days.');
    current = period(start, days);
  } else {
    if (typeof daysValue === 'string' && !/^[1-9]\d*$/.test(daysValue)) invalid('days must be an integer preset.');
    const days = daysValue === undefined ? 30 : Number(daysValue);
    if (!Number.isInteger(days) || !PRESETS.has(days)) invalid('days must be one of 1, 7, 30, 90, 365, or 731.');
    const end = new Date(today.getTime() - 1);
    const start = new Date(today.getTime() - days * DAY);
    current = period(start, days);
    current.end = end;
  }
  const previous = period(new Date(current.start.getTime() - current.days * DAY), current.days);
  const retentionFloor = subtractCalendarMonths(today, RETENTION_MONTHS);
  const baselineAvailable = previous.start >= retentionFloor;
  return {
    basis: 'completed-utc-days',
    current: serialPeriod(current),
    previous: serialPeriod(previous),
    baselineAvailable,
    baselineReason: baselineAvailable ? null : 'outside-retention',
    retentionFloor,
  };
}

const FIELD_DEFINITIONS = {
  pageviews: ['metrics', 'pageviews', 'count'],
  visitors: ['metrics', 'visitors', 'count'],
  apiRequests: ['metrics', 'apiRequests', 'count'],
  acceptedEvents: ['metrics', 'acceptedEvents', 'count'],
  errorRate: ['metrics', 'errorRate', 'percentage-points'],
  successRate: ['metrics', 'successRate', 'percentage-points'],
  bounceRate: ['metrics', 'bounceRate', 'percentage-points'],
  avgDuration: ['metrics', 'avgDuration', 'seconds'],
  p50Latency: ['metrics', 'p50Latency', 'milliseconds'],
  p95Latency: ['metrics', 'p95Latency', 'milliseconds'],
};

function valueAt(overview, [container, field]) {
  return overview?.[container]?.[field] ?? null;
}

function validateValue(value, field) {
  if (value !== null && (typeof value !== 'number' || !Number.isFinite(value))) throw new Error(`Invalid growth value: ${field}.`);
}

function direction(delta) {
  return delta === null ? null : delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
}

function change(current, previous, unit) {
  validateValue(current, 'current');
  validateValue(previous, 'previous');
  if (current === null || previous === null) return { current, previous, delta: null, relativeChangePercent: null, direction: null, state: 'unavailable', unit };
  const delta = current - previous;
  if (!Number.isFinite(delta)) throw new Error('Invalid growth delta.');
  if (previous === 0 && current > 0) return { current, previous, delta, relativeChangePercent: null, direction: 'up', state: 'zero-baseline', unit };
  const relativeChangePercent = previous === 0 ? 0 : delta / previous * 100;
  if (!Number.isFinite(relativeChangePercent)) throw new Error('Invalid growth percentage.');
  return { current, previous, delta, relativeChangePercent, direction: direction(delta), state: 'available', unit };
}

function sourceMetadata(overview) {
  return {
    sourceStatus: overview?.sourceStatus ?? null,
    apiServiceCoverage:overview?.apiServiceCoverage === undefined ? null : validateApiServiceCoverage(overview.apiServiceCoverage),
    synthetic: overview?.sourceStatus ? {
      web: overview.sourceStatus.web === 'synthetic',
      api: overview.sourceStatus.api === 'synthetic',
    } : null,
  };
}

function normalizedPeriod(periodValue) {
  const value = serialPeriod(periodValue);
  return { start: value.start.toISOString(), end: value.end.toISOString(), days: value.days };
}

/** Compare two normalized overview snapshots without mutating either input. */
export function buildMetricGrowth(currentOverview, previousOverview, { periods } = {}) {
  const filter=reportServiceFilter(currentOverview?.filter);
  if (previousOverview && reportServiceFilter(previousOverview.filter).service !== filter.service) invalid('Growth snapshots must use the same API service filter.');
  if (!periods || !periods.current || !periods.previous) invalid('Growth periods are required.');
  const currentPeriod = serialPeriod(periods.current), previousPeriod = serialPeriod(periods.previous);
  if (currentPeriod.days !== previousPeriod.days || previousPeriod.end.getTime() + 1 !== currentPeriod.start.getTime()) invalid('Growth windows must be adjacent and equal in length.');
  for (const [snapshot, expected] of [[currentOverview, currentPeriod], [previousOverview, previousPeriod]]) {
    if (snapshot?.period && (new Date(snapshot.period.start).getTime() !== expected.start.getTime() || new Date(snapshot.period.end).getTime() !== expected.end.getTime())) invalid('Snapshot reporting period does not match the growth window.');
  }
  const availableCurrent = applyMeasurementAvailability(currentOverview);
  const availablePrevious = previousOverview ? applyMeasurementAvailability(previousOverview) : null;
  const metrics = {};
  for (const [field, [container, sourceField, unit]] of Object.entries(FIELD_DEFINITIONS)) {
    metrics[field] = change(valueAt(availableCurrent, [container, sourceField]), valueAt(availablePrevious, [container, sourceField]), unit);
  }
  const currentSessions = availableCurrent.web?.sessions ?? null;
  const previousSessions = availablePrevious?.web?.sessions ?? null;
  const result = {
    basis: 'completed-utc-days',
    currentPeriod: normalizedPeriod(periods.current),
    previousPeriod: normalizedPeriod(periods.previous),
    baseline: { available: periods.baselineAvailable !== false && Boolean(availablePrevious), reason: periods.baselineAvailable === false ? periods.baselineReason ?? 'outside-retention' : availablePrevious ? null : 'previous-data-unavailable' },
    source: { current: sourceMetadata(availableCurrent), previous: availablePrevious ? sourceMetadata(availablePrevious) : null },
    metrics,
    web: { sessions: change(currentSessions, previousSessions, 'sessions') },
    filter,
    limitations: [
      'Growth compares completed UTC-day telemetry windows; it does not prove collection completeness.',
      'Telemetry can be fabricated or omitted by an instrumented source and is not evidence of genuine users or adoption.',
      'Unavailable or synthetic fields are disclosed per source; no overall trust or improvement score is calculated.',
    ],
  };
  if (!result.baseline.available) {
    for (const field of Object.keys(result.metrics)) result.metrics[field] = { ...result.metrics[field], previous: null, delta: null, relativeChangePercent: null, direction: null, state: 'unavailable' };
    result.web.sessions = { ...result.web.sessions, previous: null, delta: null, relativeChangePercent: null, direction: null, state: 'unavailable' };
  }
  const attributionGap=filter.service !== null && filter.service !== UNATTRIBUTED_SERVICE &&
    [result.source.current,result.source.previous].some(source=>source.apiServiceCoverage?.unattributedRequests > 0);
  if (attributionGap) {
    for (const field of ['apiRequests','errorRate','successRate','p50Latency','p95Latency','acceptedEvents']) {
      result.metrics[field]={...result.metrics[field],delta:null,relativeChangePercent:null,direction:null,state:'unavailable',reason:'service-attribution-incomplete'};
    }
  }
  return result;
}

