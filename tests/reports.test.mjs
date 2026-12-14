import test from 'node:test';
import assert from 'node:assert/strict';
import { digest } from '../server/core.mjs';
import { buildReportDocument, ReportInputError, validateReportDraft } from '../server/report-builder.mjs';
import { createApp } from '../server/app.mjs';

function draft(overrides = {}) {
  return { title: 'API report', type: 'API reliability', from: '2026-11-01', to: '2026-11-02', web: false, api: true, sections: ['Traffic & engagement', 'API performance', 'Data confidence', 'Methodology & notes'], charts: true, notes: 'Plain notes.', ...overrides };
}

function overview() {
  return {
    project: { id: 'project-1', name: 'Reports', domain: 'reports.example', network: 'testnet', isDemo: false, createdAt: '2026-10-01T00:00:00.000Z', umamiWebsiteId: null, enrollment: 'approved' },
    period: { start: '2026-11-01T00:00:00.000Z', end: '2026-11-02T23:59:59.999Z' },
    sourceStatus: { web: 'not-configured', api: 'connected' },
    metrics: { pageviews: null, visitors: null, apiRequests: 20, acceptedEvents: null, excludedEvents: 0, activeDays: 1, errorRate: 10, successRate: 90, p50Latency: 100, p95Latency: null, bounceRate: null, avgDuration: null },
    web: { visitors: null, sessions: null, bounceRate: null, avgDuration: null },
    sources: [{ name: 'Umami browser', events: null }, { name: 'Authenticated OTLP', events: 20 }],
    series: [{ date: '2026-11-01', web: null, api: 20 }, { date: '2026-11-02', web: null, api: 0 }],
    statusCodes: [{ status: 200, count: 18 }, { status: 500, count: 2 }],
    quality: { duplicate: 0, bot: null, invalid: 0, accepted: null, coverageDays: 1, lastEventAt: null, scope: 'selected period' },
    methodology: { version: 'curve-0.2', notes: ['API counters are authenticated OTLP deltas.'] },
    filter: { service: null },
  };
}

