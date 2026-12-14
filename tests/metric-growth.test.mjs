import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMetricGrowth, growthPeriods } from '../server/metric-growth.mjs';
import { createApp } from '../server/app.mjs';
import { storeMetrics } from '../server/ingestion.mjs';

const DAY = 86400000;

function snapshot({ sourceStatus = { web: 'connected', api: 'connected' }, values = {}, sessions = 0 } = {}) {
  const metrics = {
    pageviews: 100, visitors: 50, apiRequests: 20, acceptedEvents: 120,
    excludedEvents: 0, activeDays: 2, errorRate: 20, successRate: 80,
    bounceRate: 40, avgDuration: 10, p50Latency: 100, p95Latency: 200,
    ...values,
  };
  return {
    sourceStatus,
    metrics,
    web: { visitors: metrics.visitors, sessions, bounceRate: metrics.bounceRate, avgDuration: metrics.avgDuration },
    sources: [{ events: metrics.pageviews }, { events: metrics.apiRequests }],
    series: [{ date: '2026-12-01', web: metrics.pageviews, api: metrics.apiRequests }],
    quality: { duplicate: 0, bot: 0, invalid: 0, accepted: metrics.acceptedEvents, coverageDays: 1 },
  };
}

test('growthPeriods returns equal completed UTC windows and validates custom dates', () => {
  const now = new Date('2026-12-04T10:00:00.000Z');
  const periods = growthPeriods({ days: '7' }, now);
  assert.equal(periods.basis, 'completed-utc-days');
  assert.equal(periods.current.start.toISOString(), '2026-11-27T00:00:00.000Z');
  assert.equal(periods.current.end.toISOString(), '2026-12-03T23:59:59.999Z');
  assert.equal(periods.previous.start.toISOString(), '2026-11-20T00:00:00.000Z');
  assert.equal(periods.previous.end.toISOString(), '2026-11-26T23:59:59.999Z');
  const custom = growthPeriods({ from: '2026-11-28', to: '2026-12-02' }, now);
  assert.equal(custom.current.days, 5);
  assert.equal(custom.current.end.toISOString(), '2026-12-02T23:59:59.999Z');
  for (const query of [
    { from: '2026-12-04', to: '2026-12-04' },
    { from: '2026-12-01' },
    { days: '7', from: '2026-12-01', to: '2026-12-02' },
    { from: ['2026-12-01'], to: '2026-12-02' },
    { from: '2026-02-30', to: '2026-03-01' },
    { from: '2026-11-01', to: '2026-12-02', extra: 'nope' },
  ]) assert.throws(() => growthPeriods(query, now), { status: 400 });
});

test('growthPeriods applies the retained 24-calendar-month baseline', () => {
  const periods = growthPeriods({ from: '2024-02-29', to: '2026-02-28' }, new Date('2026-03-01T12:00:00Z'));
  assert.equal(periods.baselineAvailable, false);
  assert.equal(periods.baselineReason, 'outside-retention');
  assert.equal(periods.retentionFloor.toISOString(), '2024-03-01T00:00:00.000Z');
  const leap = growthPeriods({ from: '2026-02-01', to: '2026-02-28' }, new Date('2028-02-29T12:00:00Z'));
  assert.equal(leap.retentionFloor.toISOString(), '2026-02-28T00:00:00.000Z');
});

test('buildMetricGrowth compares rates, counts, sessions and unknown sources without mutation', () => {
  const current = snapshot({ values: { apiRequests: 20, acceptedEvents: 120, errorRate: 20, successRate: 80 }, sessions: 5 });
  const previous = snapshot({ values: { apiRequests: 10, acceptedEvents: 110, errorRate: 10, successRate: 90 }, sessions: 4 });
  const before = structuredClone(current);
  const periods = growthPeriods({ days: 7 }, new Date('2026-12-04T10:00:00Z'));
  const result = buildMetricGrowth(current, previous, { periods });
  assert.equal(result.metrics.apiRequests.delta, 10);
  assert.equal(result.metrics.apiRequests.relativeChangePercent, 100);
  assert.equal(result.metrics.errorRate.delta, 10);
  assert.equal(result.metrics.errorRate.unit, 'percentage-points');
  assert.equal(result.metrics.successRate.relativeChangePercent, -11.11111111111111);
  assert.equal(result.web.sessions.delta, 1);
  assert.deepEqual(current, before);

  const unknown = buildMetricGrowth(snapshot({ sourceStatus: { web: 'not-configured', api: 'awaiting-data' } }), null, { periods });
  assert.equal(unknown.metrics.apiRequests.state, 'unavailable');
  assert.equal(unknown.metrics.apiRequests.current, null);
  assert.equal(unknown.web.sessions.current, null);
  const zeroBaseline = buildMetricGrowth(snapshot({ values: { apiRequests: 5 }, sessions: 3 }), snapshot({ values: { apiRequests: 0 }, sessions: 0 }), { periods });
  assert.equal(zeroBaseline.metrics.apiRequests.state, 'zero-baseline');
  assert.equal(zeroBaseline.metrics.apiRequests.relativeChangePercent, null);
  const bothZero = buildMetricGrowth(snapshot({ values: { apiRequests: 0 }, sessions: 0 }), snapshot({ values: { apiRequests: 0 }, sessions: 0 }), { periods });
  assert.equal(bothZero.metrics.apiRequests.relativeChangePercent, 0);
  assert.equal(bothZero.metrics.apiRequests.direction, 'flat');
});

