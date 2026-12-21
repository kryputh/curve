import { createApp } from './app.mjs';
import { expireMetrics } from './rollups.mjs';
import { startWebMaintenance } from './web-maintenance.mjs';
import { resolveRuntimeOptions } from './runtime-options.mjs';

const runtime = resolveRuntimeOptions({ argv: process.argv.slice(2), env: process.env });
const { mode, dataDir, databaseUrl, host, port, frontendDevOrigin, publicOrigin, enrollmentMode } = runtime;
if (mode === 'layout') {
  for (const name of ['UMAMI_BASE_URL','UMAMI_USERNAME','UMAMI_PASSWORD','CURVE_WEB_GATE_SECRET','CURVE_TRACKER_FILE']) delete process.env[name];
}
if (runtime.temporary) console.log('Curve development uses temporary in-memory storage; projects reset when the API restarts.');
let app, db, close;
try {
  ({app,db,close}=await createApp({mode,seed:mode === 'local-demo',frontendDevOrigin,dataDir,databaseUrl,publicOrigin,enrollmentMode}));
} catch (e) {
  if (mode === 'local-demo' && !process.env.CURVE_DATA_DIR) {
    console.warn('Falling back to in-memory database for local-demo:', e.message);
    ({app,db,close}=await createApp({mode, frontendDevOrigin, dataDir: 'memory://', publicOrigin:process.env.CURVE_PUBLIC_ORIGIN, enrollmentMode:process.env.CURVE_ENROLLMENT}));
  } else {
    throw e;
  }
}
const server=app.listen(port,host,()=>console.log(`Curve ${mode} listening on ${host}:${server.address().port}`));

let retentionRun;
let retentionTimer;
let stopWebMaintenance;
function scheduleRetention() {
  if (retentionRun) return;
  retentionRun = expireMetrics(db)
    .catch(() => console.error('Curve metric retention failed. Check database availability and privileges.'))
    .finally(() => { retentionRun = undefined; });
}
if (mode === 'service' || mode === 'local-demo') {
  if (process.env.CURVE_WEB_MAINTENANCE !== 'off') stopWebMaintenance = startWebMaintenance(db,{
    onResult:result => { if (result.failed) console.error(`Curve web history: ${result.failed} daily captures failed; existing snapshots preserved.`); },
    onError:() => console.error('Curve web history maintenance failed. Check database and Umami availability.'),
  });
  scheduleRetention();
  retentionTimer = setInterval(scheduleRetention, 60 * 60 * 1000);
  retentionTimer.unref();
}

for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => {
  clearInterval(retentionTimer);
  server.close(async () => {
    await stopWebMaintenance?.();
    await retentionRun;
    await close();
  });
});
