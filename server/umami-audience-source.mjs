import pg from 'pg';

export const UMAMI_AUDIENCE_SOURCE_CONTRACT = 'umami-postgresql-v3.5.0';
export const UMAMI_AUDIENCE_SALT_ROTATION = 'monthly-default-or-instance-configured';
export const AUDIENCE_SOURCE_ROW_LIMIT = 2048;

// This is intentionally fixed SQL for the pinned Umami PostgreSQL schema. It
// returns grouped counts only; session ids, IP addresses, UAs and distinct ids
// never leave this adapter. NOT IN (2, 5) matches the pinned Umami session
// stats/metrics queries: exclude custom events (2) and performance events (5),
// while retaining pageview/link/pixel activity that belongs to a session. This
// is session activity, not a claim that every retained event is a pageview.
export const AUDIENCE_SQL = `
WITH session_rollup AS (
  SELECT
    s.created_at AS first_seen,
    COUNT(DISTINCT e.visit_id)::bigint AS visits,
    LOWER(SPLIT_PART(REPLACE(COALESCE(s.language, ''), '_', '-'), '-', 1)) AS language
  FROM session AS s
  JOIN website_event AS e
    ON e.session_id = s.session_id
   AND e.website_id = s.website_id
  WHERE s.website_id = $1::uuid
    AND e.website_id = $1::uuid
    AND e.created_at >= $2::timestamptz
    AND e.created_at < $3::timestamptz
    AND e.event_type NOT IN (2, 5)
  GROUP BY s.session_id, s.created_at, s.language
)
SELECT
  CASE
    WHEN first_seen IS NULL OR first_seen >= $3::timestamptz THEN 'unknown'
    WHEN first_seen < $2::timestamptz THEN 'returning'
    ELSE 'new'
  END AS cohort,
  visits,
  CASE WHEN language ~ '^[a-z]{2,3}$' THEN language ELSE 'unknown' END AS language,
  COUNT(*)::bigint AS session_count
FROM session_rollup
GROUP BY 1, 2, 3
ORDER BY 1, 2, 3
LIMIT ${AUDIENCE_SOURCE_ROW_LIMIT + 1}`;

const DAY = 86400000;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function validDate(value, field) {
  const date = value instanceof Date ? new Date(value.getTime())
    : typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) ? new Date(value)
      : null;
  if (!date || !Number.isFinite(date.getTime())) throw new Error(`Invalid audience source ${field}.`);
  if (typeof value === 'string') {
    const canonical = /\.\d{1,3}Z$/.test(value)
      ? value.replace(/\.(\d{1,3})Z$/, (_, fraction) => `.${fraction.padEnd(3, '0')}Z`)
      : value.replace(/Z$/, '.000Z');
    if (date.toISOString() !== canonical) throw new Error(`Invalid audience source ${field}.`);
  }
  return date;
}

function sourceResult(rows, { sourceContract = UMAMI_AUDIENCE_SOURCE_CONTRACT, saltRotation = UMAMI_AUDIENCE_SALT_ROTATION } = {}) {
  return {
    status: 'connected',
    rows,
    metadata: {
      source: 'umami-postgresql',
      sourceContract,
      sourceEngineVerified: false,
      firstSeenEvidence: 'session.created_at',
      historyScope: 'stored-session-records-only',
      saltRotation,
      crossRotationIdentity: false,
    },
  };
}

/** Build an injectable source from a pg-compatible query executor. */
export function createUmamiAudienceSource({
  query,
  sourceContract = UMAMI_AUDIENCE_SOURCE_CONTRACT,
  saltRotation = UMAMI_AUDIENCE_SALT_ROTATION,
} = {}) {
  if (typeof query !== 'function') throw new TypeError('Umami audience source requires a query executor.');
  return {
    async fetch(websiteId, startAt, endExclusive) {
      if (typeof websiteId !== 'string' || !UUID.test(websiteId)) throw new Error('Invalid audience source website.');
      const start = validDate(startAt, 'start');
      const end = validDate(endExclusive, 'end');
      if (start >= end || end.getTime() - start.getTime() > 731 * DAY + 1) throw new Error('Invalid audience source period.');
      const result = await query(AUDIENCE_SQL, [websiteId, start.toISOString(), end.toISOString()]);
      const rows = Array.isArray(result) ? result : result?.rows;
      // The extra row is a probe: a result at the probe size is deliberately
      // unavailable rather than a silently partial audience.
      if (!Array.isArray(rows) || rows.length >= AUDIENCE_SOURCE_ROW_LIMIT + 1) throw new Error('Audience source result exceeds bounded aggregate cap.');
      return sourceResult(rows, { sourceContract, saltRotation });
    },
  };
}

/** Optional production connection. No schema setup or migrations occur here. */
export function createConfiguredUmamiAudienceSource(databaseUrl = process.env.UMAMI_DATABASE_URL) {
  if (!databaseUrl) return null;
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2, connectionTimeoutMillis: 5000, statement_timeout: 5000, query_timeout: 5000 });
  const source = createUmamiAudienceSource({
    query: async (sql, params) => {
      const client = await pool.connect();
      let failed;
      try {
        await client.query('BEGIN READ ONLY');
        await client.query("SET LOCAL statement_timeout = '5000ms'");
        const result = await client.query(sql, params);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        failed = error;
        try { await client.query('ROLLBACK'); } catch { /* Preserve the source error. */ }
        throw error;
      } finally {
        client.release(failed);
      }
    },
  });
  source.close = () => pool.end();
  return source;
}

