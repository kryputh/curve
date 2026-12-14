import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createApp } from '../server/app.mjs';
import { createAccount } from '../server/accounts.mjs';
import { normalizeInvitation } from '../server/project-invitations.mjs';
import { getProjectPermissions } from '../server/project-access.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const input = (patch = {}) => ({ name: 'Invited user', email: 'invite-recipient@example.com', role: 'Editor', ...patch });
async function fixture({ invitationIdentity, invitationDelivery } = {}) {
  let at = new Date('2026-12-03T12:00:00.000Z');
  let resolver = invitationIdentity ?? (user => ({ email: `${user.name}@example.com`, verified: true }));
  const service = await createApp({ mode: 'service', seed: false, invitationClock: () => at, invitationIdentity: (user, options) => resolver(user, options), invitationDelivery });
  const server = service.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async (path, who, method = 'GET', body) => {
    const response = await fetch(base + path, { method, headers: { ...(who && { Cookie: who.cookie }), ...(body !== undefined && { 'Content-Type': 'application/json' }) }, ...(body !== undefined && { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json() };
  };
  const users = {}, password = 'Invitation-controlled-password';
  for (const name of ['owner', 'recipient', 'outsider', 'editor', 'admin']) {
    await createAccount(service.db, `invite-${name}`, password);
    const response = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: `invite-${name}`, password }) });
    assert.equal(response.status, 200); users[name] = { ...(await response.json()).user, cookie: response.headers.get('set-cookie').split(';')[0] };
  }
  const projectResponse = await request('/api/projects', users.owner, 'POST', { name: 'Invitation project', domain: 'invitations.example' });
  assert.equal(projectResponse.status, 201); const project = projectResponse.body.project;
  const path = `/api/projects/${project.id}/invitations`;
  const create = async (patch = {}, who = users.owner) => { const r = await request(path, who, 'POST', input(patch)); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body; };
  return { service, users, project, path, request, create, setIdentity: value => { resolver = value; }, setClock: value => { at = new Date(value); }, close: async () => { await new Promise(resolve => server.close(resolve)); await service.close(); } };
}

test('invitation validation and admin permissions allow project administration without ownership or operator deletion', () => {
  assert.deepEqual(normalizeInvitation(input({ name: ' Name ', email: 'RECIPIENT@Example.com', role: 'Admin' })), { name: 'Name', email: 'recipient@example.com', role: 'admin' });
  for (const value of [null, [], input({ role: 'owner' }), input({ role: 'operator' }), input({ email: 'bad@' }), input({ name: '\r\n' }), { ...input(), verified: true }]) assert.throws(() => normalizeInvitation(value), error => error.status === 400);
  const permissions = getProjectPermissions({ id: 'p', owner_id: 'owner' }, { id: 'admin', role: 'tenant' }, { project_id: 'p', user_id: 'admin', role: 'admin' });
  assert.deepEqual(permissions, { accessRole: 'admin', read: true, configure: true, manageKeys: true, manageMembers: true, deleteProject: false });
});

