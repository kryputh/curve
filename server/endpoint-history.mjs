import { normalizeHttpMethod, normalizePath } from './core.mjs';
import { buildApiMetrics } from './api-metrics.mjs';
import { apiServiceKey, parseApiService, UNATTRIBUTED_SERVICE } from './api-services.mjs';
import { parseEndpointQuery, UNATTRIBUTED_METHOD } from './api-endpoints.mjs';
import { rawRetentionPolicy } from './workspace-settings.mjs';

export const ENDPOINT_HISTORY_LIMIT = 50000;
// Compatibility constant: projects without settings retain the existing 8-day default.
export const ENDPOINT_RAW_RETENTION_MS = 192 * 3600000;
const intervalMs = 30 * 60000, dayMs = 24 * 3600000;
export class EndpointHistoryQueryError extends Error { status = 400; }
const allowed = new Set(['path','day','service','method','latencyThresholdMs']);
function invalid(message) { throw new EndpointHistoryQueryError(message); }
function clockTime(now) {
  const value = now instanceof Date ? now.getTime() : NaN;
  if (!Number.isFinite(value)) throw new Error('Invalid endpoint history clock.');
  return value;
}

/** The default is the preceding 24 hours, captured once; day selects a UTC calendar day. */
export function parseEndpointHistoryQuery(query = {}, now = new Date(), project = {}) {
  const asOf = clockTime(now);
  if (!query || typeof query !== 'object' || Array.isArray(query)) invalid('Endpoint history query must be an object.');
  for (const key of Object.keys(query)) {
    if (!allowed.has(key)) invalid(`Unsupported endpoint history parameter: ${key}.`);
    if (query[key] !== undefined && !['string','number'].includes(typeof query[key])) invalid(`${key} must be scalar.`);
  }
  if (typeof query.path !== 'string' || !query.path || query.path.length > 1023 || normalizePath(query.path) !== query.path) invalid('path must be a canonical privacy-minimized endpoint path.');
  let start = asOf-dayMs, end = asOf, mode = 'rolling-24h';
  if (query.day !== undefined) {
    if (typeof query.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(query.day)) invalid('day must be a UTC YYYY-MM-DD date.');
    start = Date.parse(query.day+'T00:00:00.000Z');
    if (!Number.isFinite(start) || new Date(start).toISOString().slice(0,10) !== query.day) invalid('day must be a valid UTC calendar date.');
    end = start+dayMs; mode = 'utc-day';
    if (!Number.isFinite(end) || !Number.isFinite(new Date(end).getTime())) invalid('Invalid endpoint history day.');
  }
  const {method,latencyThresholdMs} = parseEndpointQuery({method:query.method,latencyThresholdMs:query.latencyThresholdMs});
  const retention=rawRetentionPolicy(project,now);
  return {path:query.path,service:parseApiService(query.service),method,latencyThresholdMs,start:new Date(start),end:new Date(end),mode,asOf:new Date(asOf),retentionHours:retention.hours,knownHistoryFloor:retention.knownFloor,retentionFloor:retention.availableFrom};
}

/** Keep legacy missing/invalid dimensions unattributed, matching the retained rollup migration. */
export function historyServiceKey(value) {
  try { return apiServiceKey(value); } catch { return UNATTRIBUTED_SERVICE; }
}
export function historyMethodKey(value) { return normalizeHttpMethod(value) ?? UNATTRIBUTED_METHOD; }

function summarize(rows) {
  const metrics = buildApiMetrics(rows);
  const errors = rows.reduce((total,row)=>total+(row.status >= 400 ? row.count : 0),0);
  return {requests:metrics.apiRequests,errors,successes:metrics.apiRequests-errors,errorRate:metrics.apiRequests ? metrics.errorRate : null,successRate:metrics.successRate,p95Latency:metrics.p95Latency};
}
const unknown = () => ({requests:null,errors:null,successes:null,errorRate:null,successRate:null,p95Latency:null});
function health(metrics,threshold) {
  if (metrics.errors > 0) return 'errors';
  if (!metrics.requests || metrics.p95Latency === null) return 'unknown';
  return metrics.p95Latency > threshold ? 'elevated-latency' : 'healthy';
}

