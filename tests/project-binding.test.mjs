import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';

function request(base, path, { cookie, method = 'GET', body } = {}) {
  return fetch(base + path, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

async function login(base, role) {
  const response = await request(base, '/api/auth/demo', { method: 'POST', body: { role } });
  assert.equal(response.status, 200);
  return response.headers.get('set-cookie').split(';')[0];
}

test('unique Umami binding is atomic across concurrent operator project creation', async () => {
  const service = await createApp({ mode: 'local-demo', seed: false });
  const server = service.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const [firstCookie, secondCookie] = await Promise.all([login(base, 'operator'), login(base, 'operator')]);
    const website = '12345678-1234-1234-1234-123456789abc';
    const query=service.db.query.bind(service.db);
    let arrivals=0, release, reject;
    const barrier=new Promise((resolve,fail)=>{release=resolve;reject=fail;});
    const timer=setTimeout(()=>reject(new Error('Both binding prechecks did not arrive')),5000);
    service.db.query=async(sql,params)=>{
      const result=await query(sql,params);
      if(sql.startsWith('SELECT id FROM projects WHERE umami_website_id=') && params[0]===website){
        assert.equal(result.rows.length,0);
        if(++arrivals===2) release();
        await barrier;
      }
      return result;
    };
    let first,second;
    try { [first,second] = await Promise.all([
      request(base, '/api/projects', { method: 'POST', cookie: firstCookie, body: { name: 'Binding A', domain: 'binding-a.example', umamiWebsiteId: website.toUpperCase() } }),
      request(base, '/api/projects', { method: 'POST', cookie: secondCookie, body: { name: 'Binding B', domain: 'binding-b.example', umamiWebsiteId: website } }),
    ]); } finally {clearTimeout(timer);service.db.query=query;}
    assert.equal(arrivals,2);
    assert.deepEqual([first.status, second.status].sort((a, b) => a - b), [201, 409]);
    const rows = (await service.db.query('SELECT id,name,umami_website_id FROM projects WHERE lower(umami_website_id)=$1', [website])).rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].umami_website_id.toLowerCase(), website);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await service.close();
  }
});

test('case-insensitive binding index catches legacy uppercase rows after precheck', async () => {
  const service = await createApp({ mode: 'local-demo', seed: false });
  const server = service.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const cookie = await login(base, 'operator');
    const website = 'abcdefab-cdef-abcd-efab-cdefabcdefab';
    await service.db.query(
      'INSERT INTO projects(id,name,domain,network,owner_id,umami_website_id) VALUES ($1,$2,$3,$4,$5,$6)',
      ['legacy-binding', 'Legacy binding', 'legacy.example', 'testnet', 'demo-operator', website.toUpperCase()],
    );
    const response = await request(base, '/api/projects', { method: 'POST', cookie, body: { name: 'New binding', domain: 'new-binding.example', umamiWebsiteId: website } });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: 'This Umami site is already linked to a project.' });
    assert.equal((await service.db.query('SELECT count(*)::int AS count FROM projects')).rows[0].count, 1);
    assert.equal((await service.db.query('SELECT name FROM projects WHERE id=$1', ['legacy-binding'])).rows[0].name, 'Legacy binding');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await service.close();
  }
});

test('tenant binding remains forbidden and does not create a project', async () => {
  const service = await createApp({ mode: 'local-demo', seed: false });
  const server = service.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const cookie = await login(base, 'tenant');
    const response = await request(base, '/api/projects', { method: 'POST', cookie, body: { name: 'Tenant binding', domain: 'tenant-binding.example', umamiWebsiteId: 'abcdefab-cdef-abcd-efab-cdefabcdefab' } });
    assert.equal(response.status, 403);
    assert.equal((await service.db.query('SELECT count(*)::int AS count FROM projects')).rows[0].count, 0);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await service.close();
  }
});