test('verified recipient accepts only stored role; safe metadata/hash-only tokens and replay never restores removed membership', { timeout: 60000 }, async () => {
  const f = await fixture();
  try {
    const created = await f.create({ role: 'Admin' });
    assert.match(created.token, /^[a-f0-9]{64}$/); assert.equal(created.invitation.delivery.state, 'delivery-unconfigured');
    assert.equal(Object.hasOwn(created.invitation, 'token_hash'), false); assert.equal(Object.hasOwn(created.invitation, 'token'), false);
    const row = (await f.service.db.query('SELECT token_hash FROM project_invitations WHERE id=$1', [created.invitation.id])).rows[0];
    assert.equal(row.token_hash, hash(created.token)); assert.notEqual(row.token_hash, created.token);
    const listed = await f.request(f.path, f.users.owner); assert.equal(listed.body.total, 1); assert.equal(JSON.stringify(listed.body).includes(created.token), false); assert.equal(JSON.stringify(listed.body).includes(row.token_hash), false);
    assert.equal((await f.request('/api/project-invitations/accept', f.users.outsider, 'POST', { token: created.token })).status, 404);
    assert.equal((await f.request('/api/project-invitations/accept', f.users.recipient, 'POST', { token: created.token, role: 'owner' })).status, 400);
    const accepted = await f.request('/api/project-invitations/accept', f.users.recipient, 'POST', { token: created.token }); assert.equal(accepted.status, 200); assert.equal(accepted.body.role, 'admin');
    assert.equal((await f.request(`/api/projects/${f.project.id}/members`, f.users.recipient)).status, 200);
    assert.equal((await f.request(`/api/projects/${f.project.id}`, f.users.recipient, 'DELETE')).status, 403);
    assert.equal((await f.request(`/api/projects/${f.project.id}/members/${f.users.owner.id}`, f.users.recipient, 'PUT', { role: 'viewer' })).status, 400);
    assert.equal((await f.service.db.query('SELECT owner_id FROM projects WHERE id=$1', [f.project.id])).rows[0].owner_id, f.users.owner.id);
    assert.equal((await f.request(`/api/projects/${f.project.id}/members/${f.users.recipient.id}`, f.users.owner, 'DELETE')).status, 200);
    const replay = await f.request('/api/project-invitations/accept', f.users.recipient, 'POST', { token: created.token }); assert.equal(replay.status, 200); assert.equal(replay.body.membershipRestored, false); assert.equal(replay.body.membershipActive, false);
    assert.equal((await f.service.db.query('SELECT role FROM project_members WHERE project_id=$1 AND user_id=$2', [f.project.id, f.users.recipient.id])).rows.length, 0);
    const next = await f.create();
    await f.request(`/api/projects/${f.project.id}/members/${f.users.recipient.id}`, f.users.owner, 'PUT', { role: 'admin' });
    assert.equal((await f.request('/api/project-invitations/accept', f.users.recipient, 'POST', { token: next.token })).status, 409);
    assert.equal((await f.service.db.query('SELECT role FROM project_members WHERE project_id=$1 AND user_id=$2', [f.project.id, f.users.recipient.id])).rows[0].role, 'admin');
  } finally { await f.close(); }
});

test('scoped lifecycle enforces role authority, bounded queries, duplicate pending, expiry, CAS rotation and revocation', { timeout: 60000 }, async () => {
  const deliveries = [];
  const f = await fixture({ invitationDelivery: async value => { deliveries.push(value); return { state: 'sent' }; } });
  try {
    for (const [who, role] of [[f.users.editor, 'editor'], [f.users.admin, 'admin']]) await f.request(`/api/projects/${f.project.id}/members/${who.id}`, f.users.owner, 'PUT', { role });
    assert.equal((await f.request(f.path, f.users.editor)).status, 403);
    assert.equal((await f.request(f.path, f.users.outsider)).status, 404);
    assert.equal((await f.request(f.path, f.users.editor, 'POST', input())).status, 403);
    const created = await f.create({}, f.users.admin); assert.equal(created.invitation.delivery.state, 'sent'); assert.equal(deliveries[0].token, created.token);
    assert.equal((await f.request(f.path, f.users.owner, 'POST', input())).status, 409);
    for (const query of ['limit=0', 'limit=51', 'limit=1&limit=2', 'offset=100001', 'unknown=x', 'status=made-up']) assert.equal((await f.request(`${f.path}?${query}`, f.users.owner)).status, 400);
    const foreign = (await f.request('/api/projects', f.users.owner, 'POST', { name: 'Other', domain: 'other.example' })).body.project;
    assert.equal((await f.request(`/api/projects/${foreign.id}/invitations/${created.invitation.id}`, f.users.owner)).status, 404);
    const target = `${f.path}/${created.invitation.id}`;
    assert.equal((await f.request(`${target}/resend`, f.users.owner, 'POST', { expectedVersion: '1' })).status, 400);
    assert.equal((await f.request(`${target}/resend`, f.users.owner, 'POST', { expectedVersion: 1, role: 'admin' })).status, 400);
    const resend = await f.request(`${target}/resend`, f.users.owner, 'POST', { expectedVersion: 1 }); assert.equal(resend.status, 200); assert.notEqual(resend.body.token, created.token); assert.equal(resend.body.invitation.version, 2);
    assert.equal((await f.request('/api/project-invitations/accept', f.users.recipient, 'POST', { token: created.token })).status, 404);
    assert.equal((await f.request(target, f.users.owner, 'DELETE', { expectedVersion: 1 })).status, 409);
    f.setClock('2026-12-11T12:00:00.000Z');
    assert.equal((await f.request(target, f.users.owner)).body.invitation.status, 'expired');
    assert.equal((await f.request('/api/project-invitations/accept', f.users.recipient, 'POST', { token: resend.body.token })).status, 404);
    assert.equal((await f.request(`${f.path}?status=expired&limit=1&offset=0`, f.users.owner)).body.total, 1);
    const renewed = await f.request(`${target}/resend`, f.users.owner, 'POST', { expectedVersion: 2 }); assert.equal(renewed.status, 200);
    assert.equal((await f.request(target, f.users.owner, 'DELETE', { expectedVersion: 3 })).status, 200);
    assert.equal((await f.request('/api/project-invitations/accept', f.users.recipient, 'POST', { token: renewed.body.token })).status, 404);
    assert.equal((await f.request(`${target}/resend`, f.users.owner, 'POST', { expectedVersion: 4 })).status, 409);
    assert.equal((await f.service.db.query('SELECT token_hash FROM project_invitations WHERE id=$1', [created.invitation.id])).rows[0].token_hash, null);
    assert.equal(deliveries.length, 3);
  } finally { await f.close(); }
});

