import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApiMetrics } from '../server/api-metrics.mjs';

const histogram = (counts, bounds = [100, 250]) => [
  ...bounds.map((bound, index) => ({ bound, count: counts[index] })),
  { bound: null, count: counts[counts.length - 1] },
];

test('builds counts, status distributions, error rate and compatible latency percentiles', () => {
  const data = buildApiMetrics([
    { path: '/payments', status: 200, count: 10, buckets: histogram([5, 4, 1]) },
    { path: '/payments', status: 503, count: 2, buckets: histogram([0, 1, 1]) },
    { path: '/accounts', status: 404, count: 3, buckets: histogram([1, 1, 1]) },
  ]);
  assert.equal(data.apiRequests, 15);
  assert.ok(Math.abs(data.errorRate - 100 * 5 / 15) < 1e-12);
  assert.ok(Math.abs(data.successRate - 100 * 10 / 15) < 1e-12);
  assert.deepEqual(data.statusCodes, [
    { status: 200, count: 10 },
    { status: 404, count: 3 },
    { status: 503, count: 2 },
  ]);
  assert.deepEqual(data.endpoints.map(({ path, requests }) => ({ path, requests })), [
    { path: '/payments', requests: 12 },
    { path: '/accounts', requests: 3 },
  ]);
  assert.ok(Math.abs(data.endpoints[0].errorRate - 100 * 2 / 12) < 1e-12);
  assert.ok(Math.abs(data.endpoints[0].successRate - 100 * 10 / 12) < 1e-12);
  assert.equal(data.endpoints[1].errorRate, 100);
  assert.equal(data.endpoints[1].successRate, 0);
  assert.equal(data.p50Latency, 250);
  assert.equal(data.p95Latency, null);
  assert.equal(data.endpoints[0].p50Latency, 250);
});

test('merges only compatible histogram bounds and returns null for counter-only latency', () => {
  const compatible = buildApiMetrics([
    { path: '/a', status: 200, count: 10, buckets: histogram([5, 5, 0]) },
    { path: '/a', status: 200, count: 10, buckets: histogram([5, 5, 0]) },
  ]);
  assert.equal(compatible.p50Latency, 100);
  assert.equal(compatible.p95Latency, 250);

  const incompatible = buildApiMetrics([
    { path: '/a', status: 200, count: 10, buckets: histogram([5, 5, 0], [100, 250]) },
    { path: '/a', status: 200, count: 10, buckets: histogram([5, 5, 0], [200, 500]) },
  ]);
  assert.equal(incompatible.p50Latency, null);
  assert.equal(incompatible.p95Latency, null);

  const counters = buildApiMetrics([{ path: '/a', status: 200, count: 4 }]);
  assert.equal(counters.p50Latency, null);
  assert.equal(counters.p95Latency, null);
  assert.equal(counters.endpoints[0].p50Latency, null);
});

test('handles unbounded overflow and empty input without inventing latency', () => {
  const unbounded = buildApiMetrics([{ path: '/a', status: 200, count: 10, buckets: histogram([2, 2, 6]) }]);
  assert.equal(unbounded.p50Latency, null);
  assert.equal(unbounded.p95Latency, null);

  assert.deepEqual(buildApiMetrics([]), {
    apiRequests: 0,
    errorRate: 0,
    successRate: null,
    p50Latency: null,
    p95Latency: null,
    statusCodes: [],
    endpoints: [],
  });
});

test('sorts endpoints by request count with a deterministic path tie-break', () => {
  const data = buildApiMetrics([
    { path: '/z', status: 200, count: 2 },
    { path: '/a', status: 200, count: 2 },
  ]);
  assert.deepEqual(data.endpoints.map(endpoint => endpoint.path), ['/a', '/z']);
});

test('uses HTTP status for real errors and retains synthetic error compatibility only for fixtures', () => {
  const data = buildApiMetrics([
    { path: '/real', status: 200, count: 10, errors: 10 },
    { path: '/real', status: 500, count: 2, errors: 0 },
    { path: '/fixture', status: 200, count: 8, errors: 3, source: 'synthetic' },
  ]);
  assert.equal(data.errorRate, 100 * 5 / 20);
  assert.equal(data.successRate, 100 * 15 / 20);
  assert.deepEqual(data.statusCodes, [
    { status: 200, count: 15 },
    { status: 500, count: 5 },
  ]);
});

test('rejects malformed rows, histograms, impossible numbers and grouped overflow', () => {
  const invalidCases = [
    [{ path: '/a', status: 99, count: 1 }, 'status'],
    [{ path: '/users/123', status: 200, count: 1 }, 'path'],
    [{ path: '/a', status: 200, count: -1 }, 'count'],
    [{ path: '/a', status: 200, count: 2, buckets: [{ bound: 100, count: 1 }] }, 'sum'],
    [{ path: '/a', status: 200, count: 2, buckets: [{ bound: 250, count: 1 }, { bound: 100, count: 1 }] }, 'bounds'],
    [{ path: '/a', status: 200, count: 2, buckets: [{ bound: 100, count: 1 }, { bound: null, count: 0 }, { bound: 200, count: 1 }] }, 'unbounded'],
    [{ path: '/a', status: 200, count: 1, errors: 2, source: 'synthetic' }, 'synthetic errors'],
  ];
  for (const [row, label] of invalidCases) assert.throws(() => buildApiMetrics([row]), /Invalid API metrics/, label);
  assert.throws(() => buildApiMetrics([
    { path: '/a', status: 200, count: Number.MAX_SAFE_INTEGER },
    { path: '/a', status: 200, count: 1 },
  ]), /safe integer/);
});
