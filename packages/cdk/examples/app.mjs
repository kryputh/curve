import { createServer } from 'node:http';
import { initCurve } from '../src/index.mjs';

// Set CURVE_ENDPOINT, CURVE_API_KEY and CURVE_SERVICE_NAME before running.
const curve = initCurve();
const server = createServer((req, res) => {
  res.writeHead(req.url === '/failure' ? 503 : 200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: req.url !== '/failure' }));
});
server.listen(3001, () => console.log('Example app: http://localhost:3001'));

// The host owns shutdown; CDK does not intercept its signals.
async function stop() {
  server.close(async () => {
    try { await curve.shutdown(); } catch (error) { console.error(error.code); process.exitCode = 1; }
  });
}
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