test('identity is trusted adapter data; unverified recipients fail and inviter revocation during lookup prevents acceptance', { timeout: 60000 }, async () => {
  const f = await fixture(); let release;
  try {
    await f.request(`/api/projects/${f.project.id}/members/${f.users.admin.id}`, f.users.owner, 'PUT', { role: 'admin' });
    const created = await f.create({}, f.users.admin);
    for (const resolved of [{ email: 'invite-recipient@example.com', verified: false }, { email: 'invite-recipient@example.com' }, { email: 'wrong@example.com', verified: true }]) {
      f.setIdentity(() => resolved); assert.equal((await f.request('/api/project-invitations/accept', f.users.recipient, 'POST', { token: created.token })).status, 404);
    }
    let enter; const entered = new Promise(resolve => { enter = resolve; });
    f.setIdentity(async () => { enter(); await new Promise(resolve => { release = resolve; }); return { email: 'invite-recipient@example.com', verified: true }; });
    const pending = f.request('/api/project-invitations/accept', f.users.recipient, 'POST', { token: created.token }); await entered;
    assert.equal((await f.request(`/api/projects/${f.project.id}/members/${f.users.admin.id}`, f.users.owner, 'DELETE')).status, 200);
    release(); assert.equal((await pending).status, 404);
    assert.equal((await f.service.db.query('SELECT role FROM project_members WHERE project_id=$1 AND user_id=$2', [f.project.id, f.users.recipient.id])).rows.length, 0);
  } finally { release?.(); await f.close(); }
});

test('development without verified identity starts, supports manual invitation handoff, and returns explicit503 acceptance dependency', { timeout: 60000 }, async () => {
  const service = await createApp({ mode: 'development', seed: false });
  const server = service.app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function post(path, body) { const response = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: response.status, body: await response.json() }; }
  try {
    const project = (await post('/api/projects', { name: 'Local invitation', domain: 'local-invite.example' })).body.project;
    const created = await post(`/api/projects/${project.id}/invitations`, input()); assert.equal(created.status, 201); assert.equal(created.body.invitation.delivery.state, 'delivery-unconfigured');
    assert.equal((await post('/api/project-invitations/accept', { token: created.body.token })).status, 503);
    const erased = await post(`/api/projects/${project.id}/erasure`, { confirmation: project.id, requestId: '44444444-4444-4444-8444-444444444444' }); assert.equal(erased.status, 200);
    assert.equal((await service.db.query('SELECT id FROM project_invitations WHERE project_id=$1', [project.id])).rows.length, 1);
    assert.equal((await service.db.query("SELECT to_regclass('accounts') AS table_name")).rows[0].table_name, null);
  } finally { await new Promise(resolve => server.close(resolve)); await service.close(); }
});
