import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { ProjectConfigurationError, buildProjectUpdate } from '../server/project-configuration.mjs';

function request(base, path, { cookie, body, method = 'GET' } = {}) {
  return fetch(base + path, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

test('builds normalized sparse project updates without resetting omitted fields', () => {
  assert.deepEqual(buildProjectUpdate({ name: 'Current', domain: 'current.example', network: 'testnet' }, { name: ' Next ', domain: 'NEW.Example' }), { name: 'Next', domain: 'new.example' });
  assert.deepEqual(buildProjectUpdate({ name: 'Current', domain: 'current.example', network: 'testnet' }, { network: 'mainnet' }), { network: 'mainnet' });
  for (const input of [{}, { umamiWebsiteId: '12345678-1234-1234-1234-123456789abc' }, { owner_id: 'x' }, { name: true }, { domain: undefined }]) {
    assert.throws(() => buildProjectUpdate({ name: 'Current', domain: 'current.example', network: 'testnet' }, input), error => error instanceof ProjectConfigurationError && error.status === 400);
  }
  for (const current of [{ name: undefined, domain: 'current.example', network: 'testnet' }, { name: 'Current', domain: 'current.example', network: undefined }]) {
    assert.throws(() => buildProjectUpdate(current, { network: 'mainnet' }), error => error instanceof ProjectConfigurationError && error.status === 400);
  }
});

test('updates authorized project settings transactionally and preserves credentials, ownership and metrics metadata', async () => {
  const service = await createApp();
  const server = service.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let tenantCookie;
  let operatorCookie;
  try {
    tenantCookie = (await request(base, '/api/auth/demo', { method: 'POST', body: { role: 'tenant' } })).headers.get('set-cookie').split(';')[0];
    operatorCookie = (await request(base, '/api/auth/demo', { method: 'POST', body: { role: 'operator' } })).headers.get('set-cookie').split(';')[0];
    const created = await request(base, '/api/projects', { method: 'POST', cookie: tenantCookie, body: { name: 'Settings', domain: 'settings.example' } });
    assert.equal(created.status, 201);
    const { project, apiKey } = await created.json();
    const before = (await service.db.query('SELECT owner_id,key_hash,enrollment,umami_website_id FROM projects WHERE id=$1', [project.id])).rows[0];
    const recordsBefore = (await service.db.query('SELECT count(*)::int AS count FROM records WHERE project_id=$1', [project.id])).rows[0].count;

    const updated = await request(base, `/api/projects/${project.id}`, { method: 'PATCH', cookie: tenantCookie, body: { name: ' Renamed ', domain: 'NEW.Settings.Example', network: 'mainnet' } });
    assert.equal(updated.status, 200);
    assert.deepEqual((await updated.json()).project, { ...project, name: 'Renamed', domain: 'new.settings.example', network: 'mainnet' });
    const after = (await service.db.query('SELECT owner_id,key_hash,enrollment,umami_website_id FROM projects WHERE id=$1', [project.id])).rows[0];
    assert.deepEqual(after, before);
    const recordsAfter = (await service.db.query('SELECT count(*)::int AS count FROM records WHERE project_id=$1', [project.id])).rows[0].count;
    assert.equal(recordsAfter, recordsBefore);
    assert.equal(apiKey.startsWith('cv_'), true);

    for (const body of [{}, { owner_id: 'attacker' }, { umamiWebsiteId: '12345678-1234-1234-1234-123456789abc' }, { network: 'invalid' }]) {
      assert.equal((await request(base, `/api/projects/${project.id}`, { method: 'PATCH', cookie: tenantCookie, body })).status, 400);
    }
    assert.equal((await request(base, '/api/projects/demo-orbit', { method: 'PATCH', cookie: tenantCookie, body: { name: 'Nope' } })).status, 404);
    assert.equal((await request(base, '/api/projects/not-found', { method: 'PATCH', cookie: operatorCookie, body: { name: 'Nope' } })).status, 404);

    await service.db.query('UPDATE projects SET umami_website_id=$1 WHERE id=$2', ['12345678-1234-1234-1234-123456789abc', project.id]);
    assert.equal((await request(base, `/api/projects/${project.id}`, { method: 'PATCH', cookie: tenantCookie, body: { domain: 'other.example' } })).status, 409);
    const sameDomain = await request(base, `/api/projects/${project.id}`, { method: 'PATCH', cookie: tenantCookie, body: { domain: 'NEW.SETTINGS.EXAMPLE' } });
    assert.equal(sameDomain.status, 200);
    const readback = (await (await request(base, '/api/projects', { cookie: tenantCookie })).json()).projects.find(item => item.id === project.id);
    assert.equal(readback.domain, 'new.settings.example');
    assert.equal(Object.hasOwn(readback, 'key_hash'), false);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await service.close();
  }
});

