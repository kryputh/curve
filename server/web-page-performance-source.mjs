import { normalizePath } from './core.mjs';
import { WEB_PAGE_SOURCE_LIMIT } from './web-pages.mjs';
import { createUmamiReadOnlyExecutor } from './web-behaviour-source.mjs';
import { pagePerformanceCount } from './web-page-performance.mjs';

export const PAGE_PERFORMANCE_SOURCE_CONTRACT='umami-postgresql-v3.5.0-page-performance-v2';
// Raw source paths and source identity keys stay inside this adapter. The
// per-raw-path DISTINCT counts are never summed as unique normalized unions.
export const PAGE_PERFORMANCE_SQL=`
WITH window_pageviews AS (
  SELECT event_id,session_id,visit_id,url_path,created_at FROM website_event
  WHERE website_id=$1::uuid AND event_type=1 AND created_at >= $2::timestamptz AND created_at < $3::timestamptz
), page_counts AS (
  SELECT url_path,COUNT(*)::bigint AS views,COUNT(DISTINCT session_id)::bigint AS visitors,COUNT(DISTINCT visit_id)::bigint AS visits
  FROM window_pageviews GROUP BY url_path
), visit_context AS (
  SELECT e.event_id,e.visit_id,e.url_path,e.created_at FROM website_event e
  WHERE e.website_id=$1::uuid AND e.event_type=1 AND e.created_at < $3::timestamptz
    AND e.visit_id IN (SELECT visit_id FROM window_pageviews)
), visit_times AS (
  SELECT visit_id,MIN(created_at) AS first_at,MAX(created_at) AS last_at,COUNT(*)::bigint AS page_count
  FROM visit_context GROUP BY visit_id
), visit_cohorts AS (
  SELECT t.visit_id,t.first_at,t.last_at,t.page_count,
    CASE WHEN COUNT(DISTINCT c.url_path)=1 THEN MIN(c.url_path) ELSE NULL END AS landing_path
  FROM visit_times t JOIN visit_context c ON c.visit_id=t.visit_id AND c.created_at=t.first_at
  GROUP BY t.visit_id,t.first_at,t.last_at,t.page_count
), landing_counts AS (
  SELECT landing_path AS url_path,COUNT(*)::bigint AS landing_visits,
    COUNT(*) FILTER (WHERE last_at <= $3::timestamptz - INTERVAL '30 minutes')::bigint AS mature_landing_visits,
    COUNT(*) FILTER (WHERE last_at <= $3::timestamptz - INTERVAL '30 minutes' AND page_count=1)::bigint AS bounces
  FROM visit_cohorts WHERE first_at >= $2::timestamptz AND landing_path IS NOT NULL GROUP BY landing_path
), exposure_properties AS (
  SELECT e.event_id,e.url_path,e.event_name,COUNT(d.website_event_id) AS property_count,
    COUNT(*) FILTER (WHERE d.data_key='depth' AND d.data_type=2 AND d.number_value IN (0,25,50,75,100) AND d.string_value IS NULL AND d.date_value IS NULL) AS depths,
    COUNT(*) FILTER (WHERE d.data_key='activeVisibleMs' AND d.data_type=2 AND d.number_value >= 0 AND d.number_value <= 86400000
      AND d.number_value=TRUNC(d.number_value) AND d.string_value IS NULL AND d.date_value IS NULL) AS durations,
    MIN(d.number_value) FILTER (WHERE d.data_key='activeVisibleMs') AS active_visible_ms
  FROM website_event e LEFT JOIN event_data d ON d.website_event_id=e.event_id AND d.website_id=$1::uuid
  WHERE e.website_id=$1::uuid AND e.event_type=2 AND e.event_name IN ('curve_scroll_v1','curve_exposure_v2')
    AND e.created_at >= $2::timestamptz AND e.created_at < $3::timestamptz
  GROUP BY e.event_id,e.url_path,e.event_name
), exposure_classes AS (
  SELECT *,event_name='curve_exposure_v2' AND property_count=2 AND depths=1 AND durations=1 AS valid
  FROM exposure_properties
), duration_counts AS (
  SELECT url_path,COUNT(*)::bigint AS reported_exposures,
    COUNT(*) FILTER (WHERE valid AND active_visible_ms < 86400000)::bigint AS valid_duration_samples,
    COALESCE(SUM(active_visible_ms) FILTER (WHERE valid AND active_visible_ms < 86400000),0)::bigint AS duration_sum_ms,
    COUNT(*) FILTER (WHERE valid AND active_visible_ms=86400000)::bigint AS capped_duration_samples,
    COUNT(*) FILTER (WHERE event_name='curve_exposure_v2' AND NOT valid)::bigint AS invalid_duration_samples,
    COUNT(*) FILTER (WHERE event_name='curve_scroll_v1')::bigint AS legacy_duration_samples
  FROM exposure_classes GROUP BY url_path
), paths AS (SELECT url_path FROM page_counts UNION SELECT url_path FROM duration_counts), page_rows AS (
  SELECT 'page' AS kind,p.url_path AS path,COALESCE(v.views,0) AS views,COALESCE(v.visitors,0) AS visitors,COALESCE(v.visits,0) AS visits,
    COALESCE(l.landing_visits,0) AS landing_visits,COALESCE(l.mature_landing_visits,0) AS mature_landing_visits,COALESCE(l.bounces,0) AS bounces,
    COALESCE(d.reported_exposures,0) AS reported_exposures,COALESCE(d.valid_duration_samples,0) AS valid_duration_samples,COALESCE(d.duration_sum_ms,0) AS duration_sum_ms,
    COALESCE(d.capped_duration_samples,0) AS capped_duration_samples,COALESCE(d.invalid_duration_samples,0) AS invalid_duration_samples,COALESCE(d.legacy_duration_samples,0) AS legacy_duration_samples,
    0::bigint AS left_censored_visits,0::bigint AS ambiguous_landing_visits
  FROM paths p LEFT JOIN page_counts v USING(url_path) LEFT JOIN landing_counts l USING(url_path) LEFT JOIN duration_counts d USING(url_path)
)
SELECT * FROM page_rows
UNION ALL
SELECT 'diagnostics',NULL,0,0,0,0,0,0,0,0,0,0,0,0,
  COUNT(*) FILTER (WHERE first_at < $2::timestamptz),
  COUNT(*) FILTER (WHERE first_at >= $2::timestamptz AND landing_path IS NULL)
FROM visit_cohorts
ORDER BY kind,path
LIMIT ${WEB_PAGE_SOURCE_LIMIT+2}`;

