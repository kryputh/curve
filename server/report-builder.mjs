import { digest } from './core.mjs';
import { applyMeasurementAvailability } from './measurement-results.mjs';
import { buildCollectionHealth } from './collection-health.mjs';
import { buildEvidenceReport } from './evidence-report.mjs';
import { reportServiceFilter } from './api-services.mjs';
import { reportingPeriod } from './reporting-period.mjs';
import { buildMetricGrowth, growthPeriods } from './metric-growth.mjs';

const TYPES = new Set(['Project performance', 'API reliability', 'SCF evaluation']);
const SECTION_SET = new Set(['Traffic & engagement', 'API performance', 'Errors & reliability', 'Data confidence', 'Methodology & notes']);
const DRAFT_KEYS = new Set(['title', 'type', 'from', 'to', 'web', 'api', 'sections', 'charts', 'notes']);

export class ReportInputError extends Error {
  constructor(message, status = 400) { super(message); this.name = 'ReportInputError'; this.status = status; }
}

function invalid(message, status = 400) { throw new ReportInputError(message, status); }
function object(value, field) { if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(`${field} must be an object.`); return value; }
function dateOnly(value, field) {
  if (typeof value !== 'string') invalid(`${field} must be a UTC date.`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value) return value;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    const parsed = new Date(value);
    if (Number.isFinite(parsed.getTime()) && parsed.toISOString() === value) return value.slice(0, 10);
  }
  invalid(`${field} must be a valid UTC calendar date or canonical ISO timestamp.`);
}
function generatedAt(value) {
  if (!(value instanceof Date) && typeof value !== 'string') invalid('generatedAt must be a valid ISO date.');
  const parsed = value instanceof Date ? new Date(value) : new Date(value);
  if (!Number.isFinite(parsed.getTime())) invalid('generatedAt must be a valid ISO date.');
  return parsed.toISOString();
}
function checkKeys(value, allowed, field) {
  for (const key of Object.keys(value)) if (!allowed.has(key)) invalid(`${field} contains an unsupported field.`);
}

/** Normalize the browser draft shape; saving may intentionally be incomplete. */
export function validateReportDraft(input, { allowIncomplete = false, now = new Date() } = {}) {
  const value = object(input, 'draft'); checkKeys(value, DRAFT_KEYS, 'draft');
  if (typeof value.title !== 'string' || value.title.length > 160 || (!allowIncomplete && !value.title.trim())) invalid('draft.title must be a non-empty string of at most 160 characters.');
  if (typeof value.type !== 'string' || !TYPES.has(value.type)) invalid('draft.type is invalid.');
  const from = dateOnly(value.from, 'draft.from'), to = dateOnly(value.to, 'draft.to');
  try { reportingPeriod({ from, to }, now); }
  catch (error) { invalid(error.message); }
  if (typeof value.web !== 'boolean' || typeof value.api !== 'boolean') invalid('draft.web and draft.api must be booleans.');
  if (!Array.isArray(value.sections) || new Set(value.sections).size !== value.sections.length || !value.sections.every(section => typeof section === 'string' && SECTION_SET.has(section))) invalid('draft.sections must contain unique supported sections.');
  if (typeof value.charts !== 'boolean') invalid('draft.charts must be a boolean.');
  if (typeof value.notes !== 'string' || value.notes.length > 5000) invalid('draft.notes must be a string of at most 5000 characters.');
  if (!allowIncomplete && !value.web && !value.api) invalid('Select at least one report source.');
  return { title: value.title.trim(), type: value.type, from, to, web: value.web, api: value.api, sections: [...value.sections], charts: value.charts, notes: value.notes };
}

export function validateReportDraftPatch(input, current, options = {}) {
  const value = object(input, 'draft'); checkKeys(value, DRAFT_KEYS, 'draft');
  return validateReportDraft({ ...current, ...value }, { ...options, allowIncomplete: true });
}

export function reportPeriodForDraft(draft, now = new Date()) {
  const normalized = validateReportDraft(draft, { allowIncomplete: false, now });
  try { return reportingPeriod({ from: normalized.from, to: normalized.to }, now); }
  catch (error) { invalid(error.message); }
}

