import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOtlp } from '../server/core.mjs';
import { createApp } from '../server/app.mjs';
import { CollectionPausedError, getCollectionPreferences, requireCollectionEnabled, validatePrivacyPatch } from '../server/project-privacy.mjs';
import { storeMetrics } from '../server/ingestion.mjs';

function request(base, path, { cookie, token, body, method = 'GET' } = {}) {
  return fetch(base + path, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function payload(projectId, time = Date.now()) {
  return { resourceMetrics: [{ resource: { attributes: [{ key: 'tenant.id', value: { stringValue: projectId } }] }, scopeMetrics: [{ metrics: [{ name: 'http.server.request.count', sum: { aggregationTemporality: 1, dataPoints: [{ timeUnixNano: String(BigInt(time) * 1000000n), asInt: '2', attributes: [{ key: 'http.route', value: { stringValue: '/privacy' } }, { key: 'http.response.status_code', value: { intValue: '200' } }] }] } }] }] }] };
}

test('privacy helpers validate strict patches, default enabled sources and pause errors', () => {
  assert.deepEqual(validatePrivacyPatch({ webCollectionEnabled: false }), { webCollectionEnabled: false });
  assert.deepEqual(validatePrivacyPatch({ webCollectionEnabled: true, apiCollectionEnabled: false }), { webCollectionEnabled: true, apiCollectionEnabled: false });
  assert.deepEqual(getCollectionPreferences({}), { webCollectionEnabled: true, apiCollectionEnabled: true });
  assert.throws(() => getCollectionPreferences({ web_collection_enabled: null }), /Persisted privacy preferences/);
  assert.throws(() => getCollectionPreferences({ api_collection_enabled: 'false' }), /Persisted privacy preferences/);
  assert.throws(() => validatePrivacyPatch({}), /Privacy preferences/);
  assert.throws(() => validatePrivacyPatch({ webCollectionEnabled: 'false' }), /Privacy preferences/);
  assert.throws(() => validatePrivacyPatch({ apiCollectionEnabled: false, extra: true }), /Privacy preferences/);
  assert.throws(() => validatePrivacyPatch([]), /Privacy preferences/);
  assert.equal(requireCollectionEnabled({ web_collection_enabled: true }, 'web'), true);
  assert.throws(() => requireCollectionEnabled({ api_collection_enabled: false }, 'api'), error => error instanceof CollectionPausedError && error.status === 403);
});

test('project privacy pauses new API collection transactionally and resumes with the same key', async () => {
  const service = await createApp();
  const server = service.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const tenantLogin = await request(base, '/api/auth/demo', { method: 'POST', body: { role: 'tenant' } });
    const tenantCookie = tenantLogin.headers.get('set-cookie').split(';')[0];
    const operatorLogin = await request(base, '/api/auth/demo', { method: 'POST', body: { role: 'operator' } });
    const operatorCookie = operatorLogin.headers.get('set-cookie').split(';')[0];
    const created = await request(base, '/api/projects', { method: 'POST', cookie: tenantCookie, body: { name: 'Privacy controls', domain: 'privacy.example' } });
    assert.equal(created.status, 201);
    const { project, apiKey } = await created.json();
    const initial = await request(base, `/api/projects/${project.id}/privacy`, { cookie: tenantCookie });
    assert.equal(initial.status, 200);
    const initialBody = await initial.json();
    assert.deepEqual(initialBody.preferences, { webCollectionEnabled: true, apiCollectionEnabled: true });
    assert.deepEqual(initialBody.safeguards, { respectDoNotTrack: true, respectGlobalPrivacyControl: true, anonymousWebOnly: true, rawTracesStored: false, rawLogsStored: false });
    assert.equal((await request(base, '/api/projects/demo-orbit/privacy', { cookie: tenantCookie })).status, 404);
    assert.equal((await request(base, `/api/projects/${project.id}/privacy`, { method: 'PATCH', cookie: tenantCookie, body: { safeguards: false } })).status, 400);
    assert.equal((await request(base, `/api/projects/${project.id}/privacy`, { method: 'PATCH', cookie: tenantCookie, body: {} })).status, 400);

    assert.equal((await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: apiKey, body: payload(project.id, Date.now() - 1000) })).status, 200);
    const stale = (await service.db.query('SELECT * FROM projects WHERE id=$1', [project.id])).rows[0];
    const recordsBefore = (await service.db.query('SELECT count(*)::int AS count FROM records WHERE project_id=$1', [project.id])).rows[0].count;
    const rollupsBefore = (await service.db.query('SELECT count(*)::int AS count FROM api_daily WHERE project_id=$1', [project.id])).rows[0].count;
    const paused = await request(base, `/api/projects/${project.id}/privacy`, { method: 'PATCH', cookie: tenantCookie, body: { apiCollectionEnabled: false } });
    assert.equal(paused.status, 200);
    assert.equal((await paused.json()).preferences.apiCollectionEnabled, false);
    assert.equal((await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: apiKey, body: payload(project.id) })).status, 403);
    assert.equal((await service.db.query('SELECT count(*)::int AS count FROM records WHERE project_id=$1', [project.id])).rows[0].count, recordsBefore);
    assert.equal((await service.db.query('SELECT count(*)::int AS count FROM api_daily WHERE project_id=$1', [project.id])).rows[0].count, rollupsBefore);

    await service.db.query('UPDATE projects SET api_collection_enabled=false WHERE id=$1', [project.id]);
    await assert.rejects(() => storeMetrics(service.db, stale, parseOtlp(payload(project.id, Date.now() + 1000), project.id)), error => error instanceof CollectionPausedError && error.status === 403);

    const resumed = await request(base, `/api/projects/${project.id}/privacy`, { method: 'PATCH', cookie: operatorCookie, body: { apiCollectionEnabled: true } });
    assert.equal(resumed.status, 200);
    assert.equal((await resumed.json()).preferences.apiCollectionEnabled, true);
    assert.equal((await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: apiKey, body: payload(project.id, Date.now() + 2000) })).status, 200);
    assert.equal((await service.db.query('SELECT count(*)::int AS count FROM records WHERE project_id=$1', [project.id])).rows[0].count, recordsBefore + 1);

    assert.equal((await request(base, `/api/projects/${project.id}/privacy`, { method: 'PATCH', cookie: operatorCookie, body: { webCollectionEnabled: false } })).status, 200);
    const final = await request(base, `/api/projects/${project.id}/privacy`, { cookie: tenantCookie });
    assert.equal(final.status, 200);
    assert.equal((await final.json()).preferences.webCollectionEnabled, false);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await service.close();
  }
});

