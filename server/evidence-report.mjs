import { digest } from './core.mjs';
import { applyMeasurementAvailability } from './measurement-results.mjs';
import { reportServiceFilter, validateApiServiceCoverage } from './api-services.mjs';

const LIMITATIONS = [
  'Integrity is not proof of genuine users. Tenant instrumentation can fabricate or omit telemetry.',
  'Demo projects contain synthetic fixtures. No SCF endorsement, adoption or compliance certification is implied.',
  'Live Umami response is an upstream snapshot. No immutable external timestamp or independent signature is provided.',
  'Local prototype: no production identity provider, no proven availability SLA and no production scale benchmark.',
];

function invalid(message) {
  throw new Error(`Invalid evidence input: ${message}`);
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

function safeCount(value, field, { nullable = false } = {}) {
  if (nullable && value === null) return null;
  if (!Number.isSafeInteger(value) || value < 0) invalid(`${field} must be a non-negative safe integer`);
  return value;
}

function finiteNonNegative(value, field, { nullable = false, maximum } = {}) {
  if (nullable && value === null) return value;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (maximum !== undefined && value > maximum)) {
    invalid(`${field} must be a finite non-negative number`);
  }
  return value;
}

function validDate(value, field) {
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) invalid(`${field} must be a valid ISO date`);
    return value.toISOString();
  }
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) invalid(`${field} must be a valid ISO date`);
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== value) invalid(`${field} must be a valid ISO date`);
  return value;
}

function validPeriod(period) {
  object(period, 'period');
  const start = validDate(period.start, 'period.start');
  const end = validDate(period.end, 'period.end');
  if (new Date(start).getTime() > new Date(end).getTime()) invalid('period.start must not be after period.end');
  return { start, end };
}

function cleanProject(project) {
  object(project, 'project');
  const required = { id: 'string', name: 'string', domain: 'string' };
  for (const [field, type] of Object.entries(required)) {
    if (typeof project[field] !== type || !project[field]) invalid(`project.${field} is required`);
  }
  const createdAt = validDate(project.createdAt, 'project.createdAt');
  if (!['mainnet', 'testnet'].includes(project.network)) invalid('project.network is invalid');
  if (typeof project.isDemo !== 'boolean') invalid('project.isDemo is invalid');
  if (project.umamiWebsiteId !== undefined && project.umamiWebsiteId !== null && typeof project.umamiWebsiteId !== 'string') invalid('project.umamiWebsiteId is invalid');
  if (project.enrollment !== undefined && !['approved', 'pending'].includes(project.enrollment)) invalid('project.enrollment is invalid');

  const result = {};
  for (const field of ['id', 'name', 'domain', 'network', 'isDemo', 'createdAt', 'umamiWebsiteId', 'enrollment']) {
    if (Object.hasOwn(project, field) && project[field] !== undefined) result[field] = field === 'createdAt' ? createdAt : project[field];
  }
  return result;
}

function cleanMetrics(metrics) {
  object(metrics, 'metrics');
  for (const field of ['pageviews', 'visitors', 'apiRequests', 'acceptedEvents']) safeCount(metrics[field], `metrics.${field}`, { nullable: true });
  for (const field of ['excludedEvents', 'activeDays']) safeCount(metrics[field], `metrics.${field}`);
  for (const field of ['errorRate', 'successRate', 'bounceRate']) finiteNonNegative(metrics[field], `metrics.${field}`, { maximum: 100, nullable: true });
  finiteNonNegative(metrics.avgDuration, 'metrics.avgDuration', { nullable: true });
  finiteNonNegative(metrics.p50Latency, 'metrics.p50Latency', { nullable: true });
  finiteNonNegative(metrics.p95Latency, 'metrics.p95Latency', { nullable: true });
  return {
    pageviews: metrics.pageviews,
    visitors: metrics.visitors,
    apiRequests: metrics.apiRequests,
    acceptedEvents: metrics.acceptedEvents,
    excludedEvents: metrics.excludedEvents,
    errorRate: metrics.errorRate,
    successRate: metrics.successRate,
    p50Latency: metrics.p50Latency,
    p95Latency: metrics.p95Latency,
    activeDays: metrics.activeDays,
    bounceRate: metrics.bounceRate,
    avgDuration: metrics.avgDuration,
  };
}

function cleanStatusCodes(statusCodes) {
  if (!Array.isArray(statusCodes)) invalid('statusCodes must be an array');
  const seen = new Set();
  return statusCodes.map((item, index) => {
    object(item, `statusCodes[${index}]`);
    if (!Number.isInteger(item.status) || item.status < 100 || item.status > 599 || seen.has(item.status)) invalid(`statusCodes[${index}].status is invalid`);
    seen.add(item.status);
    return { status: item.status, count: safeCount(item.count, `statusCodes[${index}].count`) };
  });
}

