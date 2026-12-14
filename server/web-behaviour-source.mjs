import pg from 'pg';
import { BEHAVIOUR_ROW_LIMIT } from './web-behaviour.mjs';

export const BEHAVIOUR_SOURCE_CONTRACT = 'umami-postgresql-v3.5.0-behaviour-v1';
// Pinned schema: Umami d3c62a805beda8643cb468924dda38617fb4c286.
// The event/property writes are separate upstream: LEFT JOIN intentionally
// retains missing, duplicate, malformed and incomplete properties as invalid.
// Exactly one depth property per event means one atomic denominator/numerator
// contribution; IDs are used only within SQL and never returned to Curve.
export const BEHAVIOUR_SQL = `
WITH scoped_events AS (
  SELECT event_id, event_name
  FROM website_event
  WHERE website_id = $1::uuid
    AND created_at >= $2::timestamptz AND created_at < $3::timestamptz
    AND event_type = 2
    AND event_name IN ('curve_scroll_v1','curve_exposure_v2','documentation_opened','explorer_search','integration_started','report_downloaded')
), classified AS (
  SELECT e.event_id, e.event_name,
    COUNT(d.website_event_id) AS property_count,
    COUNT(*) FILTER (WHERE d.data_key = 'depth' AND d.data_type = 2
      AND d.number_value IN (0,25,50,75,100) AND d.string_value IS NULL AND d.date_value IS NULL) AS valid_depth_count,
    COUNT(*) FILTER (WHERE d.data_key = 'activeVisibleMs' AND d.data_type = 2
      AND d.number_value >= 0 AND d.number_value <= 86400000 AND d.number_value = TRUNC(d.number_value)
      AND d.string_value IS NULL AND d.date_value IS NULL) AS valid_duration_count,
    MIN(d.number_value) FILTER (WHERE d.data_key = 'depth') AS depth
  FROM scoped_events e
  LEFT JOIN event_data d ON d.website_event_id = e.event_id AND d.website_id = $1::uuid
  GROUP BY e.event_id, e.event_name
)
SELECT
  CASE WHEN event_name IN ('curve_scroll_v1','curve_exposure_v2') THEN 'scroll' ELSE 'action' END AS kind,
  CASE WHEN event_name IN ('curve_scroll_v1','curve_exposure_v2') THEN
    CASE WHEN valid_depth_count = 1 AND ((event_name='curve_scroll_v1' AND property_count = 1)
      OR (event_name='curve_exposure_v2' AND property_count = 2 AND valid_duration_count = 1))
      THEN depth::integer::text ELSE 'invalid' END
    ELSE CASE WHEN property_count = 0 THEN event_name ELSE 'invalid' END END AS bucket,
  COUNT(*)::bigint AS count
FROM classified
GROUP BY 1,2 ORDER BY 1,2
LIMIT ${BEHAVIOUR_ROW_LIMIT+1}`;

const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function date(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return new Date(value);
  if (typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) throw new Error('Invalid behaviour source date.');
  const parsed=new Date(value),canonical=/\.\d+Z$/.test(value)?value.replace(/\.(\d+)Z$/,(_,n)=>'.'+n.padEnd(3,'0')+'Z'):value.replace(/Z$/,'.000Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString()!==canonical) throw new Error('Invalid behaviour source date.');
  return parsed;
}

export function createWebBehaviourSource({query}={}) {
  if (typeof query!=='function') throw new TypeError('Behaviour source requires query executor.');
  return {async fetch(website,startAt,endExclusive) {
    if (typeof website!=='string' || !UUID.test(website)) throw new Error('Invalid behaviour source website.');
    const start=date(startAt),end=date(endExclusive);
    if (start>=end || end-start>731*86400000+1) throw new Error('Invalid behaviour source period.');
    const result=await query(BEHAVIOUR_SQL,[website,start.toISOString(),end.toISOString()]);
    const rows=Array.isArray(result)?result:result?.rows;
    if (!Array.isArray(rows) || rows.length>BEHAVIOUR_ROW_LIMIT) throw new Error('Behaviour aggregate cap exceeded.');
    return {status:'connected',rows:rows.map(({kind,bucket,count})=>({kind,bucket,count})),metadata:{
      sourceContract:BEHAVIOUR_SOURCE_CONTRACT,sourceEngineVerified:false,
    }};
  }};
}

/** Optional existing Umami database. No migrations/provisioning or writes. */
export function createUmamiReadOnlyExecutor(databaseUrl=process.env.UMAMI_DATABASE_URL) {
  if (!databaseUrl) return null;
  const pool=new pg.Pool({connectionString:databaseUrl,max:2,connectionTimeoutMillis:5000,statement_timeout:5000,query_timeout:5000});
  return {query:async(sql,params)=>{
    const client=await pool.connect();let failed;
    try {
      await client.query('BEGIN READ ONLY');
      await client.query("SET LOCAL statement_timeout = '5000ms'");
      const result=await client.query(sql,params);
      await client.query('COMMIT');return result;
    } catch(error) {
      failed=error;try {await client.query('ROLLBACK');} catch {} throw error;
    } finally {client.release(failed);}
  },close:()=>pool.end()};
}

export function createConfiguredWebBehaviourSource(databaseUrl=process.env.UMAMI_DATABASE_URL) {
  const executor=createUmamiReadOnlyExecutor(databaseUrl);
  if (!executor) return null;
  const source=createWebBehaviourSource({query:executor.query});
  source.close=executor.close;return source;
}
