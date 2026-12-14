import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { buildErasurePlan, ErasureReceiptError, ErasureRequestError, parseErasureQueueQuery, sanitizeErasureReceipt, validateErasureRequest, validateExternalConfirmation } from '../server/project-erasure.mjs';
import { createApp } from '../server/app.mjs';

test('erasure request and queue validators are strict and plans disclose external ownership', () => {
  const requestId = '12345678-1234-4234-8234-123456789abc';
  assert.deepEqual(validateErasureRequest({ confirmation: 'project-1', requestId: requestId.toUpperCase() }, 'project-1'), { confirmation: 'project-1', requestId });
  assert.match(validateErasureRequest({ confirmation: 'project-1' }, 'project-1').requestId, /^[0-9a-f-]{36}$/);
  for (const input of [null, {}, { confirmation: 'other' }, { confirmation: 'project-1', extra: true }, { confirmation: 'project-1', requestId: 'nope' }]) {
    assert.throws(() => validateErasureRequest(input, 'project-1'), error => error instanceof ErasureRequestError && error.status === 400);
  }
  assert.deepEqual(buildErasurePlan({ id: 'p', umami_website_id: 'site', manages_umami: true }).externalMode, 'managed');
  assert.equal(buildErasurePlan({ id: 'p', umami_website_id: 'site', manages_umami: false }).externalMode, 'external');
  assert.equal(buildErasurePlan({ id: 'p', umami_website_id: null, manages_umami: false }).externalMode, 'none');
  assert.deepEqual(validateExternalConfirmation({ externalErasureConfirmed: true, confirmation: requestId }, requestId), { externalErasureConfirmed: true, confirmation: requestId });
  assert.throws(() => validateExternalConfirmation({ externalErasureConfirmed: true, confirmation: requestId, extra: 1 }, requestId), ErasureRequestError);
  assert.deepEqual(parseErasureQueueQuery({ status: 'pending-external', limit: '5', offset: '2' }), { status: 'pending-external', limit: 5, offset: 2 });
  assert.throws(() => parseErasureQueueQuery({ limit: ['5'] }), ErasureRequestError);
  assert.throws(() => parseErasureQueueQuery({ limit: 0 }), ErasureRequestError);
  assert.throws(() => buildErasurePlan({ id: 'p', umami_website_id: 'site', manages_umami: 'false' }), ErasureReceiptError);
  assert.throws(() => sanitizeErasureReceipt({ project_id: 'p', request_id: 'r', status: 'completed', counts: { records: -1 } }), ErasureReceiptError);
});

