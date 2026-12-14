'use strict';
// Run against a fresh directory containing an installed package tarball.
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { createRequire } = require('node:module');

async function main() {
  const directory = resolve(process.argv[2]);
  const consumerRequire = createRequire(resolve(directory, 'consumer.cjs'));
  assert.ok(consumerRequire.resolve('@curve-analytics/cdk').startsWith(directory));
  const batches = [];
  const receiver = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    assert.equal(req.headers.authorization, 'Bearer packed-consumer-key');
    batches.push(JSON.parse(Buffer.concat(chunks).toString()));
    res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
  });
  await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${receiver.address().port}/api/otlp/v1/metrics`;
  try {
    for (const esm of [false, true]) {
      const entry = resolve(directory, esm ? 'consumer.mjs' : 'consumer.cjs');
      const source = esm
        ? "import http from 'node:http'; import { initCurve } from '@curve-analytics/cdk';"
        : "const http = require('node:http'); const { initCurve } = require('@curve-analytics/cdk');";
      writeFileSync(entry, source + `
        (async () => {
          const curve = initCurve(); // Same instance already started by the preload.
          const server = http.createServer((req, res) => res.end('packed consumer'));
          await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
          await (await fetch('http://127.0.0.1:' + server.address().port + '/orders/123?private=yes')).text();
          const status = await curve.flush();
          if (status.observedRequests !== 1 || status.failedBatches !== 0) throw Error('Wrong delivery status');
          await new Promise(resolve => server.close(resolve));
          await curve.shutdown();
          console.log(JSON.stringify({ mode: '${esm ? 'esm' : 'commonjs'}', observed: status.observedRequests, exported: status.exportedBatches }));
        })().catch(error => { console.error(error); process.exitCode = 1; });
      `);
      const output = await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [esm ? '--import' : '--require', '@curve-analytics/cdk/register', entry], {
          cwd: directory,
          env: { ...process.env, CURVE_ENDPOINT: endpoint, CURVE_API_KEY: 'packed-consumer-key', CURVE_SERVICE_NAME: esm ? 'packed-esm' : 'packed-commonjs' },
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let stdout = '', stderr = '';
        const timer = setTimeout(() => { child.kill(); reject(new Error('Packed consumer did not exit within 15 seconds')); }, 15000);
        child.stdout.on('data', data => { stdout += data; });
        child.stderr.on('data', data => { stderr += data; });
        child.once('error', reject);
        child.once('exit', code => {
          clearTimeout(timer);
          if (code !== 0) reject(new Error(`Packed consumer failed (${code}): ${stderr}`));
          else resolve(stdout.trim());
        });
      });
      console.log(output);
    }
    const points = batches.flatMap(batch => batch.resourceMetrics.flatMap(r => r.scopeMetrics.flatMap(s => s.metrics.flatMap(m => {
      assert.equal(m.histogram.aggregationTemporality, 1);
      return m.histogram.dataPoints;
    }))));
    assert.equal(points.reduce((sum, point) => sum + Number(point.count), 0), 2);
    assert.ok(!JSON.stringify(batches).includes('private=yes'));
    console.log('Packed package: fresh installation, CJS/ESM preload, authenticated export and clean exit verified.');
  } finally {
    await new Promise(resolve => receiver.close(resolve));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