test('report builder validates strict drafts and emits selected real metrics with stable digest', () => {
  const normalized = validateReportDraft(draft({ from: '2026-11-01T00:00:00.000Z', to: '2026-11-02T23:59:59.999Z' }), { now: new Date('2026-12-01T12:00:00Z') });
  assert.equal(normalized.from, '2026-11-01'); assert.equal(normalized.to, '2026-11-02');
  assert.throws(() => validateReportDraft(draft({ web: false, api: false })), ReportInputError);
  assert.throws(() => validateReportDraft({ ...draft(), extra: 'secret' }), ReportInputError);
  assert.throws(() => validateReportDraft(draft({ from: '2026-12-02', to: '2026-12-02' }), { now: new Date('2026-12-01T12:00:00Z') }), ReportInputError);
  assert.throws(() => buildReportDocument({ ...overview(), period: { start: '2026-11-03T00:00:00.000Z', end: '2026-11-03T23:59:59.999Z' } }, draft(), { generatedAt: new Date('2026-12-03T00:00:00.000Z') }), ReportInputError);
  const report = buildReportDocument(overview(), draft(), { generatedAt: new Date('2026-12-03T00:00:00.000Z') });
  assert.equal(report.schemaVersion, 'curve-report/1');
  assert.equal(report.sections['API performance'].api.apiRequests.value, 20);
  assert.equal(report.sections['API performance'].api.p95Latency.value, null);
  assert.equal(report.sections['Traffic & engagement'], undefined);
  assert.equal(report.sourceStatus.web, undefined);
  assert.deepEqual(report.comparison, { state: 'not-calculated', reason: 'not-requested' });
  const { digest: actual, ...content } = JSON.parse(JSON.stringify(report)); assert.equal(digest(content), actual);
  const noChart = buildReportDocument(overview(), draft({ charts: false }), { generatedAt: new Date('2026-12-03T00:00:00.000Z') }); assert.equal(Object.hasOwn(noChart, 'series'), false);
  const both = { ...overview(), sourceStatus: { web: 'connected', api: 'connected' }, metrics: { ...overview().metrics, pageviews: 654321, visitors: 123456, apiRequests: 987654, acceptedEvents: 111111, bounceRate: 30, avgDuration: 12 }, web: { visitors: 123456, sessions: 222222, bounceRate: 30, avgDuration: 12 }, sources: [{ name: 'Umami browser', events: 654321 }, { name: 'Authenticated OTLP', events: 987654 }], quality: { ...overview().quality, bot: 0, accepted: 111111 }, series: [{ date: '2026-11-01', web: 654321, api: 987654 }] };
  const webOnly = JSON.stringify(buildReportDocument(both, draft({ web: true, api: false, sections: ['Traffic & engagement', 'Data confidence'] }), { generatedAt: new Date('2026-12-03T00:00:00.000Z') }));
  assert.equal(webOnly.includes('987654'), false); assert.equal(webOnly.includes('111111'), false);
  const apiOnly = JSON.stringify(buildReportDocument(both, draft({ web: false, api: true, sections: ['API performance', 'Data confidence'] }), { generatedAt: new Date('2026-12-03T00:00:00.000Z') }));
  assert.equal(apiOnly.includes('654321'), false); assert.equal(apiOnly.includes('222222'), false);
  const sameDay = { ...overview(), period: { start: '2026-11-01T00:00:00.000Z', end: '2026-11-01T23:59:59.999Z' }, series: [{ date: '2026-11-01', web: null, api: 20 }], hourlySeries: Array.from({ length: 24 }, (_, hour) => ({ date: `2026-11-01T${String(hour).padStart(2, '0')}:00:00.000Z`, web: null, api: hour === 12 ? 20 : 0 })) };
  const sameDayReport = buildReportDocument(sameDay, draft({ from: '2026-11-01', to: '2026-11-01', sections: ['Data confidence'], charts: false }), { generatedAt: new Date('2026-12-03T00:00:00.000Z') });
  assert.equal(sameDayReport.sections['Data confidence'].confidence.observedTraffic.observedDays, 1);
});

