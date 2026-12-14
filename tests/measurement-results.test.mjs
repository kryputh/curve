import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { applyMeasurementAvailability } from '../server/measurement-results.mjs';

function request(base, path, { cookie, token, body, method = 'GET' } = {}) {
  return fetch(base + path, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function apiPayload(projectId, time = Date.now()) {
  return { resourceMetrics: [{ resource: { attributes: [{ key: 'tenant.id', value: { stringValue: projectId } }] }, scopeMetrics: [{ metrics: [{ name: 'http.server.request.count', sum: { aggregationTemporality: 1, dataPoints: [{ timeUnixNano: String(BigInt(time) * 1000000n), asInt: '2', attributes: [{ key: 'http.route', value: { stringValue: '/availability' } }, { key: 'http.response.status_code', value: { intValue: '200' } }] }] } }] }] }] };
}

function overview(sourceStatus = { web: 'connected', api: 'connected' }) {
  return {
    sourceStatus,
    metrics: { pageviews: 12, visitors: 8, apiRequests: 20, acceptedEvents: 32, excludedEvents: 3, activeDays: 2, errorRate: 5, successRate: 95, p50Latency: 100, p95Latency: null, bounceRate: 40, avgDuration: 20 },
    web: { visitors: 8, sessions: 5, bounceRate: 40, avgDuration: 20, countries: [] },
    sources: [{ name: 'Umami browser', events: 12 }, { name: 'Authenticated OTLP', events: 20 }],
    series: [{ date: '2026-12-01', web: 12, api: 0 }],
    hourlySeries: [{ date: '2026-12-01T00:00:00.000Z', web: 12, api: 0 }],
    quality: { duplicate: 2, bot: 0, invalid: 1, accepted: 32, coverageDays: 1, lastEventAt: null, scope: 'selected period' },
  };
}

test('unknown sources become null without mutating the overview', () => {
  const input = overview({ web: 'not-configured', api: 'awaiting-data' });
  const before = structuredClone(input);
  const result = applyMeasurementAvailability(input);
  assert.deepEqual(input, before);
  assert.equal(result.metrics.pageviews, null);
  assert.equal(result.metrics.visitors, null);
  assert.equal(result.metrics.apiRequests, null);
  assert.equal(result.metrics.errorRate, null);
  assert.equal(result.metrics.successRate, null);
  assert.equal(result.metrics.bounceRate, null);
  assert.equal(result.metrics.avgDuration, null);
  assert.equal(result.metrics.acceptedEvents, null);
  assert.equal(result.web.visitors, null);
  assert.equal(result.web.sessions, null);
  assert.equal(result.web.bounceRate, null);
  assert.equal(result.web.avgDuration, null);
  assert.deepEqual(result.sources.map(source => source.events), [null, null]);
  assert.deepEqual(result.series, [{ date: '2026-12-01', web: null, api: null }]);
  assert.deepEqual(result.hourlySeries, [{ date: '2026-12-01T00:00:00.000Z', web: null, api: null }]);
  assert.equal(result.quality.accepted, null);
  assert.equal(result.quality.bot, null);
  assert.equal(result.metrics.excludedEvents, 3);
  assert.equal(result.metrics.activeDays, 2);
});

test('mixed availability and measured zero remain distinguishable', () => {
  const mixed = applyMeasurementAvailability(overview({ web: 'unavailable', api: 'connected' }));
  assert.equal(mixed.metrics.pageviews, null);
  assert.equal(mixed.metrics.apiRequests, 20);
  assert.equal(mixed.metrics.errorRate, 5);
  assert.equal(mixed.metrics.successRate, 95);
  assert.equal(mixed.metrics.acceptedEvents, null);
  assert.equal(mixed.web.sessions, null);
  assert.equal(mixed.series[0].web, null);
  assert.equal(mixed.series[0].api, 0);
  assert.equal(mixed.quality.accepted, null);

  const zero = applyMeasurementAvailability(overview({ web: 'connected', api: 'synthetic' }));
  zero.metrics.pageviews = 0;
  zero.metrics.apiRequests = 0;
  zero.metrics.errorRate = 0;
  zero.metrics.successRate = null;
  assert.equal(applyMeasurementAvailability({ ...zero, metrics: { ...zero.metrics } }).metrics.pageviews, 0);
  assert.equal(applyMeasurementAvailability({ ...zero, metrics: { ...zero.metrics } }).metrics.apiRequests, 0);
  assert.equal(applyMeasurementAvailability({ ...zero, metrics: { ...zero.metrics } }).metrics.successRate, null);
  assert.equal(applyMeasurementAvailability({ ...zero, web: { ...zero.web, sessions: 0 } }).web.sessions, 0);
  const synthetic = applyMeasurementAvailability({ ...overview({ web: 'synthetic', api: 'synthetic' }), web: { ...overview().web, sessions: null } });
  assert.equal(synthetic.web.sessions, null);
});

test('availability states are validated', () => {
  assert.throws(() => applyMeasurementAvailability(overview({ web: 'unknown', api: 'connected' })), /sourceStatus\.web is invalid/);
  assert.throws(() => applyMeasurementAvailability(overview({ web: 'connected', api: 'unavailable' })), /sourceStatus\.api is invalid/);
  assert.throws(() => applyMeasurementAvailability({ ...overview(), metrics: { ...overview().metrics, pageviews: null } }), /metrics\.pageviews/);
  assert.throws(() => applyMeasurementAvailability({ ...overview(), metrics: { ...overview().metrics, apiRequests: 1, successRate: null } }), /metrics\.successRate/);
  assert.throws(() => applyMeasurementAvailability({ ...overview(), metrics: { ...overview().metrics, pageviews: -1 } }), /metrics\.pageviews/);
  assert.throws(() => applyMeasurementAvailability({ ...overview(), series: [{ date: '2026-12-01', web: -1, api: 0 }] }), /series\[0\]\.web/);
});

test('overview, evidence, CSV and collection health preserve unknown web data around measured API data', async () => {
  const service = await createApp();
  const server = service.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const login = await request(base, '/api/auth/demo', { method: 'POST', body: { role: 'tenant' } });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const created = await request(base, '/api/projects', { method: 'POST', cookie, body: { name: 'Availability', domain: 'availability.example' } });
    const { project, apiKey } = await created.json();

    const emptyOverview = await (await request(base, `/api/projects/${project.id}/overview`, { cookie })).json();
    assert.equal(emptyOverview.metrics.pageviews, null);
    assert.equal(emptyOverview.metrics.apiRequests, null);
    assert.equal(emptyOverview.web.sessions, null);
    assert.ok(emptyOverview.series.every(point => point.web === null && point.api === null));

    const ingested = await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: apiKey, body: apiPayload(project.id) });
    assert.equal(ingested.status, 200);
    const overviewResult = await (await request(base, `/api/projects/${project.id}/overview`, { cookie })).json();
    assert.equal(overviewResult.sourceStatus.web, 'not-configured');
    assert.equal(overviewResult.sourceStatus.api, 'connected');
    assert.equal(overviewResult.metrics.pageviews, null);
    assert.equal(overviewResult.metrics.apiRequests, 2);
    assert.equal(overviewResult.metrics.acceptedEvents, null);
    assert.equal(overviewResult.web.sessions, null);

    const evidence = await (await request(base, `/api/projects/${project.id}/evidence`, { cookie })).json();
    assert.equal(evidence.metrics.pageviews, null);
    assert.equal(evidence.metrics.apiRequests, 2);
    assert.equal(evidence.metrics.acceptedEvents, null);
    assert.equal(evidence.quality.bot, null);
    assert.equal(evidence.web.sessions, null);
    const csv = await (await request(base, `/api/projects/${project.id}/export`, { cookie })).text();
    assert.match(csv, /^\d{4}-\d{2}-\d{2},,2$/m);

    const health = await (await request(base, `/api/projects/${project.id}/collection-health`, { cookie })).json();
    assert.equal(health.sourceAvailability.web.counts.pageviews, null);
    assert.equal(health.sourceAvailability.api.counts.apiRequests, 2);
    assert.equal(health.counts.acceptedEvents, null);
    assert.equal(health.exclusions.bot.count, null);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await service.close();
  }
});



test('future hourly slots are unknown while observed zero and historical slots remain measured', () => {
  const input = {...overview(),period:{start:'2026-12-01T00:00:00.000Z',end:'2026-12-01T10:30:00.000Z'},hourlySeries:[
    {date:'2026-12-01T10:00:00.000Z',web:0,api:0},
    {date:'2026-12-01T11:00:00.000Z',web:0,api:0},
  ]};
  const result = applyMeasurementAvailability(input);
  assert.deepEqual(result.hourlySeries.map(({web,api})=>({web,api})),[{web:0,api:0},{web:null,api:null}]);
  assert.equal(input.hourlySeries[1].api,0);
  const historical = applyMeasurementAvailability({...input,period:{...input.period,end:'2026-12-01T23:59:59.999Z'}});
  assert.equal(historical.hourlySeries[1].api,0);
  const invalid = {...input,hourlySeries:[{...input.hourlySeries[1],api:-1}]};
  assert.throws(()=>applyMeasurementAvailability(invalid),/hourlySeries/);
  assert.throws(()=>applyMeasurementAvailability({...input,hourlySeries:[{...input.hourlySeries[0],api:null}]}),/hourlySeries/);
});
