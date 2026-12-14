import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEvidenceReport, buildMetricsCsv } from '../server/evidence-report.mjs';
import { digest } from '../server/core.mjs';

function overview(overrides = {}) {
  return {
    project: {
      id: 'project-1', name: 'Example', domain: 'example.test', network: 'testnet', isDemo: false,
      createdAt: '2026-12-01T00:00:00.000Z', umamiWebsiteId: null, enrollment: 'approved',
      owner_id: 'must-not-export', key_hash: 'must-not-export',
    },
    period: { start: '2026-12-01T00:00:00.000Z', end: '2026-12-03T23:59:59.999Z' },
    metrics: {
      pageviews: 12, visitors: 8, apiRequests: 20, acceptedEvents: 32, excludedEvents: 0,
      errorRate: 20, successRate: 80, p50Latency: 100, p95Latency: null, activeDays: 3, bounceRate: 40, avgDuration: 20,
    },
    statusCodes: [{ status: 200, count: 16 }, { status: 503, count: 4 }],
    quality: { duplicate: 0, bot: 0, invalid: 0, accepted: 32, coverageDays: 3, lastEventAt: null, scope: 'selected period' },
    web: { sessions: 5 },
    methodology: { version: 'curve-0.2', notes: ['No traffic endorsement.'] },
    sourceStatus: { web: 'connected', api: 'connected' },
    series: [
      { date: '2026-12-03', web: 4, api: 7 },
      { date: '2026-12-01', web: 3, api: 6 },
      { date: '2026-12-02', web: 5, api: 7 },
    ],
    ...overrides,
  };
}

test('builds deterministic evidence with digest, limitations, null latency and safe project allowlist', () => {
  const report = buildEvidenceReport(overview(), { generatedAt: '2026-12-04T10:11:12.000Z' });
  const { digest: actual, ...body } = report;
  assert.equal(actual, digest(body));
  assert.equal(report.schemaVersion, 'curve-evidence/1');
  assert.equal(report.web.sessions, 5);
  assert.equal(report.generatedAt, '2026-12-04T10:11:12.000Z');
  assert.equal(report.metrics.p95Latency, null);
  assert.equal(Object.hasOwn(report.project, 'owner_id'), false);
  assert.equal(Object.hasOwn(report.project, 'key_hash'), false);
  assert.deepEqual(report.project, {
    id: 'project-1', name: 'Example', domain: 'example.test', network: 'testnet', isDemo: false,
    createdAt: '2026-12-01T00:00:00.000Z', umamiWebsiteId: null, enrollment: 'approved',
  });
  assert.match(report.limitations[0], /not proof of genuine users/);
});

test('supports explicit Date clocks and rejects invalid report boundaries and values', () => {
  assert.equal(buildEvidenceReport(overview(), { generatedAt: new Date('2026-12-04T00:00:00.000Z') }).generatedAt, '2026-12-04T00:00:00.000Z');
  const invalidCases = [
    [{ period: { start: '2026-12-04T00:00:00.000Z', end: '2026-12-03T00:00:00.000Z' } }, 'period'],
    [{ period: { start: '2026-12-01', end: '2026-12-03T23:59:59.999Z' } }, 'non-ISO period'],
    [{ period: { start: '2026-02-30T00:00:00.000Z', end: '2026-03-03T00:00:00.000Z' } }, 'calendar period'],
    [{ metrics: { ...overview().metrics, apiRequests: Number.NaN } }, 'count'],
    [{ statusCodes: [{ status: 700, count: 1 }] }, 'status'],
    [{ project: { ...overview().project, network: 'main' } }, 'project'],
    [{}, 'clock'],
  ];
  for (const [changes, label] of invalidCases) {
    const input = { ...overview(), ...changes };
    assert.throws(() => buildEvidenceReport(input, label === 'clock' ? {} : { generatedAt: '2026-12-04T00:00:00.000Z' }), /Invalid evidence input/);
  }
});

test('keeps unavailable source values unknown in evidence output', () => {
  const report = buildEvidenceReport(overview({
    metrics: { pageviews: 0, visitors: 0, apiRequests: 0, acceptedEvents: 0, excludedEvents: 0, errorRate: 0, successRate: 0, p50Latency: null, p95Latency: null, activeDays: 0, bounceRate: 0, avgDuration: 0 },
    statusCodes: [],
    quality: { duplicate: 0, bot: 0, invalid: 0, accepted: 0, coverageDays: 0, lastEventAt: null, scope: 'selected period' },
    sourceStatus: { web: 'not-configured', api: 'awaiting-data' },
    series: [],
  }), { generatedAt: '2026-12-04T00:00:00.000Z' });
  assert.equal(report.metrics.pageviews, null);
  assert.equal(report.metrics.apiRequests, null);
  assert.equal(report.metrics.successRate, null);
  assert.equal(report.metrics.acceptedEvents, null);
  assert.equal(report.quality.bot, null);
  assert.equal(report.web.sessions, null);
  assert.equal(report.metrics.p95Latency, null);
  assert.deepEqual(report.statusCodes, []);
  assert.deepEqual(report.sourceStatus, { web: 'not-configured', api: 'awaiting-data' });
});

test('builds deterministic CRLF CSV, sorts dates, and preserves zero/null-independent counts', () => {
  assert.equal(buildMetricsCsv(overview()), [
    'date,pageviews,api_requests',
    '2026-12-01,3,6',
    '2026-12-02,5,7',
    '2026-12-03,4,7',
    '',
  ].join('\r\n'));
  assert.equal(buildMetricsCsv({ ...overview(), series: [] }), 'date,pageviews,api_requests\r\n\r\n');
});

test('digest remains valid after JSON round-trip when optional project fields are absent', () => {
  const project = { ...overview().project };
  project.createdAt = new Date(project.createdAt);
  delete project.umamiWebsiteId;
  delete project.enrollment;
  const report = buildEvidenceReport({ ...overview(), project }, { generatedAt: new Date('2026-12-04T00:00:00.000Z') });
  const roundTripped = JSON.parse(JSON.stringify(report));
  const { digest: actual, ...body } = roundTripped;
  assert.equal(actual, digest(body));
});

test('rejects duplicate, out-of-period, malformed and injection-prone CSV dates', () => {
  const invalidCases = [
    [{ date: '2026-12-01', web: 1, api: 1 }, { date: '2026-12-01', web: 2, api: 2 }],
    [{ date: '2026-11-30', web: 1, api: 1 }],
    [{ date: '2026-02-30', web: 1, api: 1 }],
    [{ date: '2026-12-01T00:00:00.000Z', web: 1, api: 1 }],
    [{ date: '2026-12-01\r\nX', web: 1, api: 1 }],
    [{ date: '2026-12-01', web: -1, api: 1 }],
  ];
  for (const series of invalidCases) assert.throws(() => buildMetricsCsv({ ...overview(), series }), /Invalid evidence input/);
});

