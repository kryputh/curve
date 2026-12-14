import { buildApiMetrics } from './api-metrics.mjs';
import { apiServiceKey, parseApiService, UNATTRIBUTED_SERVICE } from './api-services.mjs';
import { normalizeHttpMethod } from './core.mjs';

export const UNATTRIBUTED_METHOD=':unattributed';
export class ApiEndpointQueryError extends Error {status=400;}
const keys=new Set(['days','from','to','service','method','status','health','search','limit','offset','sort','direction','latencyThresholdMs']);
const sorts=['path','requests','p95Latency','errorRate','lastSeenAt'];
const healthStates=['healthy','errors','elevated-latency','unknown'];
const healthScope='all-statuses-in-selected-service/method/window';
const lexical=(a,b)=>a < b ? -1 : a > b ? 1 : 0;
function invalid(message) {throw new ApiEndpointQueryError(message);}
function integer(value,minimum,maximum,fallback,field) {
  if (value === undefined) return fallback;
  if ((typeof value !== 'string' && typeof value !== 'number') || (typeof value === 'string' && !/^(0|[1-9]\d*)$/.test(value))) invalid(`${field} must be an integer.`);
  const number=Number(value);
  if (!Number.isSafeInteger(number) || number < minimum || number > maximum) invalid(`${field} is outside its allowed range.`);
  return number;
}
export function parseEndpointMethod(value) {
  if (value === undefined || value === UNATTRIBUTED_METHOD) return value;
  const normalized=normalizeHttpMethod(value);
  if (!normalized) invalid('method must be a safe 1–32 character method token or :unattributed.');
  return normalized;
}
export function endpointMethodKey(value) {
  if (value === undefined || value === null || value === '') return UNATTRIBUTED_METHOD;
  const normalized=normalizeHttpMethod(value);
  if (!normalized) throw new Error('Invalid stored HTTP method.');
  return normalized;
}

/** Whitelisted controls for this endpoint resource; no SQL sort/filter interpolation. */
export function parseEndpointQuery(query={}) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) invalid('Endpoint query must be an object.');
  for (const key of Object.keys(query)) {
    if (!keys.has(key)) invalid(`Unsupported endpoint parameter: ${key}.`);
    if (Array.isArray(query[key]) || query[key] !== undefined && typeof query[key] !== 'string' && typeof query[key] !== 'number') invalid(`${key} must be scalar.`);
  }
  if (query.days !== undefined) {
    const days=integer(query.days,1,731,undefined,'days');
    if (![1,7,30,90,365,731].includes(days)) invalid('days must be a supported reporting preset.');
  }
  for (const field of ['from','to']) if (query[field] !== undefined) {
    if (typeof query[field] !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(query[field]) || !Number.isFinite(Date.parse(query[field]+'T00:00:00Z')) || new Date(query[field]+'T00:00:00Z').toISOString().slice(0,10) !== query[field]) invalid(`${field} must be a UTC calendar date.`);
  }
  if (query.from !== undefined || query.to !== undefined) {
    if (query.from === undefined || query.to === undefined || query.days !== undefined || query.from > query.to || Date.parse(query.to)-Date.parse(query.from) > 730*86400000) invalid('Use ordered from/to dates of at most 731 UTC days, or days.');
  }
  const service=parseApiService(query.service),method=parseEndpointMethod(query.method);
  let status=query.status;
  if (status !== undefined) {
    if (typeof status === 'number') status=String(integer(status,100,599,undefined,'status'));
    if (typeof status !== 'string' || !/^(?:[1-5]\d{2}|[1-5]xx|success|error)$/.test(status)) invalid('status must be 100–599, 1xx–5xx, success or error.');
  }
  const health=query.health;
  if (health !== undefined && !healthStates.includes(health)) invalid('health must be healthy, errors, elevated-latency or unknown.');
  if (query.search !== undefined && typeof query.search !== 'string') invalid('search must be a string.');
  const search=query.search?.trim() || undefined;
  if (search && search.length > 100) invalid('search must be at most 100 characters.');
  const sort=query.sort ?? 'requests',direction=query.direction ?? 'desc';
  if (!sorts.includes(sort) || !['asc','desc'].includes(direction)) invalid('Unsupported endpoint ordering.');
  let threshold=query.latencyThresholdMs ?? 500;
  if ((typeof threshold !== 'number' && typeof threshold !== 'string') || typeof threshold === 'string' && !/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(threshold)) invalid('latencyThresholdMs must be positive milliseconds.');
  threshold=Number(threshold);
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 60000) invalid('latencyThresholdMs must be greater than zero and at most 60000.');
  return {service,method,status,health,search,sort,direction,limit:integer(query.limit,1,100,25,'limit'),offset:integer(query.offset,0,100000,0,'offset'),latencyThresholdMs:threshold};
}

