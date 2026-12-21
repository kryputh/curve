import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../server/app.mjs';

test('hosted accounts, sessions and tenant projects survive application restart', {
  skip: !process.env.CURVE_LAUNCH_TEST_DATABASE_URL,
}, async () => {
  const databaseUrl = process.env.CURVE_LAUNCH_TEST_DATABASE_URL;
  let runtime, listener, base;
  const start = async () => {
    runtime = await createApp({mode:'service',seed:false,databaseUrl});
    listener = runtime.app.listen(0,'127.0.0.1');
    await new Promise(resolve => listener.once('listening',resolve));
    base = `http://127.0.0.1:${listener.address().port}`;
  };
  const stop = async () => {
    listener?.closeAllConnections();
    if (listener) await new Promise(resolve => listener.close(resolve));
    await runtime?.close();
    listener = runtime = undefined;
  };
  const request = (path,body,cookie) => fetch(base+path, {
    method:body === undefined ? 'GET' : 'POST',
    headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},
    ...(body === undefined ? {} : {body:JSON.stringify(body)}),
  });
  const username = 'launch-'+randomUUID().slice(0,8);
  const password = randomUUID()+randomUUID();
  try {
    await start();
    assert.equal((await request('/api/projects')).status,401);
    const registration = await request('/api/auth/register',{username,password,role:'operator'});
    assert.equal(registration.status,200);
    assert.equal((await registration.json()).user.role,'tenant');
    const cookie = registration.headers.get('set-cookie').split(';')[0];
    assert.ok(cookie.startsWith((process.env.CURVE_SESSION_COOKIE_NAME || 'curve_session')+'='));
    const creation = await request('/api/projects',{name:'Launch verification',domain:'verification.example'},cookie);
    assert.equal(creation.status,201);
    const {project} = await creation.json();
    await stop();
    await start();
    assert.equal((await request('/api/auth/me',undefined,cookie)).status,200);
    const projects = await (await request('/api/projects',undefined,cookie)).json();
    assert.ok(projects.projects.some(item=>item.id===project.id));
    const stranger = await request('/api/auth/register',{username:username+'-other',password});
    assert.equal(stranger.status,200);
    const otherCookie = stranger.headers.get('set-cookie').split(';')[0];
    assert.ok([403,404].includes((await request(`/api/projects/${project.id}/overview`,undefined,otherCookie)).status));
    assert.equal((await request('/api/auth/login',{username,password:'wrong-password-long-enough'})).status,401);
    assert.equal((await request('/api/auth/logout',{},cookie)).status,200);
    assert.equal((await request('/api/auth/me',undefined,cookie)).status,401);
    assert.equal((await request('/api/auth/login',{username,password})).status,200);
    console.log('Hosted PostgreSQL verified: register, tenant isolation, restart persistence, logout and login.');
  } finally {
    await stop();
  }
});
