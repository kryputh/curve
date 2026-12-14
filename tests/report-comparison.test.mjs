import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { composeReport } from '../server/report-composition.mjs';
import { renderReportCsv, renderReportHtml } from '../server/report-export.mjs';

const at = new Date('2026-12-03T12:00:00.000Z');
const project = { id: 'comparison-project', name: 'Comparison', domain: 'comparison.example', network: 'testnet', isDemo: false, createdAt: '2026-01-01T00:00:00.000Z', umamiWebsiteId: null, enrollment: 'approved' };
const draft = (patch = {}) => ({ title: 'API comparison', type: 'API reliability', from: '2026-11-29', to: '2026-11-30', web: false, api: true, sections: ['API performance', 'Traffic & engagement'], charts: false, notes: '', ...patch });
function overview(period, { api = 30, web = 654321, apiState = 'connected', webState = 'connected' } = {}) {
  return {
    project, period: { start: period.start.toISOString(), end: period.end.toISOString() },
    sourceStatus: { web: webState, api: apiState },
    metrics: { pageviews: web, visitors: web, apiRequests: api, acceptedEvents: 777777, excludedEvents: 0, activeDays: 1, errorRate: 10, successRate: api === 0 ? null : 90, p50Latency: 100, p95Latency: null, bounceRate: 30, avgDuration: 12 },
    web: { visitors: web, sessions: web, bounceRate: 30, avgDuration: 12 },
    sources: [{ name: 'Umami browser', events: web }, { name: 'Authenticated OTLP', events: api }],
    series: [], statusCodes: [{ status: 200, count: api }],
    quality: { duplicate: 0, bot: 0, invalid: 0, accepted: 777777, coverageDays: 1, lastEventAt: null, scope: 'selected period' },
    methodology: { version: 'curve-0.2', notes: ['Controlled comparison fixture.'] }, filter: { service: null },
  };
}