function cleanQuality(quality) {
  object(quality, 'quality');
  for (const field of ['duplicate', 'invalid', 'coverageDays']) safeCount(quality[field], `quality.${field}`);
  for (const field of ['bot', 'accepted']) safeCount(quality[field], `quality.${field}`, { nullable: true });
  const lastEventAt = quality.lastEventAt === null ? null : validDate(quality.lastEventAt, 'quality.lastEventAt');
  if (typeof quality.scope !== 'string') invalid('quality.scope is invalid');
  const result = {
    duplicate: quality.duplicate,
    bot: quality.bot,
    invalid: quality.invalid,
    accepted: quality.accepted,
    coverageDays: quality.coverageDays,
    lastEventAt,
    scope: quality.scope,
  };
  if (quality.webGate !== undefined) {
    object(quality.webGate, 'quality.webGate');
    result.webGate = {};
    for (const field of ['forwarded', 'suspectedBots', 'rateLimited', 'upstreamErrors']) {
      result.webGate[field] = safeCount(quality.webGate[field], `quality.webGate.${field}`);
    }
  }
  return result;
}

function cleanWeb(web, sourceStatus) {
  if (!web || typeof web !== 'object' || Array.isArray(web)) return { sessions: null };
  if (web.sessions === undefined || web.sessions === null) {
    if (sourceStatus.web === 'connected' && web.sessions === null) invalid('web.sessions must be a non-negative safe integer for a connected source');
    return { sessions: null };
  }
  return { sessions: safeCount(web.sessions, 'web.sessions') };
}

function cleanMethodology(methodology) {
  object(methodology, 'methodology');
  if (typeof methodology.version !== 'string' || !Array.isArray(methodology.notes) || !methodology.notes.every(note => typeof note === 'string')) invalid('methodology is invalid');
  return { version: methodology.version, notes: [...methodology.notes] };
}

function cleanSourceStatus(sourceStatus) {
  object(sourceStatus, 'sourceStatus');
  const web = ['synthetic', 'connected', 'not-configured', 'unavailable'];
  const api = ['synthetic', 'connected', 'awaiting-data'];
  if (!web.includes(sourceStatus.web) || !api.includes(sourceStatus.api)) invalid('sourceStatus is invalid');
  return { web: sourceStatus.web, api: sourceStatus.api };
}

function generatedAtValue(value) {
  return validDate(value, 'generatedAt');
}

function validatedSeries(overview) {
  const period = validPeriod(overview.period);
  if (!Array.isArray(overview.series)) invalid('series must be an array');
  const startDay = period.start.slice(0, 10);
  const endDay = period.end.slice(0, 10);
  const seen = new Set();
  const series = overview.series.map((row, index) => {
    object(row, `series[${index}]`);
    if (typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) invalid(`series[${index}].date is invalid`);
    const date = new Date(`${row.date}T00:00:00.000Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== row.date || row.date < startDay || row.date > endDay || seen.has(row.date)) invalid(`series[${index}].date is outside the period or duplicated`);
    seen.add(row.date);
    return { date: row.date, web: safeCount(row.web, `series[${index}].web`, { nullable: true }), api: safeCount(row.api, `series[${index}].api`, { nullable: true }) };
  });
  return { period, series };
}

/** Build the privacy-minimized evidence payload and its reproducible digest. */
export function buildEvidenceReport(overview, { generatedAt } = {}) {
  const available = availableOverview(overview);
  const period = validPeriod(available.period);
  const report = {
    schemaVersion: 'curve-evidence/1',
    generatedAt: generatedAtValue(generatedAt),
    project: cleanProject(available.project),
    ...(available.filter !== undefined && {filter:reportServiceFilter(available.filter)}),
    ...(available.apiServiceCoverage !== undefined && {apiServiceCoverage:validateApiServiceCoverage(available.apiServiceCoverage)}),
    period,
    metrics: cleanMetrics(available.metrics),
    statusCodes: cleanStatusCodes(available.statusCodes),
    quality: cleanQuality(available.quality),
    methodology: cleanMethodology(available.methodology),
    sourceStatus: cleanSourceStatus(available.sourceStatus),
    web: cleanWeb(available.web, available.sourceStatus),
    limitations: [...LIMITATIONS],
  };
  return { ...report, digest: digest(report) };
}

/** Build the existing daily metrics CSV from a calculated overview. */
export function buildMetricsCsv(overview) {
  const available = availableOverview(overview);
  const { series } = validatedSeries(available);
  const rows = series
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(row => `${row.date},${row.web ?? ''},${row.api ?? ''}`);
  return `date,pageviews,api_requests\r\n${rows.join('\r\n')}\r\n`;
}

