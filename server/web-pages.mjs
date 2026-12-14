import { normalizePath } from './core.mjs';
import { reportingPeriod } from './reporting-period.mjs';

export const WEB_PAGE_SOURCE_LIMIT = 1000;
export class WebPageQueryError extends Error { status = 400; }
const fields = new Set(['days','from','to','limit','offset','search','sort','direction']);
const sorts = ['path','views','visitors','visits','bounceRate','avgDuration'];
const lexical = (a,b) => a < b ? -1 : a > b ? 1 : 0;
function invalid(message) { throw new WebPageQueryError(message); }
function integer(value,min,max,fallback,field) {
  if (value === undefined) return fallback;
  if (!['number','string'].includes(typeof value) || typeof value === 'string' && !/^(0|[1-9]\d*)$/.test(value)) invalid(`${field} must be an integer.`);
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) invalid(`${field} is outside its allowed range.`);
  return number;
}

/** Strict controls; date semantics reuse the application's UTC reporting periods. */
export function parseWebPageQuery(query = {}, now = new Date()) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) invalid('Page query must be an object.');
  for (const key of Object.keys(query)) {
    if (!fields.has(key)) invalid(`Unsupported page parameter: ${key}.`);
    if (query[key] !== undefined && !['string','number'].includes(typeof query[key])) invalid(`${key} must be scalar.`);
  }
  if (query.days !== undefined && ![1,7,30,90,365,731].includes(integer(query.days,1,731,undefined,'days'))) invalid('days must be a supported reporting preset.');
  reportingPeriod(query, now);
  if (query.search !== undefined && (typeof query.search !== 'string' || query.search.length > 120)) invalid('search must be at most 120 characters.');
  const sort = query.sort ?? 'views', direction = query.direction ?? 'desc';
  if (!sorts.includes(sort) || !['asc','desc'].includes(direction)) invalid('Unsupported page ordering.');
  return {limit:integer(query.limit,1,50,25,'limit'),offset:integer(query.offset,0,100000,0,'offset'),search:query.search?.trim() || null,sort,direction};
}

function count(value) {
  const raw = value && typeof value === 'object' && !Array.isArray(value) && Object.hasOwn(value,'value') ? value.value : value;
  // Do not round decimal strings or integers beyond IEEE-754's exact range.
  if (typeof raw === 'string' && !/^\d+$/.test(raw)) throw new Error('Invalid page source count.');
  if (!['number','string'].includes(typeof raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) < 0) throw new Error('Invalid page source count.');
  return Number(raw);
}

/** Pure normalization of the pinned Umami expanded-path response, including its limitations. */
export function buildWebPages(rows, query = {}, {truncated = false} = {}) {
  const parsed = parseWebPageQuery(query);
  if (!Array.isArray(rows) || rows.length > WEB_PAGE_SOURCE_LIMIT || typeof truncated !== 'boolean') throw new Error('Invalid page source response.');
  const groups = new Map(), rawNames = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || typeof row.name !== 'string' || !row.name || row.name.length > 2048 || rawNames.has(row.name)) throw new Error('Invalid or repeated page source row.');
    rawNames.add(row.name);
    const views = count(row.pageviews), visitors = count(row.visitors), visits = count(row.visits);
    // These are literal zero placeholders in Umami v3.5.0, never measured values.
    if (count(row.bounces) !== 0 || count(row.totaltime) !== 0 || visitors > views || visits > views || visitors > visits) throw new Error('Invalid expanded page source metrics.');
    const path = normalizePath(row.name), prior = groups.get(path);
    if (prior) {
      if (!Number.isSafeInteger(prior.views + views)) throw new Error('Page views exceed the safe integer range.');
      prior.views += views;
      prior.visitors = null; prior.visits = null;
      prior.unavailable.visitors = prior.unavailable.visits = 'normalized-path-collision-unique-union-unavailable';
    } else groups.set(path,{
      path,name:path,views,visitors,visits,bounceRate:null,avgDuration:null,
      unavailable:{visitors:null,visits:null,bounceRate:'pinned-source-does-not-measure-page-bounces',avgDuration:'pinned-source-does-not-measure-page-duration'},
    });
  }
  for (const page of groups.values()) {
    page.measurementScope = {views:truncated ? 'selected-source-contribution-lower-bound' : 'complete-normalized-path'};
    if (truncated) {
      // Omitted source paths may normalize into any included group, hiding a union.
      page.visitors = page.visits = null;
      page.unavailable.visitors = page.unavailable.visits = 'truncated-source-unique-union-unavailable';
    }
  }
  const selected = [...groups.values()].filter(row => !parsed.search || row.path.toLowerCase().includes(parsed.search.toLowerCase()));
  selected.sort((a,b) => {
    const left = a[parsed.sort], right = b[parsed.sort];
    if (left === null && right !== null) return 1;
    if (right === null && left !== null) return -1;
    return (typeof left === 'number' ? Math.sign(left-right) : lexical(left,right)) * (parsed.direction === 'asc' ? 1 : -1) || lexical(a.path,b.path);
  });
  const pages = selected.slice(parsed.offset,parsed.offset+parsed.limit);
  return {
    sourceStatus:'connected',pages,total:truncated ? null : selected.length,selectedTotal:selected.length,
    limit:parsed.limit,offset:parsed.offset,nextOffset:parsed.offset+pages.length < selected.length ? parsed.offset+pages.length : null,
    filter:{search:parsed.search},sort:{field:parsed.sort,direction:parsed.direction},
    coverage:{sourceRows:rows.length,sourceLimit:WEB_PAGE_SOURCE_LIMIT,truncated,scope:truncated ? 'bounded-source-subset' : 'all-source-paths',orderingScope:truncated ? 'bounded-source-subset' : 'all-matching-normalized-paths',completePagePerformance:false},
    units:{views:'pageviews',visitors:'estimated-unique-visitors',visits:'unique-visits',bounceRate:'percent',avgDuration:'seconds'},
    limitations:['Visitor estimates are not verified people.','Unique visitors and visits are unknown when privacy normalization merges source paths or the source is truncated.','Truncated-source views are selected-source contributions and lower bounds for normalized paths.','Pinned Umami expanded path metrics return placeholder zeros for bounces and duration; Curve reports null rather than measured zero.','No page titles or raw query strings are returned.'],
  };
}

export function unavailableWebPages(status, query = {}) {
  if (!['not-configured','unavailable','synthetic'].includes(status)) throw new Error('Invalid page availability state.');
  const parsed = parseWebPageQuery(query);
  return {sourceStatus:status,pages:[],total:null,selectedTotal:null,limit:parsed.limit,offset:parsed.offset,nextOffset:null,filter:{search:parsed.search},sort:{field:parsed.sort,direction:parsed.direction},coverage:{sourceRows:null,sourceLimit:WEB_PAGE_SOURCE_LIMIT,truncated:false,scope:'unavailable',orderingScope:'unavailable',completePagePerformance:false},unavailable:status === 'synthetic' ? 'synthetic-project-has-no-collected-page-detail' : status};
}