test('one clock and equal UTC windows produce selected API30 versus10 growth200% with safe exports', async () => {
  const calls = []; let clocks = 0;
  const report = await composeReport({ project, draft: draft({ title: '=SUM(1,2)<script>unsafe</script>' }), clock: () => { clocks++; return at; }, overviewProvider: async (_, period) => { calls.push(period); return overview(period, { api: calls.length === 1 ? 30 : 10 }); } });
  assert.equal(clocks, 1); assert.equal(calls.length, 2);
  assert.equal(calls[0].start.toISOString(), '2026-11-29T00:00:00.000Z'); assert.equal(calls[0].end.toISOString(), '2026-11-30T23:59:59.999Z');
  assert.equal(calls[1].start.toISOString(), '2026-11-27T00:00:00.000Z'); assert.equal(calls[1].end.toISOString(), '2026-11-28T23:59:59.999Z');
  assert.equal(report.comparison.state, 'available'); assert.equal(report.comparison.metrics.apiRequests.relativeChangePercent, 200); assert.equal(report.comparison.metrics.apiRequests.delta, 20);
  assert.deepEqual(Object.keys(report.comparison.metrics).sort(), ['apiRequests', 'errorRate', 'successRate', 'p50Latency', 'p95Latency'].sort());
  const serialized = JSON.stringify(report.comparison);
  for (const secret of ['654321', '777777', 'acceptedEvents', 'apiServiceCoverage', 'quality', 'pageviews']) assert.equal(serialized.includes(secret), false, secret);
  assert.equal(Object.hasOwn(report.comparison.source.current.sourceStatus, 'web'), false);
  const html = renderReportHtml(report), csv = renderReportCsv(report);
  assert.match(html, /Period comparison/); assert.match(html, /200/); assert.match(html, /&lt;script&gt;/); assert.equal(html.includes('<script>'), false);
  assert.match(csv, /apiRequests.relativeChangePercent","200"/); assert.match(csv, /'\=SUM/);
});

test('web-only comparison omits API measurements and mixed quality/coverage', async () => {
  let call = 0;
  const report = await composeReport({ project, draft: draft({ web: true, api: false }), clock: () => at, overviewProvider: async (_, period) => overview(period, { api: 987654, web: ++call === 1 ? 40 : 20 }) });
  assert.equal(report.comparison.metrics.pageviews.relativeChangePercent, 100);
  assert.deepEqual(Object.keys(report.comparison.metrics).sort(), ['pageviews', 'visitors', 'sessions', 'bounceRate', 'avgDuration'].sort());
  assert.equal(report.comparison.metrics.sessions.relativeChangePercent, 100);
  const serialized = JSON.stringify(report.comparison);
  for (const secret of ['987654', '777777', 'acceptedEvents', 'apiRequests', 'apiServiceCoverage', 'quality']) assert.equal(serialized.includes(secret), false, secret);
  assert.equal(Object.hasOwn(report.comparison.source.previous.sourceStatus, 'api'), false);
});

test('composition rejects foreign current scope and never exposes distinctive foreign baseline counts', async () => {
  await assert.rejects(composeReport({ project, draft: draft(), clock: () => at, overviewProvider: async (_, period) => ({ ...overview(period), project: { ...project, id: 'foreign-project' } }) }), /project does not match/);
  let calls = 0;
  const report = await composeReport({ project, draft: draft(), clock: () => at, overviewProvider: async (_, period) => ++calls === 1 ? overview(period) : ({ ...overview(period, { api: 888888 }), project: { ...project, id: 'foreign-project' } }) });
  assert.equal(report.comparison.state, 'unavailable'); assert.equal(report.comparison.reason, 'previous-project-mismatch');
  assert.equal(report.comparison.metrics.apiRequests.previous, null); assert.equal(JSON.stringify(report).includes('888888'), false); assert.equal(JSON.stringify(report).includes('foreign-project'), false);
});

test('zero baseline and unknown sources disclose nonnumeric trends rather than fabricated percentages', async () => {
  let calls = 0;
  const zero = await composeReport({ project, draft: draft(), clock: () => at, overviewProvider: async (_, period) => overview(period, { api: ++calls === 1 ? 30 : 0 }) });
  assert.equal(zero.comparison.metrics.apiRequests.state, 'zero-baseline'); assert.equal(zero.comparison.metrics.apiRequests.relativeChangePercent, null); assert.equal(zero.comparison.metrics.apiRequests.delta, 30);
  const unknown = await composeReport({ project, draft: draft(), clock: () => at, overviewProvider: async (_, period) => overview(period, { api: 0, apiState: 'awaiting-data' }) });
  assert.equal(unknown.comparison.state, 'unavailable'); assert.equal(unknown.comparison.reason, 'selected-source-unavailable');
  assert.equal(unknown.comparison.metrics.apiRequests.current, null); assert.equal(unknown.comparison.metrics.apiRequests.relativeChangePercent, null);
});

test('partial periods and outside-retention baselines are never fetched; failed baselines remain explicit', async () => {
  let calls = 0;
  const provider = async (_, period) => { calls++; return overview(period); };
  const partial = await composeReport({ project, draft: draft({ from: '2026-12-03', to: '2026-12-03' }), clock: () => at, overviewProvider: provider });
  assert.equal(calls, 1); assert.deepEqual(partial.comparison, { state: 'unavailable', reason: 'incomplete-utc-period' });
  assert.equal(partial.sections['API performance'].api.apiRequests.value, 30);
  calls = 0;
  const retention = await composeReport({ project, draft: draft({ from: '2024-12-03', to: '2024-12-04' }), clock: () => at, overviewProvider: provider });
  assert.equal(calls, 1); assert.equal(retention.comparison.reason, 'outside-retention'); assert.equal(retention.comparison.baseline.available, false);
  calls = 0;
  const failure = await composeReport({ project, draft: draft(), clock: () => at, overviewProvider: async (_, period) => { if (++calls === 2) throw new Error('fixture provider unavailable'); return overview(period); } });
  assert.equal(calls, 2); assert.equal(failure.comparison.reason, 'previous-source-unavailable'); assert.equal(failure.comparison.metrics.apiRequests.previous, null);
  assert.equal(failure.sections['API performance'].api.apiRequests.value, 30);
  assert.match(renderReportHtml(failure), /previous-source-unavailable/); assert.match(renderReportCsv(failure), /previous-source-unavailable/);
});

test('preview and immutable generation compare retained authenticated API30 against prior10', { timeout: 60000 }, async () => {
  const service = await createApp({ mode: 'development', seed: false });
  const server = service.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async (path, body, token) => { const res = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) }); assert.ok(res.ok, `${path}: ${await res.clone().text()}`); return res.json(); };
  const today = new Date(); today.setUTCHours(0, 0, 0, 0); const day = ago => new Date(+today - ago * 86400000).toISOString().slice(0, 10);
  function otlp(id, count, ago) { return { resourceMetrics: [{ resource: { attributes: [{ key: 'tenant.id', value: { stringValue: id } }] }, scopeMetrics: [{ metrics: [{ name: 'http.server.request.count', sum: { aggregationTemporality: 1, dataPoints: [{ timeUnixNano: String(BigInt(+today - ago * 86400000 + 3600000) * 1000000n), asInt: String(count), attributes: [{ key: 'http.route', value: { stringValue: '/comparison' } }, { key: 'http.response.status_code', value: { intValue: '200' } }] }] } }] }] }] }; }
  try {
    const created = await request('/api/projects', { name: 'Retained comparison', domain: 'retained.example' }); const path = `/api/projects/${created.project.id}/reports`;
    await request('/api/otlp/v1/metrics', otlp(created.project.id, 30, 1), created.apiKey);
    await request('/api/otlp/v1/metrics', otlp(created.project.id, 10, 3), created.apiKey);
    const configuration = draft({ from: day(2), to: day(1) });
    const preview = await request(`${path}/preview`, { draft: configuration }); assert.equal(preview.report.comparison.metrics.apiRequests.current, 30); assert.equal(preview.report.comparison.metrics.apiRequests.previous, 10); assert.equal(preview.report.comparison.metrics.apiRequests.relativeChangePercent, 200);
    const saved = await request(path, { draft: configuration }); const generated = await request(`${path}/${saved.report.id}/generate`, {});
    assert.equal(generated.snapshot.document.comparison.metrics.apiRequests.relativeChangePercent, 200);
    assert.equal(generated.snapshot.document.comparison.source.current.sourceStatus.web, undefined);
  } finally { await new Promise(resolve => server.close(resolve)); await service.close(); }
});
