import { applyMeasurementAvailability } from './measurement-results.mjs';
import { reportServiceFilter, validateApiServiceCoverage } from './api-services.mjs';

const SOURCE_STATES = {
  web: new Set(['synthetic', 'connected', 'not-configured', 'unavailable']),
  api: new Set(['synthetic', 'connected', 'awaiting-data']),
};

const LIMITATIONS = [
  { code: 'observed_days_not_completeness', message: 'Observed traffic days count days with positive reported traffic; they do not prove collection completeness.' },
  { code: 'web_freshness_unknown', message: 'Web last-event freshness is not available from the current source contract.' },
  { code: 'freshness_scope_limited', message: 'Any last-event timestamp is limited to recent selected observations and is not a whole-collection health claim.' },
  { code: 'no_trust_score', message: 'No confidence or trust score is fabricated from configuration or observed traffic.' },
];

function invalid(message) {
  throw new Error(`Invalid collection health input: ${message}`);
}

function availableOverview(overview) {
  try { return applyMeasurementAvailability(overview); }
  catch (error) {
    if (error?.message?.startsWith('Invalid measurement availability:')) invalid(error.message.slice('Invalid measurement availability:'.length).trim());
    throw error;
  }
}

function object(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(`${field} must be an object`);
  return value;
}

function count(value, field, { nullable = false } = {}) {
  if (nullable && value === null) return null;
  if (!Number.isSafeInteger(value) || value < 0) invalid(`${field} must be a non-negative safe integer`);
  return value;
}

function date(value, field) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) invalid(`${field} must be an ISO UTC date`);
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== value) invalid(`${field} must be an ISO UTC date`);
  return value;
}

function day(value, field) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid(`${field} must be a UTC calendar date`);
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) invalid(`${field} must be a UTC calendar date`);
  return value;
}

function periodOf(overview) {
  object(overview.period, 'period');
  const start = date(overview.period.start, 'period.start');
  const end = date(overview.period.end, 'period.end');
  if (start > end) invalid('period.start must not be after period.end');
  const startDay = start.slice(0, 10);
  const endDay = end.slice(0, 10);
  const days = Math.floor((Date.parse(`${endDay}T00:00:00.000Z`) - Date.parse(`${startDay}T00:00:00.000Z`)) / 86400000) + 1;
  if (!Number.isSafeInteger(days) || days < 1) invalid('period day range is invalid');
  return { start, end, startDay, endDay, days };
}

function validateOverview(overview) {
  object(overview, 'overview');
  const period = periodOf(overview);
  object(overview.sourceStatus, 'sourceStatus');
  for (const source of ['web', 'api']) if (!SOURCE_STATES[source].has(overview.sourceStatus[source])) invalid(`sourceStatus.${source} is invalid`);
  object(overview.metrics, 'metrics');
  for (const field of ['pageviews', 'visitors', 'apiRequests', 'acceptedEvents']) count(overview.metrics[field], `metrics.${field}`, { nullable: true });
  for (const field of ['excludedEvents', 'activeDays']) count(overview.metrics[field], `metrics.${field}`);
  object(overview.quality, 'quality');
  for (const field of ['duplicate', 'invalid', 'coverageDays']) count(overview.quality[field], `quality.${field}`);
  for (const field of ['bot', 'accepted']) count(overview.quality[field], `quality.${field}`, { nullable: true });
  if (overview.quality.lastEventAt !== null) date(overview.quality.lastEventAt, 'quality.lastEventAt');
  if (typeof overview.quality.scope !== 'string') invalid('quality.scope is invalid');
  if (overview.quality.webGate !== undefined) {
    object(overview.quality.webGate, 'quality.webGate');
    for (const field of ['forwarded', 'suspectedBots', 'rateLimited', 'upstreamErrors']) count(overview.quality.webGate[field], `quality.webGate.${field}`);
  }
  if (!Array.isArray(overview.series)) invalid('series must be an array');
  const seen = new Set();
  for (const [index, point] of overview.series.entries()) {
    object(point, `series[${index}]`);
    const pointDay = day(point.date, `series[${index}].date`);
    if (pointDay < period.startDay || pointDay > period.endDay || seen.has(pointDay)) invalid(`series[${index}].date is outside the period or duplicated`);
    seen.add(pointDay);
    count(point.web, `series[${index}].web`, { nullable: true });
    count(point.api, `series[${index}].api`, { nullable: true });
  }
  return period;
}

