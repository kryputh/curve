const WEB_STATES = new Set(['synthetic', 'connected', 'not-configured', 'unavailable']);
const API_STATES = new Set(['synthetic', 'connected', 'awaiting-data']);

function invalid(message) {
  throw new Error(`Invalid measurement availability: ${message}`);
}

function reported(state) {
  return state === 'synthetic' || state === 'connected';
}

function count(value, field) {
  if (!Number.isSafeInteger(value) || value < 0) invalid(`${field} must be a non-negative safe integer`);
}

function rate(value, field) {
  if (value === null) return;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) invalid(`${field} must be a finite percentage`);
}

function duration(value, field) {
  if (value === null) return;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) invalid(`${field} must be a finite non-negative number`);
}

function validateValue(value, field, validator, { allowNull = true } = {}) {
  if (value === null) {
    if (allowNull) return;
    invalid(`${field} must be present for a reported source`);
  }
  validator(value, field);
}

/**
 * Apply source availability to an already calculated overview without
 * mutating the adapter result. Numeric zero is retained only for measured or
 * explicitly synthetic sources; unavailable source values become unknown.
 */
export function applyMeasurementAvailability(overview) {
  if (!overview || typeof overview !== 'object' || Array.isArray(overview)) invalid('overview must be an object');
  const sourceStatus = overview.sourceStatus;
  if (!sourceStatus || typeof sourceStatus !== 'object' || Array.isArray(sourceStatus)) invalid('sourceStatus must be an object');
  if (!WEB_STATES.has(sourceStatus.web)) invalid('sourceStatus.web is invalid');
  if (!API_STATES.has(sourceStatus.api)) invalid('sourceStatus.api is invalid');

  const webReported = reported(sourceStatus.web);
  const apiReported = reported(sourceStatus.api);
  const metrics = { ...overview.metrics };
  for (const field of ['pageviews', 'visitors', 'apiRequests', 'acceptedEvents', 'excludedEvents', 'activeDays']) {
    if (!Object.hasOwn(metrics, field)) continue;
    const allowNull = field === 'pageviews' || field === 'visitors' ? !webReported
      : field === 'apiRequests' ? !apiReported
        : field === 'acceptedEvents' ? !(webReported && apiReported) : false;
    validateValue(metrics[field], `metrics.${field}`, count, { allowNull });
  }
  for (const field of ['errorRate', 'successRate', 'bounceRate']) {
    if (!Object.hasOwn(metrics, field)) continue;
    const allowNull = field === 'errorRate' ? !apiReported
      : field === 'successRate' ? !apiReported || metrics.apiRequests === 0 : !webReported;
    validateValue(metrics[field], `metrics.${field}`, rate, { allowNull });
  }
  for (const field of ['avgDuration', 'p50Latency', 'p95Latency']) {
    if (!Object.hasOwn(metrics, field)) continue;
    const allowNull = field === 'avgDuration' ? !webReported : true;
    validateValue(metrics[field], `metrics.${field}`, duration, { allowNull });
  }
  const webFields = ['pageviews', 'visitors', 'bounceRate', 'avgDuration'];
  const apiFields = ['apiRequests', 'errorRate', 'successRate', 'p50Latency', 'p95Latency'];
  if (!webReported) for (const field of webFields) metrics[field] = null;
  if (!apiReported) for (const field of apiFields) metrics[field] = null;
  if (!webReported || !apiReported) metrics.acceptedEvents = null;

  const web = overview.web && typeof overview.web === 'object' && !Array.isArray(overview.web)
    ? { ...overview.web }
    : overview.web;
  if (web && typeof web === 'object') {
    if (Object.hasOwn(web, 'visitors')) validateValue(web.visitors, 'web.visitors', count, { allowNull: !webReported });
    if (Object.hasOwn(web, 'sessions')) validateValue(web.sessions, 'web.sessions', count, { allowNull: !webReported || sourceStatus.web === 'synthetic' });
    if (Object.hasOwn(web, 'bounceRate')) validateValue(web.bounceRate, 'web.bounceRate', rate, { allowNull: !webReported });
    if (Object.hasOwn(web, 'avgDuration')) validateValue(web.avgDuration, 'web.avgDuration', duration, { allowNull: !webReported });
    if (!webReported) for (const field of [...webFields.filter(field => field !== 'pageviews'), 'sessions']) web[field] = null;
  }

  const sources = Array.isArray(overview.sources)
    ? overview.sources.map((source, index) => {
      if (!source || typeof source !== 'object' || Array.isArray(source)) invalid(`sources[${index}] must be an object`);
      const allowNull = index === 0 ? !webReported : index === 1 ? !apiReported : true;
      if (source.events !== undefined) validateValue(source.events, `sources[${index}].events`, count, { allowNull });
      return {
        ...source,
        events: index === 0 ? (webReported ? source.events : null) : index === 1 ? (apiReported ? source.events : null) : source.events,
      };
    })
    : overview.sources;
  const series = Array.isArray(overview.series)
    ? overview.series.map((point, index) => {
      validateValue(point.web, `series[${index}].web`, count, { allowNull: !webReported });
      validateValue(point.api, `series[${index}].api`, count, { allowNull: !apiReported });
      return { ...point, web: webReported ? point.web : null, api: apiReported ? point.api : null };
    })
    : overview.series;
  const periodEnd = overview.period?.end;
  const endTimestamp = typeof periodEnd === 'string' || periodEnd instanceof Date ? new Date(periodEnd).getTime() : NaN;
  const hourlySeries = Array.isArray(overview.hourlySeries)
    ? overview.hourlySeries.map((point, index) => {
      const timestamp = typeof point.date === 'string' ? Date.parse(point.date) : NaN;
      const future = Number.isFinite(endTimestamp) && Number.isFinite(timestamp) && timestamp > endTimestamp;
      validateValue(point.web, `hourlySeries[${index}].web`, count, { allowNull: !webReported || future });
      validateValue(point.api, `hourlySeries[${index}].api`, count, { allowNull: !apiReported || future });
      return { ...point, web: webReported && !future ? point.web : null, api: apiReported && !future ? point.api : null };
    })
    : overview.hourlySeries;
  const quality = overview.quality && typeof overview.quality === 'object' && !Array.isArray(overview.quality)
    ? (() => {
      for (const field of ['duplicate', 'bot', 'invalid', 'accepted', 'coverageDays']) {
        if (Object.hasOwn(overview.quality, field)) {
          const allowNull = field === 'accepted' ? !(webReported && apiReported) : field === 'bot';
          validateValue(overview.quality[field], `quality.${field}`, count, { allowNull });
        }
      }
      return { ...overview.quality, bot: null, accepted: webReported && apiReported ? overview.quality.accepted : null };
    })()
    : overview.quality;

  return {
    ...overview,
    sourceStatus: { ...sourceStatus },
    metrics,
    web,
    sources,
    series,
    ...(hourlySeries !== undefined && { hourlySeries }),
    quality,
  };
}