function request(base, path, { cookie, method = 'GET', body, token } = {}) {
  return fetch(base + path, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
async function login(base, role = 'tenant') { const result = await request(base, '/api/auth/demo', { method: 'POST', body: { role } }); return result.headers.get('set-cookie').split(';')[0]; }
function otlp(projectId, time = Date.now()) { return { resourceMetrics: [{ resource: { attributes: [{ key: 'tenant.id', value: { stringValue: projectId } }] }, scopeMetrics: [{ metrics: [{ name: 'http.server.request.count', sum: { aggregationTemporality: 1, dataPoints: [{ timeUnixNano: String(BigInt(time) * 1000000n), asInt: '20', attributes: [{ key: 'http.route', value: { stringValue: '/reports' } }, { key: 'http.response.status_code', value: { intValue: '200' } }] }] } }] }] }] }; }

test('report CRUD, preview, CAS generation and immutable snapshots use retained API data', async () => {
  const service = await createApp({ seed: false }); const server = service.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const cookie = await login(base); const created = await (await request(base, '/api/projects', { method: 'POST', cookie, body: { name: 'Report project', domain: 'reports.example' } })).json(); const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    assert.equal((await request(base, '/api/otlp/v1/metrics', { method: 'POST', token: created.apiKey, body: otlp(created.project.id, Date.now() - 86400000) })).status, 200);
    const body = { ...draft({ title: 'Saved API report', from: day, to: day, sections: ['Traffic & engagement', 'API performance'], charts: false }), web: false, api: true };
    const savedResponse = await request(base, `/api/projects/${created.project.id}/reports`, { method: 'POST', cookie, body: { draft: { ...body, title: '' } } }); assert.equal(savedResponse.status, 201); const saved = (await savedResponse.json()).report; assert.equal(saved.version, 1);
    assert.equal((await request(base, `/api/projects/${created.project.id}/reports/${saved.id}/generate`, { method: 'POST', cookie })).status, 400);
    const preview = await request(base, `/api/projects/${created.project.id}/reports/preview`, { method: 'POST', cookie, body: { draft: body } }); assert.equal(preview.status, 200); const previewReport = (await preview.json()).report; assert.equal(previewReport.sections['API performance'].api.apiRequests.value, 20);
    const patched = await request(base, `/api/projects/${created.project.id}/reports/${saved.id}`, { method: 'PATCH', cookie, body: { draft: { title: 'Saved API report v2' }, expectedVersion: 1 } }); assert.equal(patched.status, 200); const current = (await patched.json()).report; assert.equal(current.version, 2);
    assert.equal((await request(base, `/api/projects/${created.project.id}/reports/${saved.id}`, { method: 'PATCH', cookie, body: { draft: { title: 'stale' }, expectedVersion: 1 } })).status, 409);
    const generated = await request(base, `/api/projects/${created.project.id}/reports/${saved.id}/generate`, { method: 'POST', cookie }); assert.equal(generated.status, 201); const snapshot = (await generated.json()).snapshot; assert.equal(snapshot.document.sections['API performance'].api.apiRequests.value, 20);
    await request(base, `/api/projects/${created.project.id}/reports/${saved.id}`, { method: 'PATCH', cookie, body: { draft: { title: 'Changed after snapshot' }, expectedVersion: 2 } });
    const reread = await (await request(base, `/api/projects/${created.project.id}/reports/${saved.id}/snapshots/${snapshot.id}`, { cookie })).json(); assert.equal(reread.snapshot.document.draft.title, 'Saved API report v2');
    const listed = await (await request(base, `/api/projects/${created.project.id}/reports/${saved.id}/snapshots?limit=1&offset=0`, { cookie })).json(); assert.equal(listed.total, 1);
    const erased = await request(base, `/api/projects/${created.project.id}/erasure`, { method: 'POST', cookie, body: { confirmation: created.project.id, requestId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' } }); assert.equal(erased.status, 200); assert.equal((await erased.clone().json()).receipt.counts.reportSnapshots, 1);
    const after = await (await request(base, `/api/projects/${created.project.id}/reports/${saved.id}/snapshots`, { cookie })).json(); assert.equal(after.total, 0);
    const draftStillThere = await request(base, `/api/projects/${created.project.id}/reports/${saved.id}`, { cookie }); assert.equal(draftStillThere.status, 200);
  } finally { await new Promise(resolve => server.close(resolve)); await service.close(); }
});

test('generation refuses to persist when an erasure receipt commits between source read and snapshot lock', async () => {
  const service = await createApp({ seed: false }); const server = service.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); const base = `http://127.0.0.1:${server.address().port}`;
  const nativeTransaction = service.db.transaction.bind(service.db); let armed = false; let calls = 0;
  service.db.transaction = async work => {
    if (armed && ++calls === 2) await nativeTransaction(tx => tx.query(`INSERT INTO project_erasure_receipts(project_id,request_id,completed_at,status,external_disposition,counts) VALUES($1,$2,now(),'completed','not-configured',$3::jsonb)`, [service.__reportProjectId, 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', JSON.stringify({ records: 0, quality: 0, instruments: 0, apiDaily: 0, webDaily: 0, webQuality: 0, reportSnapshots: 0 })]));
    return nativeTransaction(work);
  };
  try {
    const cookie = await login(base); const created = await (await request(base, '/api/projects', { method: 'POST', cookie, body: { name: 'Race report', domain: 'race-report.example' } })).json(); service.__reportProjectId = created.project.id;
    const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10); const saved = await (await request(base, `/api/projects/${created.project.id}/reports`, { method: 'POST', cookie, body: { draft: { ...draft({ from: day, to: day, charts: false }), title: 'Race report' } } })).json();
    armed = true;
    const generated = await request(base, `/api/projects/${created.project.id}/reports/${saved.report.id}/generate`, { method: 'POST', cookie });
    assert.equal(generated.status, 409);
    assert.equal((await (await request(base, `/api/projects/${created.project.id}/reports/${saved.report.id}/snapshots`, { cookie })).json()).total, 0);
  } finally { service.db.transaction = nativeTransaction; await new Promise(resolve => server.close(resolve)); await service.close(); }
});

test('viewer can read reports but cannot mutate them, while a foreign project is 404', async () => {
  const service = await createApp({ seed: false }); const server = service.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const tenant = await login(base), operator = await login(base, 'operator');
    const first = await (await request(base, '/api/projects', { method: 'POST', cookie: operator, body: { name: 'Viewer report', domain: 'viewer-report.example' } })).json();
    const foreign = await (await request(base, '/api/projects', { method: 'POST', cookie: operator, body: { name: 'Foreign report', domain: 'foreign-report.example' } })).json();
    const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10); const draftBody = { draft: { ...draft({ title: 'Viewer readable', from: day, to: day, web: true, api: false, sections: ['Traffic & engagement'], charts: false }) } };
    await service.db.query('INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,$3)', [first.project.id, 'demo-tenant', 'viewer']);
    const saved = await (await request(base, `/api/projects/${first.project.id}/reports`, { method: 'POST', cookie: operator, body: draftBody })).json();
    assert.equal((await request(base, `/api/projects/${first.project.id}/reports/${saved.report.id}`, { cookie: tenant })).status, 200);
    assert.equal((await request(base, `/api/projects/${first.project.id}/reports`, { method: 'POST', cookie: tenant, body: draftBody })).status, 403);
    assert.equal((await request(base, `/api/projects/${first.project.id}/reports/${saved.report.id}`, { method: 'PATCH', cookie: tenant, body: { draft: { title: 'blocked' }, expectedVersion: 1 } })).status, 403);
    assert.equal((await request(base, `/api/projects/${first.project.id}/reports/${saved.report.id}`, { method: 'DELETE', cookie: tenant, body: {} })).status, 403);
    assert.equal((await request(base, `/api/projects/${first.project.id}/reports/${saved.report.id}/generate`, { method: 'POST', cookie: tenant })).status, 403);
    assert.equal((await request(base, `/api/projects/${foreign.project.id}/reports`, { cookie: tenant })).status, 404);
  } finally { await new Promise(resolve => server.close(resolve)); await service.close(); }
});

test('Studio saves the selected document unchanged and exports previews and stored snapshots identically', async () => {
  const service = await createApp({ seed:false });
  const server = service.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base = 'http://127.0.0.1:'+server.address().port;
  try {
    const cookie = await login(base);
    const post = (path,body) => request(base,path,{method:'POST',cookie,body});
    const {project} = await (await post('/api/projects',{name:'Studio',domain:'studio.example'})).json();
    const root = '/api/projects/'+project.id;
    const library = root+'/report-library';
    const day = new Date().toISOString().slice(0,10);
    const {report,proof} = await (await post(root+'/reports/preview?studio=1',{draft:draft({from:day,to:day,web:true})})).json();
    assert.ok(proof);
    const data = {document:report,proof};
    const read = async () => (await request(base,library,{cookie})).json();
    assert.deepEqual((await read()).reports,[]);
    const {digest:original,...changed}=report;
    changed.draft={...changed.draft,title:'Changed'};
    const forged = {document:{...changed,digest:digest(changed)},proof};
    assert.equal((await post(library+'/save',forged)).status,409);
    const before=await post(library+'/export?format=json',data);
    assert.deepEqual(await before.json(),report);
    const saved=await post(library+'/save',data);
    assert.equal(saved.status,201,await saved.clone().text());
    const {id,reportId}=await saved.json();
    const latest=(await read()).reports[0];
    assert.equal(latest.id,id);
    assert.deepEqual(latest.document,report);
    for(const format of ['json','html','csv']){
      const direct=await post(library+'/export?format='+format, data);
      const existing=await request(base,root+'/reports/'+reportId+'/snapshots/'+id+'/export?format='+format,{cookie});
      assert.equal(direct.status,200);
      assert.equal(await direct.text(),await existing.text());
    }
  } finally { await new Promise(resolve=>server.close(resolve)); await service.close(); }
});