function metric(value, unit) { return { value: value ?? null, unit }; }
function selectedSources(draft) { return { ...(draft.web && { web: true }), ...(draft.api && { api: true }) }; }
function selectedStatus(status, draft) { return Object.fromEntries(Object.entries(status).filter(([source]) => draft[source])); }
const WEB_COMPARISONS = ['pageviews', 'visitors', 'bounceRate', 'avgDuration'];
const API_COMPARISONS = ['apiRequests', 'errorRate', 'successRate', 'p50Latency', 'p95Latency'];
function comparisonForReport(overview, draft, { at, previousOverview, requested, failure }) {
  if (!requested) return { state: 'not-calculated', reason: 'not-requested' };
  if (draft.to >= at.toISOString().slice(0, 10)) return { state: 'unavailable', reason: 'incomplete-utc-period' };
  const periods = growthPeriods({ from: draft.from, to: draft.to }, at);
  if (previousOverview && previousOverview.project?.id !== overview.project?.id) { previousOverview = null; failure = 'previous-project-mismatch'; }
  let growth;
  try { growth = buildMetricGrowth(overview, periods.baselineAvailable && !failure ? previousOverview : null, { periods }); }
  catch {
    // The current overview was already validated by report composition. Invalid
    // or incompatible baseline data must not erase otherwise valid current metrics.
    growth = buildMetricGrowth(overview, null, { periods }); failure = 'previous-source-unavailable';
  }
  const fields = [...(draft.web ? WEB_COMPARISONS : []), ...(draft.api ? API_COMPARISONS : [])];
  const metrics = Object.fromEntries(fields.map(field => [field, growth.metrics[field]]));
  if (draft.web) metrics.sessions = growth.web.sessions;
  const source = value => value ? { sourceStatus: selectedStatus(value.sourceStatus ?? {}, draft), synthetic: selectedStatus(value.synthetic ?? {}, draft) } : null;
  const reason = !periods.baselineAvailable ? 'outside-retention' : failure ?? growth.baseline.reason;
  const available = growth.baseline.available && Object.values(metrics).some(metric => metric.state !== 'unavailable');
  return {
    state: available ? 'available' : 'unavailable', reason: available ? null : reason ?? 'selected-source-unavailable',
    basis: growth.basis, currentPeriod: growth.currentPeriod, previousPeriod: growth.previousPeriod,
    baseline: { available: growth.baseline.available, reason },
    source: { current: source(growth.source.current), previous: source(growth.source.previous) },
    metrics, limitations: growth.limitations,
  };
}
function selectedSeries(overview, draft) {
  if (!draft.charts) return undefined;
  if (!Array.isArray(overview.series)) invalid('overview.series must be an array.');
  return overview.series.map(point => ({ date: point.date, ...(draft.web && { web: point.web ?? null }), ...(draft.api && { api: point.api ?? null }) }));
}