const FIELDS=['views','visitors','visits','landing_visits','mature_landing_visits','bounces','reported_exposures','valid_duration_samples','duration_sum_ms','capped_duration_samples','invalid_duration_samples','legacy_duration_samples'];
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function date(value) {
  if(value instanceof Date && Number.isFinite(value.getTime()))return new Date(value);
  if(typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value))throw new Error('Invalid page performance source date.');
  const d=new Date(value),canonical=/\.\d+Z$/.test(value)?value.replace(/\.(\d+)Z$/,(_,n)=>'.'+n.padEnd(3,'0')+'Z'):value.replace(/Z$/,'.000Z');
  if(!Number.isFinite(d.getTime()) || d.toISOString()!==canonical)throw new Error('Invalid page performance source date.');return d;
}

export function createWebPagePerformanceSource({query,now=()=>new Date()}={}) {
  if(typeof query!=='function')throw new TypeError('Page performance source requires query executor.');
  return {async fetch(website,startAt,endExclusive) {
    if(typeof website!=='string' || !UUID.test(website))throw new Error('Invalid page performance website.');
    const start=date(startAt),end=date(endExclusive),asOf=date(now());
    if(start>=end || end-start>731*86400000+1)throw new Error('Invalid page performance period.');
    const observedThrough=new Date(Math.min(end.getTime(),asOf.getTime()));
    if(observedThrough<=start)throw new Error('Page performance period has no observed window.');
    const response=await query(PAGE_PERFORMANCE_SQL,[website,start.toISOString(),observedThrough.toISOString()]);
    const raw=Array.isArray(response)?response:response?.rows;
    if(!Array.isArray(raw) || raw.length>WEB_PAGE_SOURCE_LIMIT+1)throw new Error('Page performance aggregate cap exceeded.');
    const diagnosticsRows=raw.filter(row=>row?.kind==='diagnostics'),pages=raw.filter(row=>row?.kind==='page');
    if(diagnosticsRows.length!==1 || pages.length+1!==raw.length || pages.length>WEB_PAGE_SOURCE_LIMIT)throw new Error('Invalid page performance source rows.');
    const rawPaths=new Set();
    const rows=pages.map(row=>{
      if(typeof row.path!=='string' || !row.path || row.path.length>2048 || rawPaths.has(row.path))throw new Error('Invalid or repeated source path.');
      rawPaths.add(row.path);
      return {path:normalizePath(row.path),...Object.fromEntries(FIELDS.map(field=>[field,pagePerformanceCount(row[field])]))};
    });
    return {status:'connected',rows,diagnostics:{leftCensoredVisits:pagePerformanceCount(diagnosticsRows[0].left_censored_visits),ambiguousLandingVisits:pagePerformanceCount(diagnosticsRows[0].ambiguous_landing_visits)},metadata:{sourceContract:PAGE_PERFORMANCE_SOURCE_CONTRACT,sourceEngineVerified:false,asOf:asOf.toISOString(),observedThrough:observedThrough.toISOString()}};
  }};
}

export function createConfiguredWebPagePerformanceSource(databaseUrl=process.env.UMAMI_DATABASE_URL) {
  const executor=createUmamiReadOnlyExecutor(databaseUrl);if(!executor)return null;
  const source=createWebPagePerformanceSource({query:executor.query});source.close=executor.close;return source;
}
