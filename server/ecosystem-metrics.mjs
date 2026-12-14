import { buildApiMetrics } from './api-metrics.mjs';
import { applyMeasurementAvailability } from './measurement-results.mjs';
import { apiServiceFilter, apiServiceKey, buildApiServices, reportServiceFilter } from './api-services.mjs';

export const ECOSYSTEM_PROJECT_LIMIT = 1000;
export const METRIC_SORT_FIELDS = Object.freeze(['pageviews','visitors','sessions','apiRequests','errorRate','successRate','p50Latency','p95Latency','bounceRate','avgDuration']);
const lexical = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const reported = state => state === 'connected' || state === 'synthetic';
function invalid(message) { throw new Error(`Invalid ecosystem metrics: ${message}`); }
function count(value) {
  if (!Number.isSafeInteger(value) || value < 0) invalid('counts must be non-negative safe integers');
  return value;
}
function add(left,right) {
  const result=left+right;
  if (!Number.isFinite(result) || result > Number.MAX_SAFE_INTEGER) invalid('sum exceeds safe numeric range');
  return result;
}
function canonicalPeriod(period) {
  if (!period || typeof period.start !== 'string' || typeof period.end !== 'string') invalid('period requires start and end timestamps');
  const start=new Date(period.start),end=new Date(period.end);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end) invalid('invalid period');
  return {start:start.toISOString(),end:end.toISOString()};
}
export function assertEcosystemProjectLimit(size) {
  if (size > ECOSYSTEM_PROJECT_LIMIT) {
    const error=new Error(`Narrow the filters to at most ${ECOSYSTEM_PROJECT_LIMIT} projects for aggregate or metric sorting.`);
    error.status=422;throw error;
  }
}

/** Stable metric ordering across the entire filtered set; missing values always sort last. */
export function compareProjectMetrics(left,right,field,direction='asc') {
  if (!METRIC_SORT_FIELDS.includes(field) || !['asc','desc'].includes(direction)) invalid('unsupported metric ordering');
  const value = item => {
    const normalized=applyMeasurementAvailability(item);
    const result=field === 'sessions' ? normalized.web?.sessions : normalized.metrics[field];
    if (result === null) return null;
    if (typeof result !== 'number' || !Number.isFinite(result) || result < 0) invalid('invalid sort value');
    return result;
  };
  const a=value(left),b=value(right);
  if (a === null && b !== null) return 1;
  if (b === null && a !== null) return -1;
  return (a === null || a === b ? 0 : (a < b ? -1 : 1)*(direction === 'asc' ? 1 : -1)) || lexical(left.project.id,right.project.id);
}

