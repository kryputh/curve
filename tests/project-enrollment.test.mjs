import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { approveEnrollment, EnrollmentDecisionError, initialEnrollment } from '../server/project-enrollment.mjs';

function request(base, path, { cookie, token, body, method = 'GET' } = {}) {
  return fetch(base + path, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function payload(projectId, time = Date.now()) {
  return { resourceMetrics: [{ resource: { attributes: [{ key: 'tenant.id', value: { stringValue: projectId } }] }, scopeMetrics: [{ metrics: [{ name: 'http.server.request.count', sum: { aggregationTemporality: 1, dataPoints: [{ timeUnixNano: String(BigInt(time) * 1000000n), asInt: '2', attributes: [{ key: 'http.route', value: { stringValue: '/enrollment-test' } }, { key: 'http.response.status_code', value: { intValue: '200' } }] }] } }] }] }] };
}

test('initial enrollment and approval decisions are strict and idempotent', () => {
  assert.equal(initialEnrollment({ mode: 'open', role: 'tenant' }), 'approved');
  assert.equal(initialEnrollment({ mode: 'open', role: 'operator' }), 'approved');
  assert.equal(initialEnrollment({ mode: 'approval', role: 'tenant' }), 'pending');
  assert.equal(initialEnrollment({ mode: 'approval', role: 'operator' }), 'approved');
  for (const input of [{ mode: 'invalid', role: 'tenant' }, { mode: 'open', role: 'admin' }, {}]) {
    assert.throws(() => initialEnrollment(input), error => error instanceof EnrollmentDecisionError && error.status === 400);
  }
  assert.throws(() => approveEnrollment({ enrollment: 'pending' }, { role: 'tenant' }), error => error.status === 403);
  assert.deepEqual(approveEnrollment({ enrollment: 'pending' }, { role: 'operator' }), { enrollment: 'approved', changed: true });
  assert.deepEqual(approveEnrollment({ enrollment: 'approved' }, { role: 'operator' }), { enrollment: 'approved', changed: false });
  assert.throws(() => approveEnrollment(null, { role: 'operator' }), error => error.status === 404);
  assert.throws(() => approveEnrollment({ enrollment: 'unknown' }, { role: 'operator' }), error => error.status === 400);
});

test('approval mode gates tenant collection and changes only enrollment', async () => {
  const service = await createApp({ enrollmentMode: 'approval' });
  const server = service.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const tenantLogin = await request(base, '/api/auth/demo', { method: 'POST', body: { role: 'tenant' } });
    const tenantCookie = tenantLogin.headers.get('set-cookie').split(';')[0];
    const operatorLogin = await request(base, '/api/auth/demo', { method: 'POST', body: { role: 'operator' } });
    const operatorCookie = operatorLogin.headers.get('set-cookie').split(';')[0];

    const tenantCreated = await request(base, '/api/projects', { method: 'POST', cookie: tenantCookie, body: { name: 'Pending enrollment', domain: 'pending.example' } });
    assert.equal(tenantCreated.status, 201);
    const { project, apiKey } = await tenantCreated.json();
    assert.equal(project.enrollment, 'pending');
    const operatorCreated = await request(base, '/api/projects', { method: 'POST', cookie: operatorCookie, body: { name: 'Operator enrollment', domain: 'operator.example' } });
    assert.equal(operatorCreated.status, 201);
    assert.equal((await operatorCreated.json()).project.enrollment, 'approved');

    const before = (await service.db.query('SELECT owner_id,key_hash,name,domain,network,enrollment FROM projects WHERE id=$1', [project.id])).rows[0];
    const recordCount = () => service.db.query('SELECT count(*)::int AS count FROM records WHERE project_id=$1', [project.id]).then(result => result.rows[0].count);
    const beforeRecords = await recordCount();

    assert.equal((await request(base, `/api/projects/${project.id}/approve`, { method: 'POST', cookie: tenantCookie })).status, 403);
    assert.equal((await request(base, `/api/projects/${project.id}/web`, { method: 'POST', cookie: tenantCookie, body: {} })).status, 403);
    assert.equal((await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: apiKey, body: payload(project.id) })).status, 403);

    const approved = await request(base, `/api/projects/${project.id}/approve`, { method: 'POST', cookie: operatorCookie });
    assert.equal(approved.status, 200);
    assert.equal((await approved.json()).project.enrollment, 'approved');
    const after = (await service.db.query('SELECT owner_id,key_hash,name,domain,network,enrollment FROM projects WHERE id=$1', [project.id])).rows[0];
    assert.equal(after.owner_id, before.owner_id);
    assert.equal(after.key_hash, before.key_hash);
    assert.equal(after.name, before.name);
    assert.equal(after.domain, before.domain);
    assert.equal(after.network, before.network);
    assert.equal(after.enrollment, 'approved');
    assert.equal(await recordCount(), beforeRecords);

    const repeat = await request(base, `/api/projects/${project.id}/approve`, { method: 'POST', cookie: operatorCookie });
    assert.equal(repeat.status, 200);
    assert.equal((await repeat.json()).project.enrollment, 'approved');
    assert.equal((await service.db.query('SELECT key_hash,owner_id FROM projects WHERE id=$1', [project.id])).rows[0].key_hash, before.key_hash);

    const ingested = await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: apiKey, body: payload(project.id, Date.now() + 1000) });
    assert.equal(ingested.status, 200);
    assert.equal(await recordCount() > beforeRecords, true);
    assert.equal((await request(base, '/api/projects/missing/approve', { method: 'POST', cookie: operatorCookie })).status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await service.close();
  }
});