function request(base, path, { cookie, token, method = 'GET', body } = {}) {
  return fetch(base + path, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
}

async function login(base, role) {
  const result = await request(base, '/api/auth/demo', { method: 'POST', body: { role } });
  return result.headers.get('set-cookie').split(';')[0];
}

function otlp(projectId, id, time = Date.now()) {
  return { resourceMetrics: [{ resource: { attributes: [{ key: 'tenant.id', value: { stringValue: projectId } }] }, scopeMetrics: [{ metrics: [{ name: 'http.server.request.count', sum: { aggregationTemporality: 1, dataPoints: [{ timeUnixNano: String(BigInt(time) * 1000000n), asInt: '2', attributes: [{ key: 'http.route', value: { stringValue: '/erase' } }, { key: 'http.response.status_code', value: { intValue: '200' } }] }] } }] }] }] };
}

test('owner erasure clears analytics while preserving project identity and is request-idempotent', async () => {
  const service = await createApp({ seed: false });
  const server = service.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const owner = await login(base, 'tenant');
    const operator = await login(base, 'operator');
    const created = await (await request(base, '/api/projects', { method: 'POST', cookie: owner, body: { name: 'Erase me', domain: 'erase-me.example' } })).json();
    const projectId = created.project.id, path = `/api/projects/${projectId}`;
    const before = (await service.db.query('SELECT id,owner_id,name,domain,network,enrollment FROM projects WHERE id=$1', [projectId])).rows[0];
    assert.equal((await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: created.apiKey, body: otlp(projectId, 'erase-record') })).status, 200);
    const day = new Date().toISOString().slice(0, 10);
    await service.db.query('INSERT INTO quality(project_id,duplicates,rejected) VALUES($1,2,3)', [projectId]);
    await service.db.query('INSERT INTO web_daily(project_id,day,pageviews,visitors,visits,bounces,total_duration) VALUES($1,$2,4,2,3,1,20)', [projectId, day]);
    await service.db.query("INSERT INTO web_quality(project_id,day,outcome,attempts) VALUES($1,$2,'forwarded',4)", [projectId, day]);
    await service.db.query('INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,$3)', [projectId, 'another-tenant', 'viewer']);
    const tables = ['records', 'quality', 'instruments', 'api_daily', 'web_daily', 'web_quality'];
    for (const table of tables) assert.ok(Number((await service.db.query(`SELECT count(*) AS count FROM ${table} WHERE project_id=$1`, [projectId])).rows[0].count) > 0, table);
    const requestId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const erased = await request(base, `${path}/erasure`, { method: 'POST', cookie: owner, body: { confirmation: projectId, requestId } });
    assert.equal(erased.status, 200);
    const erasedBody = await erased.json(); assert.equal(erasedBody.localErased, true); assert.equal(erasedBody.receipt.status, 'completed');
    for (const table of tables) assert.equal(Number((await service.db.query(`SELECT count(*) AS count FROM ${table} WHERE project_id=$1`, [projectId])).rows[0].count), 0, table);
    const after = (await service.db.query('SELECT id,owner_id,name,domain,network,enrollment,key_hash,api_collection_enabled,web_collection_enabled,umami_website_id FROM projects WHERE id=$1', [projectId])).rows[0];
    assert.deepEqual({ id: after.id, owner_id: after.owner_id, name: after.name, domain: after.domain, network: after.network, enrollment: after.enrollment }, before);
    assert.equal(after.key_hash, null); assert.equal(after.api_collection_enabled, false); assert.equal(after.web_collection_enabled, false); assert.equal(after.umami_website_id, null);
    assert.equal((await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: created.apiKey, body: otlp(projectId, 'after-erase') })).status, 401);
    const receipts = await (await request(base, `${path}/erasure?limit=1&offset=0`, { cookie: owner })).json(); assert.equal(receipts.total, 1); assert.equal(receipts.receipts.length, 1); assert.equal(receipts.receipts[0].requestId, requestId);
    // Resume manually only to prove replay does not erase newly collected data.
    await service.db.query('UPDATE projects SET api_collection_enabled=true WHERE id=$1', [projectId]);
    const rotated = await (await request(base, `${path}/keys/rotate`, { method: 'POST', cookie: owner })).json();
    assert.equal((await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: rotated.apiKey, body: otlp(projectId, 'after-resume') })).status, 200);
    const replay = await request(base, `${path}/erasure`, { method: 'POST', cookie: owner, body: { confirmation: projectId, requestId } });
    assert.equal(replay.status, 200); assert.equal((await replay.json()).replayed, true);
    assert.equal(Number((await service.db.query('SELECT count(*) AS count FROM records WHERE project_id=$1', [projectId])).rows[0].count), 1);
    assert.equal((await request(base, `${path}/erasure`, { cookie: operator })).status, 200);
  } finally { await new Promise(resolve => server.close(resolve)); await service.close(); }
});

