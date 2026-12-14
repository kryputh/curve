import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server/app.mjs';
import { initCurve } from '../packages/cdk/src/index.mjs';

test('CDK auto-observation reaches actual Curve intake and reporting without a collector', async () => {
  // Existing isolated test adapter, never the developer's data directory.
  const service = await createApp({ seed: false });
  const collector = service.app.listen(0, '127.0.0.1');
  await new Promise(resolve => collector.once('listening', resolve));
  const base = `http://127.0.0.1:${collector.address().port}`;
  let cdk;
  let app;
  try {
    const headers = { 'Content-Type': 'application/json' };
    const login = await fetch(base + '/api/auth/demo', { method: 'POST', headers, body: JSON.stringify({ role: 'tenant' }) });
    assert.equal(login.status, 200);
    const Cookie = login.headers.get('set-cookie').split(';')[0];
    const created = await fetch(base + '/api/projects', { method: 'POST', headers: { ...headers, Cookie }, body: JSON.stringify({ name: 'CDK verification', domain: 'cdk.example' }) });
    assert.equal(created.status, 201);
    const { project, apiKey } = await created.json();
    cdk = initCurve({ endpoint: base + '/api/otlp/v1/metrics', apiKey, serviceName: 'cdk-checkout' });
    app = http.createServer((req, res) => { res.statusCode = req.url.startsWith('/failure') ? 503 : 201; res.end('actual application response'); });
    await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
    const appBase = `http://127.0.0.1:${app.address().port}`;
    for (const path of ['/orders/123?secret=do-not-store', '/orders/456', '/failure']) await (await fetch(appBase + path)).text();
    const delivered = await cdk.flush();
    assert.equal(delivered.observedRequests, 3);
    assert.equal(delivered.failedBatches, 0);
    assert.ok(delivered.exportedBatches > 0);
    await cdk.flush(); // Verifies delta, not cumulative replay.
    await cdk.shutdown();
    const response = await fetch(base + `/api/projects/${project.id}/overview`, { headers: { Cookie } });
    assert.equal(response.status, 200);
    const report = await response.json();
    assert.equal(report.metrics.apiRequests, 3);
    assert.deepEqual(report.statusCodes, [{ status: 201, count: 2 }, { status: 503, count: 1 }]);
    assert.ok(report.endpoints.some(row => row.path === '/orders/:id'));
    assert.ok(!JSON.stringify(report).includes('do-not-store'));
    console.log(JSON.stringify({ endpoint: `/api/projects/${project.id}/overview`, apiRequests: report.metrics.apiRequests, statusCodes: report.statusCodes, paths: report.endpoints.map(row => row.path), delivery: delivered }));
    // Verify a real intake rejection, not only a mocked failing receiver.
    cdk = initCurve({ endpoint: base + '/api/otlp/v1/metrics', apiKey: 'invalid-project-write-key', serviceName: 'rejected-cdk' });
    assert.equal((await fetch(appBase + '/orders/789')).status, 201);
    await assert.rejects(cdk.flush(), { code: 'CURVE_EXPORT_FAILED' });
    assert.equal(cdk.getStatus().failedBatches, 1);
    await cdk.shutdown();
    const unchanged = await (await fetch(base + `/api/projects/${project.id}/overview`, { headers: { Cookie } })).json();
    assert.equal(unchanged.metrics.apiRequests, 3, 'invalid credentials must not contribute measurements');
  } finally {
    await cdk?.shutdown().catch(() => {});
    if (app) await new Promise(resolve => app.close(resolve));
    await new Promise(resolve => collector.close(resolve));
    await service.close();
  }
});