/** Compose a privacy-minimized immutable report from one calculated overview. */
export function buildReportDocument(overview, draftInput, { generatedAt: at = new Date(), previousOverview = null, comparisonRequested = false, comparisonFailure = null } = {}) {
  const generated = generatedAt(at);
  const draft = validateReportDraft(draftInput, { allowIncomplete: false, now: new Date(generated) });
  const available = applyMeasurementAvailability(overview);
  const evidence = buildEvidenceReport(available, { generatedAt: generated });
  if (evidence.period.start.slice(0, 10) !== draft.from || evidence.period.end.slice(0, 10) !== draft.to) invalid('overview.period does not match the selected draft calendar range.');
  const health = buildCollectionHealth(available, { now: generated });
  const sections = {};
  const webMetrics = {
    pageviews: metric(evidence.metrics.pageviews, 'count'),
    visitors: metric(evidence.metrics.visitors, 'estimated visitors'),
    sessions: metric(evidence.web.sessions, 'sessions'),
    bounceRate: metric(evidence.metrics.bounceRate, 'percent'),
    avgDuration: metric(evidence.metrics.avgDuration, 'seconds'),
  };
  const apiMetrics = {
    apiRequests: metric(evidence.metrics.apiRequests, 'count'),
    successRate: metric(evidence.metrics.successRate, 'percent'),
    errorRate: metric(evidence.metrics.errorRate, 'percent'),
    p50Latency: metric(evidence.metrics.p50Latency, 'milliseconds'),
    p95Latency: metric(evidence.metrics.p95Latency, 'milliseconds'),
  };
  if (draft.sections.includes('Traffic & engagement') && draft.web) sections['Traffic & engagement'] = { web: webMetrics };
  if (draft.sections.includes('API performance') && draft.api) sections['API performance'] = { api: apiMetrics, statusCodes: evidence.statusCodes };
  if (draft.sections.includes('Errors & reliability')) sections['Errors & reliability'] = { ...(draft.web && { web: { bounceRate: webMetrics.bounceRate } }), ...(draft.api && { api: { errorRate: apiMetrics.errorRate, successRate: apiMetrics.successRate } }) };
  if (draft.sections.includes('Data confidence')) {
    const selectedSeries = Array.isArray(available.series) ? available.series : [];
    const observedDays = new Set(selectedSeries.filter(point => (draft.web && point.web > 0) || (draft.api && point.api > 0)).map(point => String(point.date).slice(0, 10))).size;
    const periodDays = Math.floor((new Date(evidence.period.end).getTime() - new Date(evidence.period.start).getTime()) / 86400000) + 1;
    const warnings = health.warnings.filter(item => {
      if (item.code === 'no_observed_traffic_days') return false;
      if (item.code.startsWith('web_') || item.code === 'synthetic_web') return draft.web;
      if (item.code.startsWith('api_') || item.code === 'synthetic_api' || item.code === 'service_attribution_incomplete') return draft.api;
      return item.code === 'freshness_unknown' || item.code === 'no_observed_traffic_days';
    });
    if (observedDays === 0) warnings.push({ code: 'no_observed_traffic_days', message: 'No positive activity days were observed in the selected sources; this is not proof of complete collection.' });
    const confidence = {
      observedTraffic: { observedDays, periodDays, observedDayShare: observedDays / periodDays, scope: 'Selected report days with positive activity in selected sources; not collection completeness.' },
      limitations: health.limitations,
      warnings,
    };
    if (draft.web && draft.api) confidence.exclusions = health.exclusions;
    else if (draft.web && health.exclusions.webGate) confidence.exclusions = { webGate: health.exclusions.webGate, qualityScope: 'Shared quality counters are omitted because this report selects only one source.' };
    else confidence.exclusions = { qualityScope: 'Shared quality counters are omitted because this report selects only one source.' };
    sections['Data confidence'] = { ...(draft.web && { web: health.sourceAvailability.web }), ...(draft.api && { api: health.sourceAvailability.api }), confidence };
  }
  if (draft.sections.includes('Methodology & notes')) sections['Methodology & notes'] = { methodology: evidence.methodology, notes: draft.notes };
  const report = {
    schemaVersion: 'curve-report/1',
    generatedAt: generated,
    project: evidence.project,
    draft: { ...draft, sources: selectedSources(draft) },
    period: evidence.period,
    sourceStatus: selectedStatus(evidence.sourceStatus, draft),
    synthetic: Object.fromEntries(Object.entries(selectedStatus(evidence.sourceStatus, draft)).map(([source, state]) => [source, state === 'synthetic'])),
    filter: evidence.filter === undefined ? null : reportServiceFilter(evidence.filter),
    sections,
    ...(draft.charts && { series: selectedSeries(available, draft) }),
    comparison: comparisonForReport(overview, draft, { at: new Date(generated), previousOverview, requested: comparisonRequested, failure: comparisonFailure }),
    limitations: [...evidence.limitations, 'This report summarizes selected telemetry; it does not prove complete collection, genuine users, endorsement or compliance.'],
  };
  return { ...report, digest: digest(report) };
}

export function parseReportListQuery(query = {}) {
  object(query, 'query'); checkKeys(query, new Set(['limit', 'offset']), 'query');
  const number = (value, field, fallback, max, min) => {
    if (value === undefined) return fallback;
    if (Array.isArray(value) || !/^\d+$/.test(String(value))) invalid(`${field} is invalid.`);
    const parsed = Number(value); if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) invalid(`${field} is out of range.`); return parsed;
  };
  return { limit: number(query.limit, 'limit', 50, 50, 1), offset: number(query.offset, 'offset', 0, 100000, 0) };
}

export function validateExpectedVersion(value) {
  if (!Number.isSafeInteger(value) || value < 1) invalid('expectedVersion must be a positive integer.');
  return value;
}
