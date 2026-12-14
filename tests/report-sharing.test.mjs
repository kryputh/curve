import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { digest } from '../server/core.mjs';
import { exportReportSnapshot, ReportExportError } from '../server/report-export.mjs';
import { createShareToken, validateShareRequest, validateShareToken, ReportShareError } from '../server/report-sharing.mjs';
import { createApp } from '../server/app.mjs';
import { createAccount } from '../server/accounts.mjs';

function request(base, path, { cookie, method = 'GET', body } = {}) {
  return fetch(base + path, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
async function login(base, role = 'tenant') { const response = await request(base, '/api/auth/demo', { method: 'POST', body: { role } }); return response.headers.get('set-cookie').split(';')[0]; }
async function loginAccount(base, username, password) { const response = await request(base, '/api/auth/login', { method: 'POST', body: { username, password } }); return response.headers.get('set-cookie').split(';')[0]; }

function fixture() {
  const content = { schemaVersion: 'curve-report/1', generatedAt: '2026-12-03T00:00:00.000Z', project: { id: 'p1', name: 'Report <One>' }, draft: { title: 'Unsafe <title>', type: 'API reliability' }, period: { start: '2026-12-01T00:00:00.000Z', end: '2026-12-01T23:59:59.999Z' }, sourceStatus: { api: 'connected' }, synthetic: { api: false }, sections: { 'API performance': { api: { apiRequests: { value: 20, unit: 'requests' }, successRate: { value: null, unit: 'percent' } } }, 'Methodology & notes': { notes: "'=SUM(1,2) <tag>" } }, series: [{ date: '2026-12-01', api: 20 }], limitations: ['Observed telemetry is not collection completeness.'], comparison: { state: 'not-calculated', reason: 'not-requested' } };
  return { ...content, digest: digest(content) };
}

test('export validates immutable digest and renders truthful semantic HTML/CSV', () => {
  const report = fixture();
  const html = exportReportSnapshot(report, 'html').body;
  assert.match(html, /<table>/); assert.match(html, /20/); assert.match(html, /&lt;tag&gt;/); assert.doesNotMatch(html, /<tag>/);
  const csv = exportReportSnapshot(report, 'csv').body;
  assert.match(csv, /kind/); assert.match(csv, /period_start/); assert.match(csv, /Selected activity series|series/); assert.match(csv, /'=SUM\(1,2\)/); assert.match(csv, /\r\n/);
  assert.equal(JSON.parse(exportReportSnapshot(report).body).digest, report.digest);
  assert.throws(() => exportReportSnapshot({ ...report, project: { id: 'tampered' } }), ReportExportError);
  assert.throws(() => exportReportSnapshot(report, 'pdf'), ReportExportError);
});

test('share token is one-time, hash-only, scoped and revocable through the API', async () => {
  const fixed = createShareToken({ now: new Date('2026-12-03T00:00:00.000Z'), expiresInHours: 2, randomBytesFn: () => Buffer.alloc(32, 7) });
  assert.equal(fixed.token.length, 64); assert.equal(fixed.hash, createHash('sha256').update(fixed.token).digest('hex'));
  assert.throws(() => validateShareRequest({ expiresInHours: 0 }), ReportShareError); assert.throws(() => validateShareToken('bad'), ReportShareError);

  const service = await createApp({ mode: 'service', dataDir: 'memory://', seed: false }); const server = service.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const ownerPassword = 'Share-owner-long-password'; await createAccount(service.db, 'share-owner', ownerPassword, 'tenant'); const cookie = await loginAccount(base, 'share-owner', ownerPassword); const created = await (await request(base, '/api/projects', { method: 'POST', cookie, body: { name: 'Share project', domain: 'share.example' } })).json(); const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const draft = { title: 'Shareable API', type: 'API reliability', from: day, to: day, web: false, api: true, sections: ['API performance'], charts: true, notes: '' };
    const saved = await (await request(base, `/api/projects/${created.project.id}/reports`, { method: 'POST', cookie, body: { draft } })).json();
    const generated = await (await request(base, `/api/projects/${created.project.id}/reports/${saved.report.id}/generate`, { method: 'POST', cookie })).json(); const snapshot = generated.snapshot;
    const html = await request(base, `/api/projects/${created.project.id}/reports/${saved.report.id}/snapshots/${snapshot.id}/export?format=html`, { cookie }); assert.equal(html.status, 200); assert.match(await html.text(), /<table>/);
    const shared = await (await request(base, `/api/projects/${created.project.id}/reports/${saved.report.id}/snapshots/${snapshot.id}/shares`, { method: 'POST', cookie, body: { expiresInHours: 1 } })).json(); assert.equal(shared.token.length, 64);
    const listed = await (await request(base, `/api/projects/${created.project.id}/reports/${saved.report.id}/snapshots/${snapshot.id}/shares`, { cookie })).json(); assert.equal(listed.shares.length, 1); assert.equal(Object.hasOwn(listed.shares[0], 'token'), false); assert.equal((await service.db.query('SELECT token_hash FROM report_snapshot_shares')).rows[0].token_hash, createHash('sha256').update(shared.token).digest('hex'));
    const publicReport = await request(base, `/api/shared-reports/${shared.token}`); assert.equal(publicReport.status, 200); assert.equal((await publicReport.json()).digest, snapshot.document.digest);
    const viewerPassword = 'Share-viewer-long-password'; await createAccount(service.db, 'share-viewer', viewerPassword, 'tenant'); const viewer = await loginAccount(base, 'share-viewer', viewerPassword); const viewerMe = await (await request(base, '/api/auth/me', { cookie: viewer })).json(); await service.db.query("INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,'viewer')", [created.project.id, viewerMe.user.id]);
    assert.equal((await request(base, `/api/projects/${created.project.id}/reports/${saved.report.id}/snapshots/${snapshot.id}/export`, { cookie: viewer })).status, 200);
    assert.equal((await request(base, `/api/projects/${created.project.id}/reports/${saved.report.id}/snapshots/${snapshot.id}/shares`, { method: 'POST', cookie: viewer, body: { expiresInHours: 1 } })).status, 403);
    assert.equal((await request(base, `/api/projects/missing-project/reports/${saved.report.id}/snapshots/${snapshot.id}/export`, { cookie })).status, 404);
    assert.equal((await request(base, `/api/projects/${created.project.id}/reports/${saved.report.id}/snapshots/missing-snapshot/shares`, { cookie })).status, 404);
    assert.equal((await request(base, `/api/projects/${created.project.id}/reports/${saved.report.id}/snapshots/${snapshot.id}/shares/${listed.shares[0].id}`, { method: 'DELETE', cookie })).status, 200);
    assert.equal((await request(base, `/api/shared-reports/${shared.token}`)).status, 404);
    const expiring = await (await request(base, `/api/projects/${created.project.id}/reports/${saved.report.id}/snapshots/${snapshot.id}/shares`, { method: 'POST', cookie, body: { expiresInHours: 1 } })).json();
    await service.db.query("UPDATE report_snapshot_shares SET expires_at=now()-interval '1 second' WHERE token_hash=$1", [createHash('sha256').update(expiring.token).digest('hex')]); assert.equal((await request(base, `/api/shared-reports/${expiring.token}`)).status, 404);
    const erasable = await (await request(base, `/api/projects/${created.project.id}/reports/${saved.report.id}/snapshots/${snapshot.id}/shares`, { method: 'POST', cookie, body: { expiresInHours: 1 } })).json();
    const erased = await request(base, `/api/projects/${created.project.id}/erasure`, { method: 'POST', cookie, body: { confirmation: created.project.id, requestId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' } }); assert.equal(erased.status, 200); assert.equal((await request(base, `/api/shared-reports/${erasable.token}`)).status, 404);
  } finally { await new Promise(resolve => server.close(resolve)); await service.close(); }
});
