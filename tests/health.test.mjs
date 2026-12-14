import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createApp } from '../server/app.mjs';

test('health reports database failure instead of a false ready state', async () => {
  const service = await createApp({mode:'development'});
  const server = createServer(service.app);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/health`;
  try {
    const ready = await fetch(url);
    assert.equal(ready.status,200);
    assert.equal((await ready.json()).status,'ok');
    await service.close();
    const unavailable = await fetch(url);
    assert.equal(unavailable.status,503);
    assert.equal((await unavailable.json()).status,'unavailable');
  } finally {
    await new Promise(resolve=>server.close(resolve));
  }
});