function source(sourceStatus, metrics, sourceName, metricName) {
  const state = sourceStatus[sourceName];
  const measured = state === 'connected';
  const hasReportedData = measured || state === 'synthetic';
  return {
    state,
    measured,
    hasReportedData,
    synthetic: state === 'synthetic',
    counts: { [metricName]: hasReportedData ? metrics[metricName] : null },
  };
}

function warning(code, message) {
  return { code, message };
}

/** Describe measurement availability without turning missing data into zero or confidence. */
export function buildCollectionHealth(overview, { now } = {}) {
  const available = availableOverview(overview);
  const period = validateOverview(available);
  const evaluatedAt = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(evaluatedAt.getTime())) invalid('now must be a valid date');
  const web = source(available.sourceStatus, available.metrics, 'web', 'pageviews');
  const api = source(available.sourceStatus, available.metrics, 'api', 'apiRequests');
  const observedDays = available.series.filter(point => point.web > 0 || point.api > 0).length;
  const observedDayShare = observedDays / period.days;
  const warnings = [];
  const apiServiceCoverage=overview.apiServiceCoverage === undefined ? null : validateApiServiceCoverage(overview.apiServiceCoverage);
  if (apiServiceCoverage?.unattributedRequests > 0) warnings.push(warning('service_attribution_incomplete','Some API requests have unknown historical service attribution; named-service results may be incomplete.'));
  for (const [name, state] of Object.entries(available.sourceStatus)) {
    if (state === 'synthetic') warnings.push(warning(`synthetic_${name}_source`, `${name} measurements are synthetic fixtures, not newly collected traffic.`));
    if (state === 'not-configured') warnings.push(warning(`${name}_not_configured`, `${name} source is not configured; its counts are unknown.`));
    if (state === 'unavailable') warnings.push(warning(`${name}_unavailable`, `${name} source is unavailable; its counts are unknown.`));
    if (state === 'awaiting-data') warnings.push(warning(`${name}_awaiting_data`, `${name} source has no received data; its counts are unknown.`));
  }
  if (available.quality.lastEventAt === null) warnings.push(warning('freshness_unknown', 'No recent observation timestamp is available; source freshness is not assessed.'));
  if (observedDays === 0) warnings.push(warning('no_observed_traffic_days', 'No positive traffic days were observed in the selected report series; this is not proof of complete collection.'));
  return {
    evaluatedAt: evaluatedAt.toISOString(),
    ...(overview.filter !== undefined && {filter:reportServiceFilter(overview.filter)}),
    ...(apiServiceCoverage !== null && {apiServiceCoverage}),
    period: { start: period.start, end: period.end, days: period.days },
    sourceAvailability: { web, api },
    counts: {
      pageviews: web.counts.pageviews,
      apiRequests: api.counts.apiRequests,
      acceptedEvents: web.hasReportedData && api.hasReportedData ? available.metrics.acceptedEvents : null,
    },
    observedTraffic: {
      observedDays,
      periodDays: period.days,
      observedDayShare,
      scope: 'Selected UTC report days with positive pageviews or API requests; not collection completeness.',
    },
    exclusions: {
      duplicate: { count: available.quality.duplicate, scope: 'lifetime' },
      invalid: { count: available.quality.invalid, scope: 'lifetime' },
      bot: { count: null, scope: 'not-imported' },
      total: { count: available.metrics.excludedEvents, scope: 'lifetime' },
      accepted: { count: web.hasReportedData && api.hasReportedData ? available.quality.accepted : null, scope: 'selected-period' },
      qualityScope: available.quality.scope,
      ...(available.quality.webGate && { webGate: { ...available.quality.webGate, scope: 'selected-period' } }),
    },
    freshness: {
      lastEventAt: available.quality.lastEventAt,
      lastEventAtScope: available.quality.lastEventAt === null ? 'unknown' : 'recent selected observations only',
      webLastEventAt: null,
      overall: 'unknown',
    },
    warnings,
    limitations: LIMITATIONS.map(item => ({ ...item })),
  };
}