test('externally managed erasure is pending, queued, and operator-attested without deleting resumed data', async () => {
  const service = await createApp({ seed: false });
  const server = service.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const owner = await login(base, 'tenant'), operator = await login(base, 'operator');
    const { project, apiKey } = await (await request(base, '/api/projects', { method: 'POST', cookie: owner, body: { name: 'External erase', domain: 'external-erase.example' } })).json();
    await service.db.query('UPDATE projects SET umami_website_id=$2,manages_umami=false WHERE id=$1', [project.id, 'external-site']);
    assert.equal((await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: apiKey, body: otlp(project.id, 'external-record') })).status, 200);
    const requestId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const response = await request(base, `/api/projects/${project.id}/erasure`, { method: 'POST', cookie: owner, body: { confirmation: project.id, requestId } });
    assert.equal(response.status, 202); const body = await response.json(); assert.equal(body.receipt.status, 'pending-external'); assert.equal(body.providerDisposition, 'pending-external');
    const queue = await (await request(base, '/api/operator/erasure-requests?status=pending-external', { cookie: operator })).json(); assert.equal(queue.total, 1); assert.equal(queue.requests[0].externalWebsiteId, 'external-site');
    await service.db.query('UPDATE projects SET api_collection_enabled=true WHERE id=$1', [project.id]);
    const rotated = await (await request(base, `/api/projects/${project.id}/keys/rotate`, { method: 'POST', cookie: owner })).json();
    assert.equal((await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: rotated.apiKey, body: otlp(project.id, 'after-pending') })).status, 200);
    const confirmed = await request(base, `/api/projects/${project.id}/erasure/${requestId}/confirm-external`, { method: 'POST', cookie: operator, body: { externalErasureConfirmed: true, confirmation: requestId } });
    assert.equal(confirmed.status, 200); assert.equal((await confirmed.json()).providerDisposition, 'operator-attested');
    assert.equal(Number((await service.db.query('SELECT count(*) AS count FROM records WHERE project_id=$1', [project.id])).rows[0].count), 1);
    assert.equal((await request(base, `/api/projects/${project.id}/erasure/${requestId}/confirm-external`, { method: 'POST', cookie: operator, body: { externalErasureConfirmed: true, confirmation: requestId } })).status, 200);
  } finally { await new Promise(resolve => server.close(resolve)); await service.close(); }
});

test('managed provider failure returns 502 and rolls back local erasure', async () => {
  let fail = true;
  const upstream = createServer((req, res) => {
    if (req.url === '/api/auth/login') { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ token: 'token' })); return; }
    if (req.method === 'DELETE' && req.url === '/api/websites/managed-site') { res.statusCode = fail ? 500 : 204; res.end(); return; }
    res.statusCode = 404; res.end();
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  const env = ['UMAMI_BASE_URL', 'UMAMI_USERNAME', 'UMAMI_PASSWORD']; const saved = Object.fromEntries(env.map(key => [key, process.env[key]]));
  process.env.UMAMI_BASE_URL = `http://127.0.0.1:${upstream.address().port}`; process.env.UMAMI_USERNAME = 'fixture'; process.env.UMAMI_PASSWORD = 'fixture';
  const service = await createApp({ seed: false }); const server = service.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const operator = await login(base, 'operator');
    const { project, apiKey } = await (await request(base, '/api/projects', { method: 'POST', cookie: operator, body: { name: 'Managed erase', domain: 'managed-erase.example', umamiWebsiteId: '12345678-1234-4234-8234-123456789abc' } })).json();
    await service.db.query('UPDATE projects SET manages_umami=true,umami_website_id=$2 WHERE id=$1', [project.id, 'managed-site']);
    assert.equal((await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: apiKey, body: otlp(project.id, 'managed-record') })).status, 200);
    const requestId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    assert.equal((await request(base, `/api/projects/${project.id}/erasure`, { method: 'POST', cookie: operator, body: { confirmation: project.id, requestId } })).status, 502);
    assert.equal(Number((await service.db.query('SELECT count(*) AS count FROM records WHERE project_id=$1', [project.id])).rows[0].count), 1);
    fail = false;
    const success = await request(base, `/api/projects/${project.id}/erasure`, { method: 'POST', cookie: operator, body: { confirmation: project.id, requestId } });
    assert.equal(success.status, 200); assert.equal((await success.json()).providerDisposition, 'managed-deleted');
  } finally {
    await new Promise(resolve => server.close(resolve)); await service.close(); await new Promise(resolve => upstream.close(resolve));
    for (const key of env) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  }
});
