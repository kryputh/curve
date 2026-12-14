import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));

function start(env = {}) {
  const child = spawn(process.execPath, ['server/index.mjs', '--dev'], {
    cwd: root,
    env: { ...process.env, ...env, PORT: env.PORT ?? '0', NODE_ENV: env.NODE_ENV ?? 'development' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  return { child, get output() { return output; } };
}

async function waitForServer(processInfo, { timeoutMs = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const {child} = processInfo;
    let timer;
    const cleanup = () => {
      clearTimeout(timer);
      child.stdout.off('data', check); child.stderr.off('data', check);
      child.off('exit', exited); child.off('error', failed);
    };
    const finish = (error, base) => { cleanup(); error ? reject(error) : resolve(base); };
    const exited = () => finish(new Error(`API exited: ${processInfo.output}`));
    const failed = error => finish(error);
    const check = () => {
      const match = processInfo.output.match(/Curve development listening on 127\.0\.0\.1:(\d+)/);
      if (match) return finish(null, `http://127.0.0.1:${Number(match[1])}`);
      if (child.exitCode !== null || child.signalCode !== null) exited();
    };
    child.stdout.on('data', check); child.stderr.on('data', check);
    child.once('exit', exited); child.once('error', failed);
    timer = setTimeout(() => finish(new Error(`Timed out waiting for API: ${processInfo.output}`)), timeoutMs);
    check();
  });
}

async function stop(processInfo) {
  const {child} = processInfo;
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill('SIGTERM');
  const force = setTimeout(() => child.kill('SIGKILL'), 5000);
  try { await exited; } finally { clearTimeout(force); }
}

test('startup wait cleans up after timeout and signal termination without keeping polling alive', async () => {
  for (const signalCode of [null, 'SIGTERM']) {
    const child = Object.assign(new EventEmitter(), {stdout:new EventEmitter(),stderr:new EventEmitter(),exitCode:null,signalCode});
    await assert.rejects(waitForServer({child,output:''}, {timeoutMs:20}), signalCode ? /API exited/ : /Timed out/);
    assert.equal(child.stdout.listenerCount('data'),0);
    assert.equal(child.stderr.listenerCount('data'),0);
    assert.equal(child.listenerCount('exit'),0);
    assert.equal(child.listenerCount('error'),0);
  }
});

function payload(projectId) {
  const now = Date.now();
  return { resourceMetrics: [{ resource: { attributes: [{ key: 'tenant.id', value: { stringValue: projectId } }, { key: 'service.name', value: { stringValue: 'dev-service' } }] }, scopeMetrics: [{ metrics: [{ name: 'http.server.request.duration', unit: 'ms', histogram: { aggregationTemporality: 1, dataPoints: [{ timeUnixNano: String(BigInt(now) * 1000000n), count: '2', sum: 0.2, explicitBounds: [100], bucketCounts: ['1', '1'], attributes: [{ key: 'http.route', value: { stringValue: '/dev' } }, { key: 'http.response.status_code', value: { intValue: '200' } }] }] } }] }] }] };
}

test('normal --dev serves isolated API workflow without disk or production credentials', async () => {
  const processInfo = start();
  try {
    const base = await waitForServer(processInfo);
    assert.match(processInfo.output, /temporary in-memory storage/);
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.status, 'ok');
    assert.equal(health.storage, 'temporary');
    assert.equal(health.resetsOnRestart, true);
    const me = await fetch(`${base}/api/auth/me`);
    assert.equal(me.status, 200);
    assert.equal((await me.json()).user.role, 'operator');
    const created = await fetch(`${base}/api/projects`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Dev runtime', domain: 'dev-runtime.example' }) });
    assert.equal(created.status, 201);
    const { project, apiKey } = await created.json();
    const ingested = await fetch(`${base}/api/otlp/v1/metrics`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }, body: JSON.stringify(payload(project.id)) });
    assert.equal(ingested.status, 200);
    const report = await (await fetch(`${base}/api/projects/${project.id}/overview`)).json();
    assert.equal(report.metrics.apiRequests, 2);
    const evidence = await fetch(`${base}/api/projects/${project.id}/evidence`);
    assert.equal(evidence.status, 200);
    assert.equal((await evidence.json()).schemaVersion, 'curve-evidence/1');
    const csv = await fetch(`${base}/api/projects/${project.id}/export`);
    assert.equal(csv.status, 200);
    assert.match(await csv.text(), /date,pageviews,api_requests/);
  } finally {
    await stop(processInfo);
  }
});

test('--dev rejects production database and disk settings before opening them', async () => {
  const rejectedPath = join(root, `data/dev-rejected-${process.pid}-${Date.now()}`);
  const processInfo = start({ CURVE_DATABASE_URL: 'postgres://127.0.0.1:1/should-not-connect', CURVE_DATA_DIR: rejectedPath });
  const [code] = await once(processInfo.child, 'exit');
  assert.notEqual(code, 0);
  assert.match(processInfo.output, /--dev requires isolated temporary settings/);
  assert.match(processInfo.output, /CURVE_DATABASE_URL/);
  await assert.rejects(access(rejectedPath));
});

test('production NODE_ENV rejects development preview startup', async () => {
  const processInfo = start({ NODE_ENV: 'production' });
  const [code] = await once(processInfo.child, 'exit');
  assert.notEqual(code, 0);
  assert.match(processInfo.output, /Preview modes --dev and --layout are disabled/);
});

test('invalid PORT fails before startup', async () => {
  const processInfo = start({ PORT: 'not-a-port' });
  const [code] = await once(processInfo.child, 'exit');
  assert.notEqual(code, 0);
  assert.match(processInfo.output, /PORT must be an integer/);
});

