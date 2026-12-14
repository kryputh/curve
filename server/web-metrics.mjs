import { normalizePath } from './core.mjs';

function invalid(message) {
  throw new Error(message);
}

function metricValue(value, field, { integer = true } = {}) {
  const unwrapped = value && typeof value === 'object' && !Array.isArray(value)
    ? (Object.hasOwn(value, 'value') ? value.value : value)
    : value;
  const numeric = typeof unwrapped === 'number' ? unwrapped
    : typeof unwrapped === 'string' && unwrapped.trim() !== '' && /^[+]?\d+(?:\.\d+)?$/.test(unwrapped.trim())
      ? Number(unwrapped) : NaN;
  if (!Number.isFinite(numeric) || numeric < 0) {
    invalid(`Invalid Umami ${field}`);
  }
  if (integer && !Number.isSafeInteger(numeric)) invalid(`Invalid Umami ${field}`);
  return numeric;
}

function selectStats(stats) {
  if (Array.isArray(stats)) {
    if (stats.length !== 1) invalid('Invalid Umami statistics');
    stats = stats[0];
  }
  if (!stats || typeof stats !== 'object' || Array.isArray(stats)) invalid('Invalid Umami statistics');
  if (stats['0'] !== undefined) stats = stats['0'];
  if (!stats || typeof stats !== 'object' || Array.isArray(stats)) invalid('Invalid Umami statistics');
  return stats;
}

function parseBreakdownRows(rows, field) {
  if (!Array.isArray(rows)) invalid(`Invalid Umami ${field} breakdown`);
  return rows.map(row => {
    if (!row || typeof row !== 'object' || Array.isArray(row) || typeof row.x !== 'string') {
      invalid(`Invalid Umami ${field} breakdown row`);
    }
    return { name: row.x, events: metricValue(row.y, `${field} breakdown count`) };
  });
}

function validCalendarDate(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const checked = new Date(Date.UTC(year, month - 1, day));
  return checked.getUTCFullYear() === year && checked.getUTCMonth() === month - 1 && checked.getUTCDate() === day;
}

function seriesDate(value, hourly) {
  if (typeof value !== 'string' || !value.trim()) invalid('Invalid Umami series date');
  const match = /^(\d{4}-\d{2}-\d{2})(?:(?:T| )(\d{2})(?::(\d{2})(?::(\d{2})(?:\.\d+)?)?)?(?:Z|\+00:00)?)?$/.exec(value.trim());
  if (!match) invalid('Invalid Umami series date');
  const [, date, hour, minute, second] = match;
  if (!validCalendarDate(date)) invalid('Invalid Umami series date');
  if (hour !== undefined && (Number(hour) > 23 || (minute !== undefined && Number(minute) > 59) || (second !== undefined && Number(second) > 59))) {
    invalid('Invalid Umami series date');
  }
  if (!hourly) return date;
  if (hour === undefined) invalid('Invalid Umami hourly series date');
  return `${date}T${hour}`;
}

function referrerHost(value) {
  if (!value || value === '(direct)') return 'Direct';
  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password
      ? url.hostname : 'Other';
  } catch { return 'Other'; }
}

function shortLabel(value) {
  return /^[a-z0-9 _-]{1,24}$/i.test(value) ? value : 'Other';
}

function group(rows, transform) {
  const counts = new Map();
  for (const row of rows) {
    const name = transform(row.name);
    const events = (counts.get(name) || 0) + row.events;
    if (!Number.isSafeInteger(events)) invalid('Invalid Umami grouped count');
    counts.set(name, events);
  }
  return [...counts].map(([name, events]) => ({ name, events }))
    .sort((a, b) => b.events - a.events || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/**
 * Turn the independent responses returned by Umami into Curve's web metrics contract.
 * This function is deliberately free of transport, persistence, and UI concerns.
 */
export function buildWebMetrics({ stats, pageviews, pages, referrers, countries, devices, browsers }, { hourly = false } = {}) {
  const source = selectStats(stats);
  const values = Object.fromEntries(['pageviews', 'visitors', 'visits', 'bounces'].map(field => [field, metricValue(source[field], field)]));
  const totalDuration = metricValue(source.totaltime, 'totaltime', { integer: false });
  if (values.bounces > values.visits) invalid('Invalid Umami bounces');

  if (!pageviews || typeof pageviews !== 'object' || Array.isArray(pageviews) || !Array.isArray(pageviews.pageviews)) {
    invalid('Invalid Umami pageviews response');
  }
  const series = pageviews.pageviews.map(row => {
    if (!row || typeof row !== 'object' || Array.isArray(row) || typeof row.x !== 'string' || !row.x.trim()) {
      invalid('Invalid Umami pageviews row');
    }
    return { date: seriesDate(row.x, hourly), web: metricValue(row.y, 'pageviews series count') };
  });

  const pageRows = parseBreakdownRows(pages, 'pages');
  const referrerRows = parseBreakdownRows(referrers, 'referrers');
  const countryRows = parseBreakdownRows(countries, 'countries');
  const deviceRows = parseBreakdownRows(devices, 'devices');
  const browserRows = parseBreakdownRows(browsers, 'browsers');
  const visits = values.visits;
  return {
    ...values,
    totalDuration,
    bounceRate: visits ? values.bounces / visits * 100 : 0,
    avgDuration: visits ? totalDuration / visits : 0,
    pages: group(pageRows, normalizePath).map(({ name, events }) => ({ path: name, views: events })),
    referrers: group(referrerRows, referrerHost),
    countries: group(countryRows, value => /^[a-z]{2}$/i.test(value) ? value.toUpperCase() : 'Other'),
    devices: group(deviceRows, shortLabel),
    browsers: group(browserRows, shortLabel),
    series,
  };
}