function matchesStatus(status,selected) {
  if (selected === undefined) return true;
  if (selected === 'success') return status < 400;
  if (selected === 'error') return status >= 400;
  if (/^[1-5]xx$/.test(selected)) return Math.floor(status/100) === Number(selected[0]);
  return status === Number(selected);
}
function classify(metrics,threshold) {
  if (metrics.errorRate > 0) return 'errors';
  if (!metrics.apiRequests || metrics.p95Latency === null) return 'unknown';
  return metrics.p95Latency > threshold ? 'elevated-latency' : 'healthy';
}
function lastSeen(rows) {
  let latest=null;
  for (const row of rows) {
    if (row.timestamp === undefined || row.timestamp === null) continue;
    if (typeof row.timestamp !== 'string' || !Number.isFinite(Date.parse(row.timestamp))) throw new Error('Invalid endpoint observation timestamp.');
    const value=new Date(row.timestamp).toISOString();
    if (latest === null || latest < value) latest=value;
  }
  return latest;
}
function periodValue(period) {
  if (!period || typeof period.start !== 'string' || typeof period.end !== 'string' || !Number.isFinite(Date.parse(period.start)) || !Number.isFinite(Date.parse(period.end)) || Date.parse(period.start) > Date.parse(period.end)) throw new Error('Invalid endpoint reporting period.');
  return {start:new Date(period.start).toISOString(),end:new Date(period.end).toISOString()};
}

/** Input rows are selected-period observations from the existing adapter. */
export function buildApiEndpoints(rows,query={}, {period}={}) {
  const parsed=parseEndpointQuery(query),selectedPeriod=periodValue(period);
  // Validate every source count/histogram before any filter can conceal invalid input or overflow.
  buildApiMetrics(rows);
  const serviceRows=[],groups=new Map();
  for (const row of rows) {
    const serviceKey=apiServiceKey(row.service),methodKey=endpointMethodKey(row.method);
    if (parsed.service !== undefined && parsed.service !== serviceKey) continue;
    serviceRows.push(row);
    if (parsed.method !== undefined && parsed.method !== methodKey) continue;
    const id=JSON.stringify([serviceKey,methodKey,row.path]);
    const group=groups.get(id) ?? {id,serviceKey,service:serviceKey === UNATTRIBUTED_SERVICE ? null : serviceKey,methodKey,method:methodKey === UNATTRIBUTED_METHOD ? null : methodKey,path:row.path,rows:[]};
    group.rows.push(row);groups.set(id,group);
  }
  const totalRequests=buildApiMetrics(serviceRows).apiRequests;
  const unattributedRequests=buildApiMetrics(serviceRows.filter(row=>endpointMethodKey(row.method) === UNATTRIBUTED_METHOD)).apiRequests;
  const results=[];
  for (const {rows:observations,...group} of groups.values()) {
    const full=buildApiMetrics(observations),health=classify(full,parsed.latencyThresholdMs);
    if (parsed.health !== undefined && parsed.health !== health) continue;
    if (parsed.search && ![group.path,group.service ?? '',group.method ?? ''].some(value=>value.toLowerCase().includes(parsed.search.toLowerCase()))) continue;
    const displayed=observations.filter(row=>matchesStatus(row.status,parsed.status));
    if (!displayed.length) continue;
    const metrics=buildApiMetrics(displayed);
    results.push({...group,requests:metrics.apiRequests,errorRate:metrics.errorRate,successRate:metrics.successRate,statusCodes:metrics.statusCodes,p50Latency:metrics.p50Latency,p95Latency:metrics.p95Latency,lastSeenAt:lastSeen(displayed),health});
  }
  results.sort((a,b)=>{
    const left=a[parsed.sort],right=b[parsed.sort];
    if (left === null && right !== null) return 1;
    if (right === null && left !== null) return -1;
    const order=left === right ? 0 : left < right ? -1 : 1;
    return order*(parsed.direction === 'asc'?1:-1) || lexical(a.serviceKey,b.serviceKey) || lexical(a.methodKey,b.methodKey) || lexical(a.path,b.path);
  });
  const endpoints=results.slice(parsed.offset,parsed.offset+parsed.limit);
  return {
    scope:'selected-period-api-endpoints',period:selectedPeriod,healthScope,
    policy:{name:'observed-endpoint-policy',precedence:['errors','unknown','elevated-latency','healthy'],errorStatuses:'400-599',latencyThresholdMs:parsed.latencyThresholdMs,latencyRule:'p95Latency > latencyThresholdMs',note:'Observed policy classification, not an SLA, availability guarantee or confidence score.'},
    filter:{service:parsed.service ?? null,method:parsed.method ?? null,status:parsed.status ?? null,health:parsed.health ?? null,search:parsed.search ?? null},
    coverage:{scope:'selected-service/all-methods/all-statuses/selected-window-before-other-filters',totalRequests,unattributedRequests,attributedRequests:totalRequests-unattributedRequests,partial:unattributedRequests > 0},
    sort:{field:parsed.sort,direction:parsed.direction},total:results.length,limit:parsed.limit,offset:parsed.offset,nextOffset:parsed.offset+endpoints.length<results.length?parsed.offset+endpoints.length:null,endpoints,
  };
}
