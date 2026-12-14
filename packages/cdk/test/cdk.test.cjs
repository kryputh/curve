'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const https = require('node:https');
const { readFileSync } = require('node:fs');
const { initCurve, CurveConfigError } = require('../src/index.cjs');
const { normalizeRoute } = require('../src/privacy.cjs');

async function listen(server) {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${server.address().port}`;
}
const close = server => new Promise(resolve => server.close(resolve));
async function sink(t, status = 200) {
  const batches = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    batches.push({ body: JSON.parse(Buffer.concat(chunks).toString()), authorization: req.headers.authorization });
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end('{}');
  });
  const endpoint = await listen(server) + '/api/otlp/v1/metrics';
  t.after(() => close(server));
  return { endpoint, batches };
}
const metrics = batches => batches.flatMap(b => b.body.resourceMetrics.flatMap(r => r.scopeMetrics.flatMap(s => s.metrics)));
const points = batches => metrics(batches).flatMap(m => m.histogram.dataPoints);
const count = batches => points(batches).reduce((sum, p) => sum + Number(p.count), 0);
const attrs = p => Object.fromEntries(p.attributes.map(a => [a.key, a.value.stringValue ?? Number(a.value.intValue)]));

test('configuration rejects unsafe settings without exposing secrets', () => {
  for (const options of [
    {}, { endpoint: 'http://example.com/api/otlp/v1/metrics', apiKey: 'secret' },
    { endpoint: 'https://secret@example.com', apiKey: 'secret' },
    { endpoint: 'https://example.com?secret=secret', apiKey: 'secret' },
    { endpoint: 'https://example.com', apiKey: 'secret\r\nBad: header' },
    { endpoint: 'https://example.com', apiKey: 'secret', serviceName: 'contains spaces' },
    { endpoint: 'https://example.com', apiKey: 'secret', exportIntervalMs: 0 },
  ]) assert.throws(() => initCurve(options), error => error instanceof CurveConfigError && !error.message.includes('secret'));
});

test('path normalization removes queries, identifiers and unsafe segments', () => {
  assert.equal(normalizeRoute('/accounts/123?token=secret'), '/accounts/:id');
  assert.equal(normalizeRoute('/users/person%40mail.com'), '/users/:redacted');
  assert.equal(normalizeRoute('/orders/:orderId'), '/orders/:orderId');
  assert.equal(normalizeRoute('/%bad'), '/:redacted');
  assert.equal(normalizeRoute('/tx/' + 'a'.repeat(64)), '/tx/:hash');
});

test('native HTTP produces delta duration histograms, accurate statuses and private attributes', async t => {
  const { endpoint, batches } = await sink(t);
  const original = http.Server.prototype.emit;
  const options = { endpoint, apiKey: 'test-key', serviceName: 'payments', ignoredPaths: ['/health'] };
  const cdk = initCurve(options);
  t.after(() => cdk.shutdown());
  assert.equal(initCurve(options), cdk);
  assert.throws(() => initCurve({ ...options, serviceName: 'other' }), /different options/);
  const app = http.createServer((req, res) => { res.statusCode = req.url.startsWith('/fail') ? 503 : 201; res.end('ok'); });
  const base = await listen(app);
  t.after(() => close(app));
  for (const path of ['/orders/123?token=topsecret', '/orders/456', '/fail', '/health']) await (await fetch(base + path, { headers: { 'X-Private': 'private-header' } })).text();
  const status = await cdk.flush();
  assert.equal(status.observedRequests, 3);
  assert.equal(count(batches), 3);
  assert.ok(metrics(batches).every(m => m.name === 'http.server.request.duration' && m.unit === 's' && m.histogram.aggregationTemporality === 1));
  assert.equal(Number(points(batches).find(p => attrs(p)['http.route'] === '/orders/:id').count), 2);
  assert.ok(points(batches).some(p => attrs(p)['http.response.status_code'] === 503));
  assert.ok(points(batches).every(p => p.bucketCounts.reduce((sum, n) => sum + Number(n), 0) === Number(p.count)));
  const wire = JSON.stringify(batches.map(b => b.body));
  for (const secret of ['topsecret', 'private-header', 'test-key', '127.0.0.1', 'traceId']) assert.ok(!wire.includes(secret), secret);
  assert.equal(batches[0].authorization, 'Bearer test-key');
  await cdk.flush();
  assert.equal(count(batches), 3, 'empty flush must not repeat the cumulative count');
  await (await fetch(base + '/orders/789')).text();
  await cdk.flush();
  assert.equal(count(batches), 4);
  await cdk.shutdown();
  assert.equal(http.Server.prototype.emit, original);
  await assert.rejects(cdk.flush(), /shut down/);
});

test('Express templates and mounted routers are read after routing completes', async t => {
  const express = require('../../../node_modules/express');
  const { endpoint, batches } = await sink(t);
  const cdk = initCurve({ endpoint, apiKey: 'key', serviceName: 'express' });
  t.after(() => cdk.shutdown());
  const app = express();
  const router = express.Router();
  router.get('/orders/:orderId', (req, res) => res.json({ ok: true }));
  app.use('/api', router);
  const server = http.createServer(app);
  const base = await listen(server);
  t.after(() => close(server));
  await (await fetch(base + '/api/orders/123?secret=yes')).text();
  await cdk.flush();
  assert.equal(attrs(points(batches)[0])['http.route'], '/api/orders/:orderId');
});

test('failed delivery is observable but does not break the application', async t => {
  const { endpoint } = await sink(t, 401);
  const errors = [];
  const cdk = initCurve({ endpoint, apiKey: 'invalid', onError: error => errors.push(error.code) });
  t.after(() => cdk.shutdown().catch(() => {}));
  const server = http.createServer((req, res) => res.end('still working'));
  const base = await listen(server);
  t.after(() => close(server));
  assert.equal(await (await fetch(base)).text(), 'still working');
  await assert.rejects(cdk.flush(), { code: 'CURVE_EXPORT_FAILED' });
  assert.equal(cdk.getStatus().failedBatches, 1);
  assert.deepEqual(errors, ['CURVE_EXPORT_FAILED']);
  assert.equal(await (await fetch(base)).text(), 'still working');
});

test('bounded cardinality retains status and method rather than inventing errors', async t => {
  const { endpoint, batches } = await sink(t);
  const cdk = initCurve({ endpoint, apiKey: 'key', maxSeries: 1 });
  t.after(() => cdk.shutdown());
  const server = http.createServer((req, res) => { res.statusCode = req.url === '/two' ? 404 : 200; res.end(); });
  const base = await listen(server);
  t.after(() => close(server));
  for (const path of ['/one', '/two', '/three']) await (await fetch(base + path)).text();
  await cdk.flush();
  assert.equal(count(batches), 3);
  assert.equal(cdk.getStatus().trackedSeries, 1);
  assert.equal(cdk.getStatus().overflowRequests, 2);
  assert.ok(points(batches).some(p => attrs(p)['http.route'] === '/:overflow' && attrs(p)['http.response.status_code'] === 404));
});

test('route resolver errors and diagnostic errors cannot crash host requests', async t => {
  const { endpoint, batches } = await sink(t);
  const cdk = initCurve({ endpoint, apiKey: 'key', routeResolver() { throw new Error('private'); } });
  t.after(() => cdk.shutdown());
  const app = http.createServer((req, res) => res.end('ok'));
  const base = await listen(app);
  t.after(() => close(app));
  await (await fetch(base + '/safe/123')).text();
  await cdk.flush();
  assert.equal(attrs(points(batches)[0])['http.route'], '/safe/:id');
});

test('HTTPS response is observed once despite HTTP/HTTPS prototype inheritance', async t => {
  const { endpoint, batches } = await sink(t);
  const cdk = initCurve({ endpoint, apiKey: 'key' });
  t.after(() => cdk.shutdown());
  // Public test-only certificate and key; never use these in a deployed service.
  const server = https.createServer({ key: readFileSync(__dirname + '/fixtures/localhost-key.pem'), cert: readFileSync(__dirname + '/fixtures/localhost-cert.pem') }, (req, res) => res.end('secure'));
  const base = (await listen(server)).replace('http:', 'https:');
  t.after(() => close(server));
  await new Promise((resolve, reject) => https.get(base + '/secure/123', { ca: readFileSync(__dirname + '/fixtures/localhost-cert.pem') }, res => { res.resume(); res.once('end', resolve); }).once('error', reject));
  await cdk.flush();
  assert.equal(count(batches), 1);
  assert.equal(attrs(points(batches)[0])['http.route'], '/secure/:id');
});

test('an aborted response is recorded once as an observed 499', async t => {
  const { endpoint, batches } = await sink(t);
  const cdk = initCurve({ endpoint, apiKey: 'key' });
  t.after(() => cdk.shutdown());
  const server = http.createServer((req, res) => { res.writeHead(200); res.write('partial'); });
  const base = await listen(server);
  t.after(() => close(server));
  await new Promise((resolve, reject) => http.get(base + '/stream', res => {
    res.on('error', () => {});
    res.once('data', () => { res.destroy(); setTimeout(resolve, 20); });
  }).once('error', reject));
  await cdk.flush();
  assert.equal(count(batches), 1);
  assert.equal(attrs(points(batches)[0])['http.response.status_code'], 499);
});

test('background exports happen without refresh or an explicit flush', async t => {
  const { endpoint, batches } = await sink(t);
  const cdk = initCurve({ endpoint, apiKey: 'key', exportIntervalMs: 1000, exportTimeoutMs: 200 });
  t.after(() => cdk.shutdown());
  const server = http.createServer((req, res) => res.end('ok'));
  const base = await listen(server);
  t.after(() => close(server));
  await (await fetch(base)).text();
  const deadline = Date.now() + 3000;
  while (cdk.getStatus().exportedBatches === 0 && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(count(batches), 1);
  assert.equal(cdk.getStatus().lastErrorCode, null);
});

test('shutdown leaves a later third-party emit wrapper intact', async t => {
  const { endpoint, batches } = await sink(t);
  const original = Object.getOwnPropertyDescriptor(http.Server.prototype, 'emit');
  const cdk = initCurve({ endpoint, apiKey: 'key' });
  const wrapped = http.Server.prototype.emit;
  function thirdParty(...args) { return Reflect.apply(wrapped, this, args); }
  http.Server.prototype.emit = thirdParty;
  t.after(async () => {
    await cdk.shutdown();
    if (original) Object.defineProperty(http.Server.prototype, 'emit', original);
    else delete http.Server.prototype.emit;
  });
  await cdk.shutdown();
  assert.equal(http.Server.prototype.emit, thirdParty);
  const server = http.createServer((req, res) => res.end('ok'));
  const base = await listen(server);
  t.after(() => close(server));
  await (await fetch(base)).text();
  assert.equal(count(batches), 0);
});

test('unresponsive export times out with a safe failure and the app keeps serving', async t => {
  const pending = new Set();
  const receiver = http.createServer((req, res) => { req.resume(); pending.add(res); res.once('close', () => pending.delete(res)); });
  const endpoint = await listen(receiver) + '/api/otlp/v1/metrics';
  t.after(async () => { for (const res of pending) res.end('{}'); receiver.closeAllConnections(); await close(receiver); });
  const cdk = initCurve({ endpoint, apiKey: 'do-not-leak-this', exportTimeoutMs: 100, onError() { throw new Error('bad callback'); } });
  t.after(() => cdk.shutdown().catch(() => {}));
  const server = http.createServer((req, res) => res.end('available'));
  const base = await listen(server);
  t.after(() => close(server));
  await (await fetch(base)).text();
  await assert.rejects(cdk.flush(), error => error.code === 'CURVE_EXPORT_FAILED' && !error.message.includes('do-not-leak-this'));
  assert.equal(cdk.getStatus().failedBatches, 1);
  assert.equal(await (await fetch(base)).text(), 'available');
});

test('an existing global OpenTelemetry provider remains owned by the host', async t => {
  const { metrics: globalMetrics } = require('@opentelemetry/api');
  const { MeterProvider } = require('@opentelemetry/sdk-metrics');
  const host = new MeterProvider();
  globalMetrics.setGlobalMeterProvider(host);
  t.after(async () => { globalMetrics.disable(); await host.shutdown(); });
  const before = globalMetrics.getMeterProvider();
  const { endpoint } = await sink(t);
  const cdk = initCurve({ endpoint, apiKey: 'key' });
  t.after(() => cdk.shutdown());
  assert.equal(globalMetrics.getMeterProvider(), before);
  await cdk.shutdown();
  assert.equal(globalMetrics.getMeterProvider(), before);
});
