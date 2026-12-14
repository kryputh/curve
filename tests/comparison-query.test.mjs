import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { ComparisonQueryError, comparisonSql, parseComparisonQuery } from '../server/comparison-query.mjs';

function request(base, path, cookie) {
  return fetch(base + path, { headers: cookie ? { Cookie: cookie } : {} });
}

test('parses bounded metadata filters and preserves period parameters for reportingPeriod', () => {
  assert.deepEqual(parseComparisonQuery({}), { limit: 25, offset: 0, search: undefined, network: undefined, enrollment: undefined, sort: 'createdAt', direction: 'asc' });
  assert.deepEqual(parseComparisonQuery({ limit: '2', offset: '10', search: '  Meridian ', network: 'mainnet', enrollment: 'approved', sort: 'name', direction: 'desc', days: '7' }), {
    limit: 2, offset: 10, search: 'Meridian', network: 'mainnet', enrollment: 'approved', sort: 'name', direction: 'desc',
  });
  const sql = comparisonSql({ search: '%Meridian%', network: 'mainnet', sort: 'domain', direction: 'desc' });
  assert.deepEqual(sql.params, ['%Meridian%', 'mainnet']);
  assert.match(sql.where, /strpos\(lower\(name\)/);
  assert.equal(sql.orderBy, 'domain DESC, id ASC');
});

test('rejects duplicate arrays, invalid types, unsupported sorting and unsafe ranges', () => {
  const cases = [
    { limit: ['1', '2'] }, { search: ['a', 'b'] }, { days: ['7', '30'] },
    { limit: '1.5' }, { offset: '-1' }, { limit: '51' }, { offset: '100001' },
    { search: 1 }, { search: 'x'.repeat(81) }, { network: 'production' }, { enrollment: 'unknown' },
    { sort: 'trustScore' }, { direction: 'sideways' }, { unsupported: 'x' },
  ];
  for (const query of cases) assert.throws(() => parseComparisonQuery(query), error => error instanceof ComparisonQueryError && error.status === 400);
});

test('filters before count and paging, searches literally, sorts metadata stably, and preserves operator isolation', async () => {
  const service = await createApp();
  const server = service.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const tenant = await request(base, '/api/operator/comparison');
    assert.equal(tenant.status, 401);
    const operatorLogin = await fetch(`${base}/api/auth/demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'operator' }) });
    const operatorCookie = operatorLogin.headers.get('set-cookie').split(';')[0];
    const tenantLogin = await fetch(`${base}/api/auth/demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'tenant' }) });
    const tenantCookie = tenantLogin.headers.get('set-cookie').split(';')[0];
    const create = async (name, domain, network) => {
      const response = await fetch(`${base}/api/projects`, { method: 'POST', headers: { Cookie: operatorCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ name, domain, network }) });
      assert.equal(response.status, 201);
      return (await response.json()).project;
    };
    const tieA = await create('Tie', 'alpha.example', 'testnet');
    const tieB = await create('Tie', 'beta.example', 'testnet');
    await service.db.query("UPDATE projects SET enrollment='pending' WHERE id=$1", [tieB.id]);

    const search = await (await request(base, '/api/operator/comparison?search=meridian', operatorCookie)).json();
    assert.equal(search.total, 1);
    assert.equal(search.projects[0].project.name, 'Meridian Pay');
    assert.equal(search.filter.search, 'meridian');
    const domainSearch = await (await request(base, '/api/operator/comparison?search=beta.example', operatorCookie)).json();
    assert.deepEqual(domainSearch.projects.map(row => row.project.id), [tieB.id]);
    const combined = await (await request(base, '/api/operator/comparison?network=testnet&enrollment=pending', operatorCookie)).json();
    assert.deepEqual(combined.projects.map(row => row.project.id), [tieB.id]);
    const network = await (await request(base, '/api/operator/comparison?network=mainnet&limit=1&offset=1', operatorCookie)).json();
    assert.equal(network.total, 2);
    assert.equal(network.projects.length, 1);
    assert.equal(network.nextOffset, null);
    const sorted = await (await request(base, '/api/operator/comparison?search=Tie&sort=name&direction=asc', operatorCookie)).json();
    assert.deepEqual(sorted.projects.map(row => row.project.id), [tieA.id, tieB.id].sort());
    const tied = await (await request(base, '/api/operator/comparison?sort=network&direction=asc', operatorCookie)).json();
    assert.deepEqual(tied.projects.slice(0, 2).map(row => row.project.id), ['demo-orbit', 'demo-project']);
    const literal = await (await request(base, '/api/operator/comparison?search=%27%20OR%201%3D1', operatorCookie)).json();
    assert.equal(literal.total, 0);
    const beyond = await (await request(base, '/api/operator/comparison?search=meridian&offset=1', operatorCookie)).json();
    assert.equal(beyond.total, 1);
    assert.deepEqual(beyond.projects, []);
    assert.equal(beyond.nextOffset, null);
    assert.equal((await request(base, '/api/operator/comparison?limit=1&limit=2', operatorCookie)).status, 400);
    assert.equal((await request(base, '/api/operator/comparison?sort=trustScore', operatorCookie)).status, 400);
    assert.equal((await request(base, '/api/operator/comparison?foo=bar', operatorCookie)).status, 400);
    assert.equal((await request(base, '/api/operator/comparison?days=7', tenantCookie)).status, 403);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await service.close();
  }
});

