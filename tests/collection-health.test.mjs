import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { buildCollectionHealth } from '../server/collection-health.mjs';

const period = { start: '2026-12-01T00:00:00.000Z', end: '2026-12-03T23:59:59.999Z' };

function overview(overrides = {}) {
  return {
    period,
    sourceStatus: { web: 'connected', api: 'connected' },
    metrics: { pageviews: 12, visitors: 8, apiRequests: 20, acceptedEvents: 32, excludedEvents: 3, activeDays: 2 },
    quality: { duplicate: 2, bot: 0, invalid: 1, accepted: 32, coverageDays: 2, lastEventAt: '2026-12-03T12:00:00.000Z', scope: 'API duplicates and invalid counts are lifetime; accepted metrics are selected period.' },
    series: [{ date: '2026-12-01', web: 12, api: 0 }, { date: '2026-12-02', web: 0, api: 20 }, { date: '2026-12-03', web: 0, api: 0 }],
    ...overrides,
  };
}

test('builds measured source availability, observed days and scoped exclusions without a confidence score', () => {
  const result = buildCollectionHealth(overview(), { now: new Date('2026-12-04T00:00:00.000Z') });
  assert.equal(result.evaluatedAt, '2026-12-04T00:00:00.000Z');
  assert.deepEqual(result.sourceAvailability.web, { state: 'connected', measured: true, hasReportedData: true, synthetic: false, counts: { pageviews: 12 } });
  assert.deepEqual(result.sourceAvailability.api, { state: 'connected', measured: true, hasReportedData: true, synthetic: false, counts: { apiRequests: 20 } });
  assert.deepEqual(result.counts, { pageviews: 12, apiRequests: 20, acceptedEvents: 32 });
  assert.deepEqual(result.observedTraffic, { observedDays: 2, periodDays: 3, observedDayShare: 2 / 3, scope: 'Selected UTC report days with positive pageviews or API requests; not collection completeness.' });
  assert.deepEqual(result.exclusions.duplicate, { count: 2, scope: 'lifetime' });
  assert.deepEqual(result.exclusions.invalid, { count: 1, scope: 'lifetime' });
  assert.deepEqual(result.exclusions.bot, { count: null, scope: 'not-imported' });
  assert.deepEqual(result.exclusions.total, { count: 3, scope: 'lifetime' });
  assert.deepEqual(result.exclusions.accepted, { count: 32, scope: 'selected-period' });
  assert.equal(Object.hasOwn(result, 'confidence'), false);
  assert.equal(result.freshness.overall, 'unknown');
  assert.ok(result.limitations.some(item => item.code === 'observed_days_not_completeness'));
});

test('keeps unavailable or awaiting counts unknown, synthetic flags explicit, and connected zero measured', () => {
  const unknown = buildCollectionHealth(overview({
    sourceStatus: { web: 'not-configured', api: 'awaiting-data' },
    metrics: { pageviews: 0, visitors: 0, apiRequests: 0, acceptedEvents: 0, excludedEvents: 0, activeDays: 0 },
    quality: { duplicate: 0, bot: 0, invalid: 0, accepted: 0, coverageDays: 0, lastEventAt: null, scope: 'selected period' },
    series: [],
  }), { now: new Date('2026-12-04T00:00:00.000Z') });
  assert.equal(unknown.sourceAvailability.web.measured, false);
  assert.equal(unknown.sourceAvailability.web.counts.pageviews, null);
  assert.equal(unknown.sourceAvailability.api.counts.apiRequests, null);
  assert.equal(unknown.counts.acceptedEvents, null);
  assert.equal(unknown.counts.acceptedEvents, null);
  assert.equal(unknown.exclusions.total.count, 0);
  assert.equal(unknown.exclusions.bot.count, null);
  assert.ok(unknown.warnings.some(item => item.code === 'web_not_configured'));
  assert.ok(unknown.warnings.some(item => item.code === 'api_awaiting_data'));
  assert.ok(unknown.warnings.some(item => item.code === 'freshness_unknown'));

  const unavailable = buildCollectionHealth(overview({ sourceStatus: { web: 'unavailable', api: 'connected' } }), { now: new Date('2026-12-04T00:00:00.000Z') });
  assert.equal(unavailable.sourceAvailability.web.counts.pageviews, null);
  assert.ok(unavailable.warnings.some(item => item.code === 'web_unavailable'));

  const zero = buildCollectionHealth(overview({
    metrics: { pageviews: 0, visitors: 0, apiRequests: 0, acceptedEvents: 0, excludedEvents: 0, activeDays: 0 },
    quality: { duplicate: 0, bot: 0, invalid: 0, accepted: 0, coverageDays: 0, lastEventAt: null, scope: 'selected period' },
    series: [{ date: '2026-12-01', web: 0, api: 0 }],
  }), { now: new Date('2026-12-04T00:00:00.000Z') });
  assert.equal(zero.counts.pageviews, 0);
  assert.equal(zero.counts.apiRequests, 0);

  const synthetic = buildCollectionHealth(overview({ sourceStatus: { web: 'synthetic', api: 'synthetic' } }), { now: new Date('2026-12-04T00:00:00.000Z') });
  assert.equal(synthetic.sourceAvailability.web.synthetic, true);
  assert.equal(synthetic.sourceAvailability.web.measured, false);
  assert.equal(synthetic.sourceAvailability.web.hasReportedData, true);
  assert.equal(synthetic.sourceAvailability.api.synthetic, true);
  assert.ok(synthetic.warnings.some(item => item.code === 'synthetic_web_source'));
});

test('rejects invalid periods, counts, statuses and series boundaries', () => {
  const invalidCases = [
    [{ period: { start: '2026-12-03T00:00:00.000Z', end: '2026-12-01T00:00:00.000Z' } }, 'period'],
    [{ metrics: { ...overview().metrics, apiRequests: -1 } }, 'count'],
    [{ sourceStatus: { web: 'down', api: 'connected' } }, 'source'],
    [{ series: [{ date: '2026-12-04', web: 1, api: 0 }] }, 'series boundary'],
    [{ series: [{ date: '2026-12-01', web: 1, api: 0 }, { date: '2026-12-01', web: 0, api: 1 }] }, 'duplicate day'],
  ];
  for (const [changes, label] of invalidCases) assert.throws(() => buildCollectionHealth({ ...overview(), ...changes }, { now: new Date('2026-12-04T00:00:00.000Z') }), /Invalid collection health input/, label);
  assert.throws(() => buildCollectionHealth(overview(), { now: new Date('not-a-date') }), /Invalid collection health input/);
});

test('collection-health route preserves tenant isolation', async () => {
  const service = await createApp();
  const server = service.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const tenant = await fetch(`${base}/api/auth/demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'tenant' }) });
    const cookie = tenant.headers.get('set-cookie').split(';')[0];
    const own = await fetch(`${base}/api/projects/demo-project/collection-health`, { headers: { Cookie: cookie } });
    assert.equal(own.status, 200);
    const ownBody = await own.json();
    assert.equal(ownBody.sourceAvailability.web.synthetic, true);
    const other = await fetch(`${base}/api/projects/demo-orbit/collection-health`, { headers: { Cookie: cookie } });
    assert.equal(other.status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await service.close();
  }
});