/** Bin retained deduplicated delta summaries at observation time, never inferred request uptime. */
export function buildEndpointHistory(rows, query, {now = new Date(),project = {},truncated = false,synthetic = false,unavailable = false} = {}) {
  const parsed = parseEndpointHistoryQuery(query,now,project), asOf = parsed.asOf.getTime(), start = parsed.start.getTime(), end = parsed.end.getTime(), floor = parsed.retentionFloor.getTime();
  if (!Array.isArray(rows) || rows.length > ENDPOINT_HISTORY_LIMIT || [truncated,synthetic,unavailable].some(value=>typeof value !== 'boolean')) throw new Error('Invalid endpoint history source.');
  // Validate counts/histograms even if filters or availability would otherwise hide them.
  buildApiMetrics(rows);
  const bins = Array.from({length:48},()=>[]), selected = [], seen = new Set();
  let unattributedServiceRows = 0, unattributedMethodRows = 0;
  for (const row of rows) {
    if (row.type !== 'api' || row.source === 'synthetic' || typeof row.timestamp !== 'string' || !Number.isFinite(Date.parse(row.timestamp))) throw new Error('Invalid endpoint history observation.');
    if (row.id !== undefined) {
      if (typeof row.id !== 'string' || !row.id || seen.has(row.id)) throw new Error('Repeated endpoint history observation.');
      seen.add(row.id);
    }
    const timestamp = Date.parse(row.timestamp), service = historyServiceKey(row.service), method = historyMethodKey(row.method);
    if (timestamp < start || timestamp >= end || timestamp > asOf || timestamp < floor || row.path !== parsed.path || parsed.service !== undefined && service !== parsed.service || parsed.method !== undefined && method !== parsed.method) continue;
    if (service === UNATTRIBUTED_SERVICE) unattributedServiceRows++;
    if (method === UNATTRIBUTED_METHOD) unattributedMethodRows++;
    selected.push(row); bins[Math.floor((timestamp-start)/intervalMs)].push(row);
  }
  const slots = bins.map((observations,index)=>{
    const left = start+index*intervalMs, right = left+intervalMs;
    const future = left >= asOf, expired = right <= floor, partial = left < asOf && right > asOf, retentionPartial = left < floor && right > floor;
    const state = unavailable ? 'unavailable' : synthetic ? 'synthetic-unavailable' : future ? 'future' : expired ? 'outside-raw-retention' : truncated ? 'truncated' : retentionPartial ? 'partial-raw-retention' : observations.length ? 'observed' : 'missing-observations';
    const observed = observations.length && !unavailable && !synthetic && !future && !expired ? summarize(observations) : null;
    const measured = observed && !truncated && !retentionPartial;
    return {start:new Date(left).toISOString(),end:new Date(right).toISOString(),state,partial,retentionPartial,observedThrough:future ? null : new Date(Math.min(right,asOf)).toISOString(),observationCount:observed ? observations.length : null,...(measured ? observed : unknown()),observedContribution:observed && !measured ? {requests:observed.requests,errors:observed.errors,successes:observed.successes} : null,health:measured ? health(observed,parsed.latencyThresholdMs) : 'unknown'};
  });
  const sourceUnavailable = unavailable || synthetic, observed = sourceUnavailable ? null : summarize(selected);
  const complete = !sourceUnavailable && !truncated && start >= floor && end <= asOf;
  return {
    sourceStatus:unavailable ? 'unavailable' : synthetic ? 'synthetic' : truncated ? 'partial' : selected.length ? 'connected' : 'awaiting-data',
    period:{start:parsed.start.toISOString(),end:parsed.end.toISOString(),mode:parsed.mode,endExclusive:true},asOf:parsed.asOf.toISOString(),intervalMinutes:30,slots,
    filter:{path:parsed.path,service:parsed.service ?? null,method:parsed.method ?? null},
    summary:{totalRequests:null,observedRequests:selected.length ? observed?.requests ?? null : null,scope:'retained-selected-observation-summaries'},
    rawCoverage:{retentionHours:parsed.retentionHours,retentionFloor:parsed.retentionFloor.toISOString(),knownHistoryFloor:parsed.knownHistoryFloor?.toISOString()??null,sourceLimit:ENDPOINT_HISTORY_LIMIT,loadedObservations:sourceUnavailable ? null : rows.length,selectedObservations:sourceUnavailable ? null : selected.length,truncated,queryWindowFullyRetained:complete,collectionCompleteness:'not-established',unattributedServiceObservations:sourceUnavailable ? null : unattributedServiceRows,unattributedMethodObservations:sourceUnavailable ? null : unattributedMethodRows},
    policy:{name:'observed-endpoint-policy',errorStatuses:'400-599',latencyThresholdMs:parsed.latencyThresholdMs,latencyRule:'p95Latency > latencyThresholdMs',scope:'observed-delta-summaries-only'},
    units:{requests:'requests',errors:'requests',successes:'requests',errorRate:'percent',successRate:'percent',p95Latency:'milliseconds'},
    limitations:['Slots assign authenticated delta summaries to their exporter observation timestamp; requests are not spread across inferred intervals.','Missing observations are unknown, not measured zero or uptime. Healthy means only the observed error/latency policy; no SLA or availability is measured.',`Raw API retention is ${parsed.retentionHours} hours, bounded by the known historical floor; extending retention does not backfill expired intervals. Daily aggregates cannot reconstruct missing intervals.`,'Truncated or partly expired slots expose only observed count contributions; rates, latency and full-slot counts remain unknown.','Histograms use the existing compatible-boundary merged upper-bound percentile; counter-only, incompatible or unbounded results remain null.'],
  };
}
