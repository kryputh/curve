import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createApp } from '../server/app.mjs';
import { createProjectCredential, isProjectCredential } from '../server/project-credentials.mjs';

function request(base, path, { cookie, token, body, method = 'GET' } = {}) {
  return fetch(base + path, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function payload(projectId, time = Date.now()) {
  return { resourceMetrics: [{ resource: { attributes: [{ key: 'tenant.id', value: { stringValue: projectId } }, { key: 'service.name', value: { stringValue: 'credential-test' } }] }, scopeMetrics: [{ metrics: [{ name: 'http.server.request.count', sum: { aggregationTemporality: 1, dataPoints: [{ timeUnixNano: String(BigInt(time) * 1000000n), asInt: '2', attributes: [{ key: 'http.route', value: { stringValue: '/credential-test' } }, { key: 'http.response.status_code', value: { intValue: '200' } }] }] } }] }] }] };
}

test('creates strong one-time credentials with injectable deterministic entropy', () => {
  const credential = createProjectCredential({ randomBytesFn: size => new Uint8Array(size).fill(0xab), hashFn: value => 'a'.repeat(64) });
  assert.equal(credential.secret, `cv_${'ab'.repeat(32)}`);
  assert.equal(credential.hash, 'a'.repeat(64));
  assert.equal(isProjectCredential(credential.secret), true);
  assert.equal(isProjectCredential('cv_short'), false);
  const actual = createProjectCredential();
  assert.equal(actual.hash, createHash('sha256').update(actual.secret).digest('hex'));
  assert.notEqual(createProjectCredential().secret, actual.secret);
  assert.throws(() => createProjectCredential({ randomBytesFn: () => new Uint8Array(31) }));
});

test('rotates, revokes and restores project credentials atomically without deleting records or leaking hashes', async () => {
  const service = await createApp();
  const server = service.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const tenantLogin = await request(base, '/api/auth/demo', { method: 'POST', body: { role: 'tenant' } });
    const tenantCookie = tenantLogin.headers.get('set-cookie').split(';')[0];
    const operatorLogin = await request(base, '/api/auth/demo', { method: 'POST', body: { role: 'operator' } });
    const operatorCookie = operatorLogin.headers.get('set-cookie').split(';')[0];
    const created = await request(base, '/api/projects', { method: 'POST', cookie: tenantCookie, body: { name: 'Credential lifecycle', domain: 'credentials.example' } });
    assert.equal(created.status, 201);
    const { project, apiKey: original } = await created.json();
    assert.equal(isProjectCredential(original), true);
    assert.equal(JSON.stringify(project).includes('key_hash'), false);
    assert.equal((await (await request(base, '/api/projects', { cookie: tenantCookie })).text()).includes(original), false);
    assert.equal((await request(base, '/api/otlp/v1/metrics', { token: original, method: 'POST', body: payload(project.id) })).status, 200);
    const before = (await service.db.query('SELECT key_hash,owner_id,enrollment FROM projects WHERE id=$1', [project.id])).rows[0];
    const recordsBefore = (await service.db.query('SELECT count(*)::int AS count FROM records WHERE project_id=$1', [project.id])).rows[0].count;
    const rollupsBefore = (await service.db.query('SELECT count(*)::int AS count FROM api_daily WHERE project_id=$1', [project.id])).rows[0].count;

    const rotated = await request(base, `/api/projects/${project.id}/keys/rotate`, { cookie: tenantCookie, method: 'POST' });
    assert.equal(rotated.status, 200);
    const { apiKey: replacement } = await rotated.json();
    assert.notEqual(replacement, original);
    assert.equal((await request(base, '/api/otlp/v1/metrics', { token: original, method: 'POST', body: payload(project.id, Date.now() + 1) })).status, 401);
    assert.equal((await request(base, '/api/otlp/v1/metrics', { token: replacement, method: 'POST', body: payload(project.id, Date.now() + 2) })).status, 200);
    const afterRotate = (await service.db.query('SELECT key_hash,owner_id,enrollment FROM projects WHERE id=$1', [project.id])).rows[0];
    assert.equal(afterRotate.owner_id, before.owner_id);
    assert.equal(afterRotate.enrollment, before.enrollment);
    assert.notEqual(afterRotate.key_hash, before.key_hash);

    assert.equal((await request(base, `/api/projects/${project.id}/keys`, { cookie: tenantCookie, method: 'DELETE' })).status, 200);
    assert.equal((await request(base, `/api/projects/${project.id}/keys`, { cookie: tenantCookie, method: 'DELETE' })).status, 200);
    assert.equal((await request(base, '/api/otlp/v1/metrics', { token: replacement, method: 'POST', body: payload(project.id, Date.now() + 3) })).status, 401);
    const restored = await request(base, `/api/projects/${project.id}/keys/rotate`, { cookie: operatorCookie, method: 'POST' });
    assert.equal(restored.status, 200);
    const { apiKey: restoredKey } = await restored.json();
    assert.equal((await request(base, '/api/otlp/v1/metrics', { token: restoredKey, method: 'POST', body: payload(project.id, Date.now() + 4) })).status, 200);
    assert.equal((await service.db.query('SELECT count(*)::int AS count FROM records WHERE project_id=$1', [project.id])).rows[0].count, recordsBefore + 2);
    assert.equal((await service.db.query('SELECT count(*)::int AS count FROM api_daily WHERE project_id=$1', [project.id])).rows[0].count, rollupsBefore);

    assert.equal((await request(base, `/api/projects/${project.id}/keys/rotate`, { cookie: tenantCookie, method: 'POST' })).status, 200);
    assert.equal((await request(base, '/api/projects/demo-orbit/keys', { cookie: tenantCookie, method: 'DELETE' })).status, 404);
    assert.equal((await request(base, '/api/projects/demo-orbit/keys/rotate', { cookie: tenantCookie, method: 'POST' })).status, 404);
    assert.equal((await request(base, `/api/projects/${project.id}/keys`, { method: 'DELETE' })).status, 401);
    assert.equal((await request(base, '/api/projects/missing/keys/rotate', { cookie: operatorCookie, method: 'POST' })).status, 404);
    assert.equal((await request(base, '/api/projects/missing/keys', { cookie: operatorCookie, method: 'DELETE' })).status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await service.close();
  }
});