test('outside-retention baseline is explicit and does not fabricate changes', () => {
  const periods = growthPeriods({ from: '2024-02-29', to: '2026-02-28' }, new Date('2026-03-01T12:00:00Z'));
  const result = buildMetricGrowth(snapshot(), null, { periods });
  assert.equal(result.baseline.available, false);
  assert.equal(result.baseline.reason, 'outside-retention');
  assert.equal(result.metrics.pageviews.state, 'unavailable');
  assert.equal(result.metrics.pageviews.previous, null);
  assert.equal(result.metrics.pageviews.delta, null);
});

function request(base, path, { cookie, method = 'GET', body } = {}) {
  return fetch(base + path, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

test('growth endpoint compares completed API windows and preserves source availability', async () => {
  const service = await createApp({ mode: 'local-demo', seed: false });
  const server = service.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const login = await request(base, '/api/auth/demo', { method: 'POST', body: { role: 'tenant' } });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const created = await request(base, '/api/projects', { method: 'POST', cookie, body: { name: 'Growth fixture', domain: 'growth.example' } });
    assert.equal(created.status, 201);
    const { project, apiKey } = await created.json();
    const row = (await service.db.query('SELECT * FROM projects WHERE id=$1', [project.id])).rows[0];
    const periods = growthPeriods({ days: 7 }, new Date());
    const records = [
      { id: 'growth-previous', type: 'api', metric: 'http.server.request.count', service: 'growth', path: '/growth', status: 200, count: 10, errors: 0, duration: 50, buckets: [{ bound: 100, count: 10 }], timestamp: new Date(periods.previous.start.getTime() + 12 * 3600000).toISOString(), source: 'otel', disposition: 'accepted' },
      { id: 'growth-current', type: 'api', metric: 'http.server.request.count', service: 'growth', path: '/growth', status: 200, count: 20, errors: 0, duration: 50, buckets: [{ bound: 100, count: 20 }], timestamp: new Date(periods.current.start.getTime() + 12 * 3600000).toISOString(), source: 'otel', disposition: 'accepted' },
    ];
    await storeMetrics(service.db, row, { rejected: 0, records });
    const response = await request(base, `/api/projects/${project.id}/growth?days=7`, { cookie });
    assert.equal(response.status, 200);
    const growth = await response.json();
    assert.equal(growth.metrics.apiRequests.current, 20);
    assert.equal(growth.metrics.apiRequests.previous, 10);
    assert.equal(growth.metrics.apiRequests.relativeChangePercent, 100);
    assert.equal(growth.metrics.successRate.current, 100);
    assert.equal(growth.web.sessions.current, null);
    assert.equal(growth.source.current.sourceStatus.web, 'not-configured');
    assert.equal((await request(base, `/api/projects/${project.id}/growth?from=${new Date().toISOString().slice(0, 10)}&to=${new Date().toISOString().slice(0, 10)}`, { cookie })).status, 400);
    assert.equal((await request(base, `/api/projects/${project.id}/growth`, { cookie })).status, 200);
    assert.equal((await request(base, `/api/projects/${project.id}/growth`, { cookie: 'curve_session=missing' })).status, 401);
    void apiKey;
  } finally {
    await new Promise(resolve => server.close(resolve));
    await service.close();
  }
});


test('growth rejects ambiguous presets and mismatched reporting windows', () => {
  const now = new Date('2026-12-04T10:00:00Z');
  for (const days of ['0x7', '7e0', ' 7 ', '07']) assert.throws(() => growthPeriods({days},now), {status:400});
  const periods = growthPeriods({days:7},now);
  assert.throws(() => buildMetricGrowth({...snapshot(),period:periods.previous},snapshot(),{periods}), /does not match/);
  assert.throws(() => buildMetricGrowth(snapshot(),snapshot(),{periods:{...periods,previous:periods.current}}), /adjacent/);
  assert.throws(() => buildMetricGrowth(snapshot(),snapshot(),{periods:{...periods,current:{...periods.current,start:new Date(NaN)}}}), /invalid/);
});
