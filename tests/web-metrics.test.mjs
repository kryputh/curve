import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWebMetrics } from '../server/web-metrics.mjs';

const emptyDimensions = {
  pages: [], referrers: [], countries: [], devices: [], browsers: [],
};

function fixture(overrides = {}) {
  return {
    stats: { pageviews: 12, visitors: 8, visits: 5, bounces: 2, totaltime: 100 },
    pageviews: { pageviews: [{ x: '2026-12-03', y: 12 }] },
    ...emptyDimensions,
    ...overrides,
  };
}

test('builds counts and rates from wrapped and SQL-string statistics', () => {
  const data = buildWebMetrics(fixture({
    stats: { '0': {
      pageviews: { value: '12' }, visitors: { value: 8 }, visits: '5', bounces: { value: '2' }, totaltime: { value: '100' },
    } },
    pages: [{ x: '/accounts/123', y: '4' }, { x: '/accounts/456', y: 6 }],
  }));
  assert.equal(data.pageviews, 12);
  assert.equal(data.visitors, 8);
  assert.equal(data.visits, 5);
  assert.equal(data.bounces, 2);
  assert.equal(data.totalDuration, 100);
  assert.equal(data.bounceRate, 40);
  assert.equal(data.avgDuration, 20);
  assert.deepEqual(data.pages, [{ path: '/accounts/:id', views: 10 }]);
  assert.deepEqual(data.series, [{ date: '2026-12-03', web: 12 }]);
});

test('groups dimensions and applies privacy-safe labels', () => {
  const data = buildWebMetrics(fixture({
    pages: [{ x: '/private/123?token=secret', y: 3 }, { x: '/private/456', y: 2 }],
    referrers: [{ x: 'https://example.org/private?token=secret', y: 4 }, { x: '(direct)', y: 1 }, { x: '', y: 1 }],
    countries: [{ x: 'ng', y: 3 }, { x: '', y: 1 }, { x: 'Nigeria', y: 2 }],
    devices: [{ x: 'Mobile', y: 2 }, { x: 'a device name that leaks too much', y: 1 }],
    browsers: [{ x: 'Chrome', y: 2 }, { x: 'user@example.com', y: 1 }],
  }));
  assert.deepEqual(data.pages, [{ path: '/private/:id', views: 5 }]);
  assert.deepEqual(data.referrers, [{ name: 'example.org', events: 4 }, { name: 'Direct', events: 2 }]);
  assert.deepEqual(data.countries, [{ name: 'NG', events: 3 }, { name: 'Other', events: 3 }]);
  assert.deepEqual(data.devices, [{ name: 'Mobile', events: 2 }, { name: 'Other', events: 1 }]);
  assert.deepEqual(data.browsers, [{ name: 'Chrome', events: 2 }, { name: 'Other', events: 1 }]);
});

test('normalizes hourly series dates and accepts measured all-zero data', () => {
  const hourly = buildWebMetrics(fixture({
    stats: { pageviews: 0, visitors: 0, visits: 0, bounces: 0, totaltime: 0 },
    pageviews: { pageviews: [{ x: '2026-12-03 04:00:00', y: 0 }, { x: '2026-12-03T05:00:00+00:00', y: 0 }] },
  }), { hourly: true });
  assert.equal(hourly.bounceRate, 0);
  assert.equal(hourly.avgDuration, 0);
  assert.deepEqual(hourly.series, [
    { date: '2026-12-03T04', web: 0 },
    { date: '2026-12-03T05', web: 0 },
  ]);
  assert.deepEqual(hourly.pages, []);
  assert.deepEqual(hourly.countries, []);
});

test('rejects missing or malformed counts, dimensions, dates, and impossible bounce totals', () => {
  const invalidCases = [
    [fixture({ stats: { pageviews: 1, visitors: 1, visits: 1, bounces: 2, totaltime: 1 } }), 'bounces'],
    [fixture({ stats: { pageviews: 1, visitors: 1, visits: 1, bounces: true, totaltime: 1 } }), 'boolean count'],
    [fixture({ stats: { pageviews: 1, visitors: 1, visits: 1, bounces: 0, totaltime: '' } }), 'empty count'],
    [fixture({ pages: undefined }), 'missing breakdown'],
    [fixture({ pages: [{ x: '/ok', y: undefined }] }), 'missing breakdown count'],
    [fixture({ pageviews: { pageviews: [{ x: 'not-a-date', y: 1 }] } }), 'invalid series date'],
    [fixture({ pageviews: { pageviews: [{ x: '2026-02-30', y: 1 }] } }), 'impossible series date'],
    [fixture({ pageviews: { pageviews: [{ x: '2026-12-03T04:99', y: 1 }] } }), 'invalid series minute'],
    [fixture({ pageviews: { pageviews: [{ x: '2026-12-03T04:00:00Z trailing', y: 1 }] } }), 'trailing series date'],
    [fixture({ pageviews: { pageviews: [{ x: '2026-12-03T04:00:00+01:00', y: 1 }] } }), 'non-UTC series date'],
    [fixture({ countries: [{ x: 'NG', y: 1.5 }] }), 'fractional breakdown count'],
    [fixture({ pages: [{ x: '/a', y: Number.MAX_SAFE_INTEGER }, { x: '/a', y: Number.MAX_SAFE_INTEGER }] }), 'unsafe grouped count'],
  ];
  for (const [input, label] of invalidCases) assert.throws(() => buildWebMetrics(input), /Invalid Umami/, label);
  assert.throws(() => buildWebMetrics(fixture({ pageviews: { pageviews: [{ x: '2026-12-03', y: 1 }] } }), { hourly: true }), /hourly/);
});


test('equal-count web results are stable across upstream ordering', () => {
  const dimensions = {
    pages: [{ x: '/z', y: 2 }, { x: '/a', y: 2 }],
    referrers: [{ x: 'z.test', y: 2 }, { x: 'a.test', y: 2 }],
    countries: [{ x: 'US', y: 2 }, { x: 'NG', y: 2 }],
    devices: [{ x: 'Tablet', y: 2 }, { x: 'Mobile', y: 2 }],
    browsers: [{ x: 'Firefox', y: 2 }, { x: 'Chrome', y: 2 }],
  };
  const forward = buildWebMetrics(fixture(dimensions));
  const reverse = buildWebMetrics(fixture(Object.fromEntries(
    Object.entries(dimensions).map(([key, rows]) => [key, [...rows].reverse()]),
  )));
  assert.deepEqual(forward, reverse);
  assert.deepEqual(forward.pages.map(row => row.path), ['/a', '/z']);
  assert.deepEqual(forward.countries.map(row => row.name), ['NG', 'US']);
  assert.deepEqual(forward.referrers.map(row => row.name), ['a.test', 'z.test']);
});