/** Inputs are internal envelopes: {overview, apiRows, webTotals:{sessions,bounces,totalDuration}|null}. */
export function buildEcosystemMetrics(entries,{period,service}={}) {
  if (!Array.isArray(entries)) invalid('entries must be an array');
  assertEcosystemProjectLimit(entries.length);
  const selectedPeriod=canonicalPeriod(period);
  const filter=apiServiceFilter(service),apiServices=[];
  const coverage={selectedProjects:entries.length,webReported:0,apiReported:0,webUnknown:0,apiUnknown:0,webSynthetic:0,apiSynthetic:0,syntheticProjects:0,sessionsReported:0,sessionMetricsReported:0,unattributedRequests:0,serviceAttributionUnknownProjects:0,serviceAttributionScope:'unfiltered-api-catalogs-for-selected-projects-and-period'};
  const totals={pageviews:0,visitorEstimateSum:0,sessions:0,bounces:0,totalDuration:0,weightedSessions:0};
  const breakdowns=Object.fromEntries(['countries','devices','browsers','referrers','pages'].map(key=>[key,new Map()]));
  const seen=new Set(),allApiRows=[];
  for (const entry of entries) {
    const overview=applyMeasurementAvailability(entry?.overview);
    const id=overview.project?.id;
    if (reportServiceFilter(overview.filter).service !== filter.service) invalid('all projects must use the same API service filter');
    if (typeof id !== 'string' || !id || seen.has(id)) invalid('each project must have a distinct ID');
    seen.add(id);
    const currentPeriod=canonicalPeriod(overview.period);
    if (currentPeriod.start !== selectedPeriod.start || currentPeriod.end !== selectedPeriod.end) invalid('all projects must use the same reporting period');
    const webReported=reported(overview.sourceStatus.web),apiReported=reported(overview.sourceStatus.api);
    const catalog=overview.apiServiceCoverage ?? (filter.service === null && Array.isArray(entry.apiRows) ? buildApiServices(entry.apiRows).coverage : null);
    if (catalog) {
      const unattributed=count(catalog.unattributedRequests);
      if (unattributed > count(catalog.totalRequests)) invalid('unattributed coverage exceeds catalog requests');
      coverage.unattributedRequests=add(coverage.unattributedRequests,unattributed);
    } else coverage.serviceAttributionUnknownProjects++;
    const webSynthetic=overview.sourceStatus.web === 'synthetic',apiSynthetic=overview.sourceStatus.api === 'synthetic';
    coverage.webReported+=Number(webReported);coverage.apiReported+=Number(apiReported);
    coverage.webSynthetic+=Number(webSynthetic);coverage.apiSynthetic+=Number(apiSynthetic);
    coverage.syntheticProjects+=Number(webSynthetic || apiSynthetic);
    if (webReported) {
      totals.pageviews=add(totals.pageviews,count(overview.metrics.pageviews));
      totals.visitorEstimateSum=add(totals.visitorEstimateSum,count(overview.metrics.visitors));
      if (!webSynthetic && overview.web?.sessions !== null && overview.web?.sessions !== undefined) {
        const sessions=count(overview.web.sessions);
        totals.sessions=add(totals.sessions,sessions);coverage.sessionsReported++;
        if (entry.webTotals !== null && entry.webTotals !== undefined) {
          const raw=entry.webTotals;
          if (count(raw.sessions) !== sessions || count(raw.bounces) > sessions) invalid('incompatible session totals');
          if (typeof raw.totalDuration !== 'number' || !Number.isFinite(raw.totalDuration) || raw.totalDuration < 0 || raw.totalDuration > Number.MAX_SAFE_INTEGER) invalid('invalid session duration total');
          totals.weightedSessions=add(totals.weightedSessions,sessions);
          totals.bounces=add(totals.bounces,raw.bounces);totals.totalDuration=add(totals.totalDuration,raw.totalDuration);
          coverage.sessionMetricsReported++;
        }
      }
      for (const key of Object.keys(breakdowns)) {
        const rows=overview[key] ?? overview.web?.[key] ?? [];
        if (!Array.isArray(rows)) invalid('breakdowns must be arrays');
        for (const row of rows) {
          const name=key === 'pages' ? row?.path : row?.name;
          const events=key === 'pages' ? row?.views : row?.events;
          if (typeof name !== 'string' || !name || name.length > 1023) invalid('invalid breakdown label');
          breakdowns[key].set(name,add(breakdowns[key].get(name) ?? 0,count(events)));
        }
      }
    }
    if (apiReported) {
      if (filter.service !== null && (!Array.isArray(entry.apiRows) || entry.apiRows.some(row=>apiServiceKey(row.service) !== filter.service))) invalid('API rows do not match the selected service');
      const api=buildApiMetrics(entry.apiRows);
      if (api.apiRequests !== overview.metrics.apiRequests) invalid('API rows must match the project request total');
      for (const item of buildApiServices(entry.apiRows).services) apiServices.push({projectId:id,...item});
      for (const row of entry.apiRows) allApiRows.push(row);
    }
  }
  coverage.webUnknown=entries.length-coverage.webReported;coverage.apiUnknown=entries.length-coverage.apiReported;
  const api=coverage.apiReported ? buildApiMetrics(allApiRows) : null;
  const metrics={
    pageviews:coverage.webReported ? totals.pageviews : null,
    visitorEstimateSum:coverage.webReported ? totals.visitorEstimateSum : null,
    sessions:coverage.sessionsReported ? totals.sessions : null,
    bounceRate:coverage.sessionMetricsReported ? (totals.weightedSessions ? totals.bounces/totals.weightedSessions*100 : 0) : null,
    avgDuration:coverage.sessionMetricsReported ? (totals.weightedSessions ? totals.totalDuration/totals.weightedSessions : 0) : null,
    ...Object.fromEntries(['apiRequests','errorRate','successRate','p50Latency','p95Latency'].map(key=>[key,api?.[key] ?? null])),
  };
  const merged=Object.fromEntries(Object.entries(breakdowns).map(([key,counts])=>[key,[...counts].map(([name,events])=>key === 'pages' ? {path:name,views:events} : {name,events}).sort((a,b)=>(b.events ?? b.views)-(a.events ?? a.views) || lexical(a.name ?? a.path,b.name ?? b.path))]));
  return {
    scope:'reported-projects-only',period:selectedPeriod,filter,metrics,statusCodes:api?.statusCodes ?? [],...merged,coverage,
    apiServices:apiServices.sort((a,b)=>b.apiRequests-a.apiRequests || lexical(a.projectId,b.projectId) || lexical(a.key,b.key)),
    partial:{web:coverage.webReported < entries.length,api:coverage.apiReported < entries.length,sessions:coverage.sessionsReported < entries.length,sessionMetrics:coverage.sessionMetricsReported < entries.length,serviceAttribution:coverage.unattributedRequests > 0 || coverage.serviceAttributionUnknownProjects > 0},
    limitations:[
      'Unknown sources are excluded, not counted as measured zero. Synthetic fixtures are included only when explicitly marked by source coverage.',
      'visitorEstimateSum sums property-level estimates; it is not deduplicated global unique people.',
      'Session rates use only compatible known session totals. Synthetic session weights are unknown and excluded.',
      'Latency merges all included request histograms; counter-only observations make latency unknown. Bucket bounds are estimates, not exact percentiles.',
      'These reports do not establish genuine adoption, complete collection, or independent traffic verification.',
    ],
  };
}
