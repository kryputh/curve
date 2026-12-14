import { buildApiMetrics } from './api-metrics.mjs';

export const UNATTRIBUTED_SERVICE = ':unattributed';
const pattern=/^[a-zA-Z0-9_.-]{1,80}$/;
const lexical=(a,b)=>a < b ? -1 : a > b ? 1 : 0;
export class ApiServiceQueryError extends Error { status=400; }

/** Undefined means all services. The reserved token addresses legacy unknown attribution. */
export function parseApiService(value) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || (value !== UNATTRIBUTED_SERVICE && !pattern.test(value))) throw new ApiServiceQueryError('service must be a 1–80 character service name or :unattributed.');
  return value;
}

export function apiServiceKey(value) {
  if (value === undefined || value === null || value === '') return UNATTRIBUTED_SERVICE;
  if (typeof value !== 'string' || !pattern.test(value)) throw new Error('Invalid stored API service.');
  return value;
}

export function apiServiceFilter(value) {
  const service=parseApiService(value);
  return {service:service ?? null,apiScope:service === undefined ? 'all-services' : 'selected-service',webScope:'all-project-web-traffic'};
}

/** Normalize supplied report context before carrying it across report boundaries. */
export function reportServiceFilter(filter) {
  if (filter === undefined) return apiServiceFilter();
  if (!filter || typeof filter !== 'object' || Array.isArray(filter)) throw new ApiServiceQueryError('Invalid report service filter.');
  const normalized=apiServiceFilter(filter.service === null ? undefined : filter.service);
  if (filter.apiScope !== undefined && filter.apiScope !== normalized.apiScope || filter.webScope !== undefined && filter.webScope !== normalized.webScope) throw new ApiServiceQueryError('Inconsistent report service scope.');
  return normalized;
}

export function filterApiServices(rows,service) {
  if (!Array.isArray(rows)) throw new Error('API service rows must be an array.');
  const selected=parseApiService(service);
  return rows.filter(row=>{const key=apiServiceKey(row?.service);return selected === undefined || key === selected;});
}

/** Carry only checked count/scope fields into durable reports, never arbitrary input properties. */
export function validateApiServiceCoverage(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid API service coverage.');
  const fields=['observedServices','attributedServices','totalRequests','unattributedRequests','attributedRequests'];
  for (const field of fields) if (!Number.isSafeInteger(value[field]) || value[field] < 0) throw new Error('Invalid API service coverage count.');
  if (value.attributedServices > value.observedServices || value.attributedRequests + value.unattributedRequests !== value.totalRequests || value.scope !== 'selected-period-observations') throw new Error('Inconsistent API service coverage.');
  return {...Object.fromEntries(fields.map(field=>[field,value[field]])),scope:value.scope};
}

/** Catalog of observed services, never a configured/deployed service registry. */
export function buildApiServices(rows) {
  const groups=new Map();
  for (const row of filterApiServices(rows)) {
    const key=apiServiceKey(row.service),group=groups.get(key) ?? [];
    group.push(row);groups.set(key,group);
  }
  const summary=buildApiMetrics(rows);
  const services=[...groups].map(([key,observations])=>({
    key,service:key === UNATTRIBUTED_SERVICE ? null : key,...buildApiMetrics(observations),
  })).sort((a,b)=>b.apiRequests-a.apiRequests || lexical(a.key,b.key));
  const unattributed=services.find(service=>service.key === UNATTRIBUTED_SERVICE)?.apiRequests ?? 0;
  return {services,coverage:{observedServices:services.length,attributedServices:services.filter(service=>service.service !== null).length,totalRequests:summary.apiRequests,unattributedRequests:unattributed,attributedRequests:summary.apiRequests-unattributed,scope:'selected-period-observations'}};
}
