import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { createApp } from '../server/app.mjs';
import { nextScheduleDate, normalizeSchedule, schedulePeriod } from '../server/report-schedules.mjs';

const draft = () => ({ title: 'API report', type: 'API reliability', from: '2026-11-01', to: '2026-11-02', web: false, api: true, sections: ['API performance', 'Data confidence'], charts: false, notes: '' });
const config = (patch = {}) => ({ title: 'Weekly API', frequency: 'Weekly', recipients: ['owner@example.com'], enabled: true, next: '2026-12-01', draft: draft(), ...patch });
async function fixture(options = {}) {
  const service = await createApp({ seed: false, reportScheduleClock: () => new Date('2026-12-01T12:00:00Z'), ...options });
  const server = service.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, { method = 'GET', body, cookie: auth = cookie } = {}) {
    const response = await fetch(base + path, { method, headers: { Cookie: auth, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, body: await response.json() };
  }
  const response = await fetch(`${base}/api/auth/demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'tenant' }) });
  const cookie = response.headers.get('set-cookie').split(';')[0];
  const { body: project } = await request('/api/projects', { method: 'POST', body: { name: 'Schedules', domain: 'schedules.example' } });
  const path = `/api/projects/${project.project.id}/report-schedules`;
  async function create(patch = {}) { const r = await request(path, { method: 'POST', body: config(patch) }); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body.schedule; }
  return { service, request, path, project: project.project, create, close: async () => { await new Promise(resolve => server.close(resolve)); await service.close(); } };
}

test('UTC recurrence retains anchor through month ends, leap years and quarter boundaries', () => {
  assert.equal(nextScheduleDate('2028-01-31', 'Monthly', 31), '2028-02-29T00:00:00.000Z');
  assert.equal(nextScheduleDate('2028-02-29', 'Monthly', 31), '2028-03-31T00:00:00.000Z');
  assert.equal(nextScheduleDate('2027-01-31', 'Quarterly', 31), '2027-04-30T00:00:00.000Z');
  assert.equal(nextScheduleDate('2027-12-29', 'Weekly'), '2028-01-05T00:00:00.000Z');
  assert.deepEqual(schedulePeriod('2026-12-01', 'Weekly'), { from: '2026-11-24', to: '2026-11-30' });
  assert.deepEqual(schedulePeriod('2028-03-31', 'Monthly'), { from: '2028-02-01', to: '2028-02-29' });
  assert.deepEqual(schedulePeriod('2027-01-31', 'Quarterly'), { from: '2026-10-01', to: '2026-12-31' });
  assert.throws(() => normalizeSchedule(config({ next: '2026-02-30' })));
  assert.throws(() => normalizeSchedule(config({ recipients: ['x@example.com', 'X@example.com'] })));
  assert.throws(() => normalizeSchedule(config({ enabled: 'true' })));
  assert.throws(() => normalizeSchedule(config({ draft: { ...draft(), api: false } })));
});

test('project scoped CRUD requires configure, CAS and bounded input; viewers may inspect', { timeout: 60000 }, async () => {
  const f = await fixture();
  try {
    assert.equal((await f.request(f.path, { method: 'POST', body: config({ extra: true }) })).status, 400);
    const saved = await f.create();
    assert.equal((await f.request(`${f.path}/${saved.id}`, { method: 'PATCH', body: { title: 'v2', expectedVersion: 1 } })).body.schedule.version, 2);
    assert.equal((await f.request(`${f.path}/${saved.id}`, { method: 'PATCH', body: { title: 'stale', expectedVersion: 1 } })).status, 409);
    assert.equal((await f.request('/api/report-schedules/run-due', { method: 'POST', body: {} })).status, 403);
    await f.service.db.query("UPDATE projects SET owner_id='another-tenant' WHERE id=$1", [f.project.id]);
    await f.service.db.query("INSERT INTO project_members(project_id,user_id,role) VALUES($1,'demo-tenant','viewer')", [f.project.id]);
    assert.equal((await f.request(f.path)).body.schedules.length, 1);
    assert.equal((await f.request(`${f.path}/${saved.id}`)).status, 200);
    assert.equal((await f.request(f.path, { method: 'POST', body: config() })).status, 403);
    assert.equal((await f.request(`${f.path}/${saved.id}`, { method: 'DELETE', body: { expectedVersion: 2 } })).status, 403);
    assert.equal((await f.service.runReportSchedules()).processed, 0);
    await f.service.db.query("DELETE FROM project_members WHERE project_id=$1", [f.project.id]);
    assert.equal((await f.request(`${f.path}/${saved.id}`)).status, 404);
  } finally { await f.close(); }
});

test('concurrent runners claim once and persist honest unconfigured results with bounded retry', { timeout: 60000 }, async () => {
  const f = await fixture();
  try {
    const saved = await f.create();
    const results = await Promise.all([f.service.runReportSchedules(), f.service.runReportSchedules()]);
    assert.equal(results.reduce((sum, r) => sum + r.processed, 0), 1);
    const run = results.flatMap(r => r.runs)[0];
    assert.equal(run.state, 'delivery-unconfigured'); assert.ok(run.document.digest);
    assert.deepEqual({ from: run.document.draft.from, to: run.document.draft.to }, { from: '2026-11-24', to: '2026-11-30' });
    assert.equal((await f.request(`${f.path}/${saved.id}`)).body.schedule.next, '2026-12-08T00:00:00.000Z');
    assert.equal((await f.service.runReportSchedules({ retryRunId: run.id })).runs[0].attempts, 2);
    assert.equal((await f.service.runReportSchedules({ retryRunId: run.id })).runs[0].attempts, 3);
    assert.equal((await f.service.runReportSchedules({ retryRunId: run.id })).processed, 0);
    assert.equal((await f.request(`${f.path}/${saved.id}/runs`)).body.runs.length, 1);
    await assert.rejects(f.service.runReportSchedules({ limit: 26 }));
    const erased = await f.request(`/api/projects/${f.project.id}/erasure`, { method: 'POST', body: { confirmation: f.project.id, requestId: '11111111-1111-4111-8111-111111111111' } }); assert.equal(erased.status, 200);
    assert.equal((await f.request(`${f.path}/${saved.id}`)).body.schedule.enabled, false);
    assert.equal((await f.request(`${f.path}/${saved.id}/runs`)).body.runs.length, 0);
    assert.equal((await f.service.runReportSchedules({ retryRunId: run.id })).processed, 0);
  } finally { await f.close(); }
});

test('controlled transport uses stable idempotency keys; only confirmed non-send permits retry', { timeout: 60000 }, async () => {
  const calls = []; let result = { state: 'not-sent' };
  const f = await fixture({ reportScheduleDelivery: async input => { calls.push(input); return result; } });
  try {
    await f.create();
    const first = (await f.service.runReportSchedules()).runs[0]; assert.equal(first.state, 'delivery-failed');
    result = { state: 'sent' };
    const second = (await f.service.runReportSchedules({ retryRunId: first.id })).runs[0]; assert.equal(second.state, 'sent');
    assert.equal(calls.length, 2); assert.equal(calls[0].idempotencyKey, calls[1].idempotencyKey);
    assert.deepEqual(calls[0].document, calls[1].document);
    assert.equal((await f.service.runReportSchedules({ retryRunId: first.id })).processed, 0);
    const other = await f.create({ title: 'Unknown outcome' });
    result = undefined;
    const unknown = (await f.service.runReportSchedules()).runs[0]; assert.equal(unknown.scheduleId, other.id); assert.equal(unknown.state, 'delivery-unknown');
    assert.equal((await f.service.runReportSchedules({ retryRunId: unknown.id })).processed, 0);
  } finally { await f.close(); }
});

test('source failures are inspectable; edits, disabling and creator access revoke in-flight commits', { timeout: 60000 }, async () => {
  let release, entered; let block = false;
  const f = await fixture({ reportScheduleOverview: async () => { if (block) { entered(); await new Promise(resolve => { release = resolve; }); } throw new Error('controlled source unavailable'); } });
  try {
    for (const change of ['edit', 'disable', 'revoke']) {
      block = false;
      const saved = await f.create();
      const failed = (await f.service.runReportSchedules()).runs[0]; assert.equal(failed.state, 'generation-failed'); assert.equal(failed.document, null);
      block = true; const ready = new Promise(resolve => { entered = resolve; });
      const pending = f.service.runReportSchedules({ retryRunId: failed.id }); await ready;
      if (change === 'revoke') await f.service.db.query("UPDATE projects SET owner_id='another-tenant' WHERE id=$1", [f.project.id]);
      else await f.request(`${f.path}/${saved.id}`, { method: 'PATCH', body: { expectedVersion: 1, ...(change === 'disable' ? { enabled: false } : { title: 'changed' }) } });
      release(); const completed = (await pending).runs[0]; assert.equal(completed.state, 'cancelled'); assert.equal(completed.document, null);
    }
  } finally { await f.close(); }
});

test('dispatch does not hold project lock; erasure removes output without restoring it on completion', { timeout: 60000 }, async () => {
  let release, enter;
  const ready = new Promise(resolve => { enter = resolve; });
  const f = await fixture({ reportScheduleDelivery: async () => { enter(); await new Promise(resolve => { release = resolve; }); return { state: 'sent' }; } });
  try {
    const saved = await f.create(); const pending = f.service.runReportSchedules(); await ready;
    const erased = await f.request(`/api/projects/${f.project.id}/erasure`, { method: 'POST', body: { confirmation: f.project.id, requestId: '33333333-3333-4333-8333-333333333333' } });
    assert.equal(erased.status, 200); assert.equal(erased.body.receipt.counts.reportScheduleRuns, 1);
    release(); const run = (await pending).runs[0]; assert.equal(run.state, 'cancelled'); assert.equal(run.deliveryOutcome, 'sent');
    assert.equal((await f.request(`${f.path}/${saved.id}/runs`)).body.runs.length, 0);
  } finally { release?.(); await f.close(); }
});

test('expired pre-dispatch claims recover; expired dispatch is unknown and never sent again', { timeout: 60000 }, async () => {
  const f = await fixture();
  try {
    const saved = await f.create(); const run = (await f.service.runReportSchedules()).runs[0];
    await f.service.db.query("UPDATE report_schedule_runs SET state='running',attempts=1,document=NULL,claim_token='crashed-worker',lease_until='2026-12-01T11:59:00Z' WHERE id=$1", [run.id]);
    const recovered = (await f.service.runReportSchedules()).runs[0]; assert.equal(recovered.id, run.id); assert.equal(recovered.attempts, 2); assert.equal(recovered.state, 'delivery-unconfigured');
    const token = (await f.service.db.query('SELECT claim_token FROM report_schedule_runs WHERE id=$1', [run.id])).rows[0].claim_token; assert.notEqual(token, 'crashed-worker');
    await f.service.db.query("UPDATE report_schedule_runs SET state='dispatching',lease_until='2026-12-01T11:59:00Z' WHERE id=$1", [run.id]);
    assert.equal((await f.service.runReportSchedules()).processed, 0);
    const inspected = (await f.request(`${f.path}/${saved.id}/runs`)).body.runs[0]; assert.equal(inspected.state, 'delivery-unknown');
    assert.equal((await f.service.runReportSchedules({ retryRunId: run.id })).processed, 0);
  } finally { await f.close(); }
});

test('development mode schedule runner resolves local developer without accounts or login', { timeout: 60000 }, async () => {
  const service = await createApp({ mode: 'development', seed: false, reportScheduleClock: () => new Date('2026-12-01T12:00:00Z') });
  const server = service.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (path, body) => { const res = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); assert.ok(res.ok, await res.clone().text()); return res.json(); };
  try {
    const project = (await post('/api/projects', { name: 'Local schedule', domain: 'local.example' })).project;
    await post(`/api/projects/${project.id}/report-schedules`, config());
    assert.equal((await post('/api/report-schedules/run-due', {})).runs[0].state, 'delivery-unconfigured');
  } finally { await new Promise(resolve => server.close(resolve)); await service.close(); }
});

test('isolated persistent adapter retains configuration and completed run after reopen', { timeout: 60000 }, async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'curve-report-schedules-')); let f, reopened;
  try {
    f = await fixture({ dataDir }); const saved = await f.create(); const run = (await f.service.runReportSchedules()).runs[0];
    await f.close(); f = null;
    reopened = await createApp({ dataDir, seed: false, reportScheduleClock: () => new Date('2026-12-01T12:00:00Z') });
    assert.equal((await reopened.db.query('SELECT version FROM report_schedules WHERE id=$1', [saved.id])).rows[0].version, 1);
    assert.equal((await reopened.db.query('SELECT state FROM report_schedule_runs WHERE id=$1', [run.id])).rows[0].state, 'delivery-unconfigured');
    assert.equal((await reopened.runReportSchedules()).processed, 0);
  } finally {
    await f?.close(); await reopened?.close();
    const target = resolve(dataDir);
    assert.equal(dirname(target).toLowerCase(), resolve(tmpdir()).toLowerCase()); assert.ok(basename(target).startsWith('curve-report-schedules-'));
    await rm(target, { recursive: true, force: true });
  }
});

test('erasure during an outside-lock source read cannot restore output or deliver', { timeout: 60000 }, async () => {
  let release, enter; let sends = 0;
  const ready = new Promise(resolve => { enter = resolve; });
  const f = await fixture({ reportScheduleOverview: async () => { enter(); await new Promise(resolve => { release = resolve; }); throw new Error('erased fixture'); }, reportScheduleDelivery: async () => { sends++; return { state: 'sent' }; } });
  try {
    const saved = await f.create(); const pending = f.service.runReportSchedules(); await ready;
    assert.equal((await f.request(`/api/projects/${f.project.id}/erasure`, { method: 'POST', body: { confirmation: f.project.id, requestId: '22222222-2222-4222-8222-222222222222' } })).status, 200);
    release(); assert.equal((await pending).runs[0].state, 'cancelled'); assert.equal(sends, 0);
    assert.equal((await f.request(`${f.path}/${saved.id}/runs`)).body.runs.length, 0);
  } finally { await f.close(); }
});
