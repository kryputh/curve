import { AUDIENCE_SOURCE_ROW_LIMIT } from './umami-audience-source.mjs';
import { reportingPeriod, ReportingPeriodError } from './reporting-period.mjs';

const MAX_SAFE = Number.MAX_SAFE_INTEGER;
const LANG = /^[a-z]{2,3}$/;
const COHORTS = new Set(['new', 'returning', 'unknown']);

function invalid(message) { throw new Error(message); }

export function parseWebAudienceQuery(query = {}, now = new Date()) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) throw new ReportingPeriodError('Invalid audience query.');
  const allowed = new Set(['days', 'from', 'to']);
  if (Object.keys(query).some(key => !allowed.has(key))) throw new ReportingPeriodError('Unsupported audience query.');
  for (const key of Object.keys(query)) if (typeof query[key] !== 'string') throw new ReportingPeriodError('Audience query values must be scalar.');
  return reportingPeriod(query, now);
}

function count(value, field) {
  const n = typeof value === 'number' ? value
    : typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : NaN;
  if (!Number.isSafeInteger(n) || n < 0 || n > MAX_SAFE) invalid(`Invalid audience ${field}.`);
  return n;
}

function language(value) {
  if (value === 'unknown') return value;
  if (typeof value !== 'string' || !LANG.test(value)) invalid('Invalid audience language.');
  return value;
}

function rowShape(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) invalid('Invalid audience source row.');
  const cohort = row.cohort;
  if (!COHORTS.has(cohort)) invalid('Invalid audience cohort.');
  const visits = count(row.visits, 'visit count');
  if (visits < 1) invalid('Invalid audience visit count.');
  const lang = language(row.language);
  const sessions = count(row.session_count ?? row.sessions, 'session count');
  if (!sessions) invalid('Invalid audience session count.');
  return { cohort, visits, language: lang, sessions };
}

function add(a, b, field) {
  const next = a + b;
  if (!Number.isSafeInteger(next)) invalid(`Audience ${field} exceeds safe integer range.`);
  return next;
}

function multiply(a, b, field) {
  const product = BigInt(a) * BigInt(b);
  if (product > BigInt(MAX_SAFE)) invalid(`Audience ${field} exceeds safe integer range.`);
  return Number(product);
}

function emptyAudience(sourceStatus, metadata = {}) {
  return {
    sourceStatus,
    visitors: null,
    visits: null,
    visitsPerVisitor: null,
    newReturning: { new: null, returning: null, unknown: null, newPercent: null, returningPercent: null, unavailableReason: 'earlier-day-returning-not-measurable-with-daily-identifiers' },
    identifierCreationCohorts: { new: null, returning: null, unknown: null, newPercent: null, returningPercent: null },
    frequency: [
      { key: '1', label: '1 session', visitors: null },
      { key: '2', label: '2 sessions', visitors: null },
      { key: '3-5', label: '3-5 sessions', visitors: null },
      { key: '6+', label: '6+ sessions', visitors: null },
    ],
    languages: [],
    languageUnknownVisitors: null,
    measurement: {
      identity: 'anonymous-source-session',
      curveIdentityProfile: 'daily-client-salt-required-by-curve-collection',
      earlierDayReturningMeasured: false,
      peopleMeasured: false,
      sourceContract: metadata.sourceContract ?? null,
      sourceEngineVerified: metadata.sourceEngineVerified ?? false,
      firstSeenEvidence: metadata.firstSeenEvidence ?? null,
      historyScope: metadata.historyScope ?? null,
      saltRotation: metadata.saltRotation ?? null,
      crossRotationIdentity: metadata.crossRotationIdentity ?? null,
      limitations: [
        'Counts are source-session estimates, not verified people.',
        'Curve collection mixes a daily client salt into source identifiers; earlier-day returning visitors cannot be established.',
        'Anonymous identifiers are not linked across client or source salt rotations.',
      ],
    },
  };
}

/** Pure aggregate transformation. It never receives raw source identifiers. */
export function buildWebAudience(rows, metadata = {}) {
  if (!Array.isArray(rows) || rows.length > AUDIENCE_SOURCE_ROW_LIMIT) invalid('Invalid audience source rows.');
  const normalized = rows.map(rowShape);
  const seen = new Set();
  const totals = { visitors: 0, visits: 0, new: 0, returning: 0, unknown: 0, unknownLanguage: 0 };
  const frequency = new Map([['1', 0], ['2', 0], ['3-5', 0], ['6+', 0]]);
  const langs = new Map();
  for (const row of normalized) {
    const identity = `${row.cohort}|${row.visits}|${row.language}`;
    if (seen.has(identity)) invalid('Repeated audience aggregate row.');
    seen.add(identity);
    totals.visitors = add(totals.visitors, row.sessions, 'visitor count');
    totals.visits = add(totals.visits, multiply(row.visits, row.sessions, 'visit count'), 'visit count');
    totals[row.cohort] = add(totals[row.cohort], row.sessions, `${row.cohort} count`);
    const bucket = row.visits === 1 ? '1' : row.visits === 2 ? '2' : row.visits <= 5 ? '3-5' : '6+';
    frequency.set(bucket, add(frequency.get(bucket), row.sessions, 'frequency count'));
    if (row.language === 'unknown') totals.unknownLanguage = add(totals.unknownLanguage, row.sessions, 'unknown language count');
    else langs.set(row.language, add(langs.get(row.language) ?? 0, row.sessions, 'language count'));
  }
  const measured = emptyAudience('connected', metadata);
  measured.visitors = totals.visitors;
  measured.visits = totals.visits;
  measured.visitsPerVisitor = totals.visitors ? totals.visits / totals.visitors : null;
  measured.identifierCreationCohorts = {
    new: totals.new,
    returning: totals.returning,
    unknown: totals.unknown,
    newPercent: totals.unknown || !totals.visitors ? null : totals.new / totals.visitors * 100,
    returningPercent: totals.unknown || !totals.visitors ? null : totals.returning / totals.visitors * 100,
  };
  measured.frequency = [
    ['1', '1 session'], ['2', '2 sessions'], ['3-5', '3-5 sessions'], ['6+', '6+ sessions'],
  ].map(([key, label]) => ({ key, label, visitors: frequency.get(key) }));
  measured.languages = [...langs].map(([name, visitors]) => ({ name, visitors }))
    .sort((a, b) => b.visitors - a.visitors || a.name.localeCompare(b.name));
  measured.languageUnknownVisitors = totals.unknownLanguage;
  return measured;
}

export function unavailableWebAudience(status = 'unavailable', metadata = {}) {
  if (!['not-configured', 'unavailable', 'synthetic'].includes(status)) invalid('Invalid audience source status.');
  return emptyAudience(status, metadata);
}

