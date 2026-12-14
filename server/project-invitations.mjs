import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { projectAccessFailure, readProjectPermissions } from './project-access.mjs';

const WEEK = 7 * 86400000;
const HASH = value => createHash('sha256').update(value).digest('hex');
const TOKEN = /^[a-f0-9]{64}$/;
const COLUMNS = 'id,project_id,name,email,role,version,status,created_by,created_at,updated_at,expires_at,accepted_by,accepted_at,delivery_state';
const ROLES = { Admin: 'admin', Editor: 'editor', Viewer: 'viewer', admin: 'admin', editor: 'editor', viewer: 'viewer' };
export class InvitationError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const fail = (message, status = 400) => { throw new InvitationError(message, status); };
const object = value => value && typeof value === 'object' && !Array.isArray(value);
function bodyOnly(value, allowed) {
  if (!object(value) || Object.keys(value).some(key => !allowed.includes(key))) fail('Unsupported invitation fields.');
}
function text(value, label, max) {
  if (typeof value !== 'string' || !value.isWellFormed() || !value.trim() || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) fail(`Invalid invitation ${label}.`);
  return value.trim();
}
export function normalizeInvitation(value) {
  bodyOnly(value, ['name', 'email', 'role']);
  const name = text(value.name, 'name', 160), email = text(value.email, 'email', 254).toLowerCase();
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) fail('Invalid invitation email.');
  if (typeof value.role !== 'string' || !Object.hasOwn(ROLES, value.role)) fail('Invitation role must be Admin, Editor or Viewer.');
  return { name, email, role: ROLES[value.role] };
}
function expectedVersion(value) {
  bodyOnly(value, ['expectedVersion']);
  if (!Number.isSafeInteger(value.expectedVersion) || value.expectedVersion < 1) fail('expectedVersion must be a positive integer.');
  return value.expectedVersion;
}
function listQuery(value) {
  if (!object(value) || Object.keys(value).some(key => !['limit', 'offset', 'status'].includes(key)) || Object.values(value).some(entry => typeof entry !== 'string')) fail('Unsupported invitation query.');
  const number = (field, fallback, min, max) => {
    if (value[field] === undefined) return fallback;
    if (!/^\d+$/.test(value[field])) fail('Invalid invitation pagination.');
    const n = Number(value[field]); if (!Number.isSafeInteger(n) || n < min || n > max) fail('Invalid invitation pagination.'); return n;
  };
  if (value.status !== undefined && !['pending', 'expired', 'accepted', 'revoked'].includes(value.status)) fail('Invalid invitation status.');
  return { limit: number('limit', 50, 1, 50), offset: number('offset', 0, 0, 100000), status: value.status };
}
const state = (row, now) => row.status === 'pending' && +new Date(row.expires_at) <= +now ? 'expired' : row.status;
const invitationObject = (row, now) => ({
  id: row.id, projectId: row.project_id, name: row.name, email: row.email, role: row.role,
  version: row.version, status: state(row, now), createdBy: row.created_by,
  createdAt: row.created_at, updatedAt: row.updated_at, expiresAt: row.expires_at,
  acceptedBy: row.accepted_by ?? null, acceptedAt: row.accepted_at ?? null,
  delivery: { state: row.delivery_state, ...(row.delivery_state === 'delivery-unconfigured' ? { reason: 'No delivery transport configured; use the returned token for manual handoff.' } : {}) },
});
const wrap = work => async (req, res) => { try { await work(req, res); } catch (error) { if (error instanceof InvitationError) return res.status(error.status).json({ error: error.message }); throw error; } };
async function bounded(work) {
  const controller = new AbortController(); let timeout;
  try {
    return await Promise.race([Promise.resolve().then(() => work(controller.signal)), new Promise((_, reject) => { timeout = setTimeout(() => { controller.abort(); reject(new Error('Invitation adapter deadline exceeded.')); }, 10000); })]);
  } finally { clearTimeout(timeout); }
}

export async function mountProjectInvitations({ app, db, requireAuth, access, resolveActor, invitationIdentity, invitationDelivery, clock = () => new Date() }) {
  await db.exec(`CREATE TABLE IF NOT EXISTS project_invitations (
    id TEXT PRIMARY KEY,project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,email TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('admin','editor','viewer')),
    version INT NOT NULL DEFAULT 1,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','revoked')),
    token_hash TEXT UNIQUE,created_by TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,accepted_by TEXT,accepted_at TIMESTAMPTZ,delivery_state TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS project_invitations_scope ON project_invitations(project_id,created_at,id);`);
  const route = '/api/projects/:id/invitations';
  const now = () => new Date(clock());
  async function managed(req, work) {
    return db.transaction(async tx => {
      const { rows: [project] } = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE', [req.params.id]);
      const denied = projectAccessFailure(await readProjectPermissions(tx, project, req.user), 'manageMembers');
      if (denied) fail(denied.error, denied.status);
      return work(tx, project);
    });
  }
  async function readAllowed(req) {
    const denied = projectAccessFailure(await readProjectPermissions(db, req.project, req.user), 'manageMembers');
    if (denied) fail(denied.error, denied.status);
  }
  async function find(tx, projectId, id) {
    const { rows: [row] } = await tx.query(`SELECT ${COLUMNS} FROM project_invitations WHERE project_id=$1 AND id=$2 FOR UPDATE`, [projectId, id]);
    if (!row) fail('Invitation not found.', 404); return row;
  }
  function token() { const raw = randomBytes(32).toString('hex'); return { raw, hash: HASH(raw) }; }
  async function deliver(row, raw) {
    if (!invitationDelivery) return invitationObject(row, now());
    let delivery;
    try {
      const result = await bounded(signal => invitationDelivery({ invitation: invitationObject(row, now()), token: raw, signal, idempotencyKey: `curve-invitation:${row.id}:${row.version}` }));
      delivery = result?.state === 'sent' ? 'sent' : result?.state === 'not-sent' ? 'delivery-failed' : 'delivery-unknown';
    } catch { delivery = 'delivery-unknown'; }
    // No lock spans an external adapter. A rotated/revoked invitation cannot be overwritten.
    const { rows: [updated] } = await db.query(`UPDATE project_invitations SET delivery_state=$3 WHERE id=$1 AND version=$2 AND status='pending' RETURNING ${COLUMNS}`, [row.id, row.version, delivery]);
    return invitationObject(updated ?? (await db.query(`SELECT ${COLUMNS} FROM project_invitations WHERE id=$1`, [row.id])).rows[0] ?? row, now());
  }
  async function pendingCapacity(tx, projectId, at, { creating = false, email, excludeId } = {}) {
    const { rows: [count] } = await tx.query("SELECT count(*)::int AS total,count(*) FILTER (WHERE status='pending' AND expires_at>$2)::int AS pending FROM project_invitations WHERE project_id=$1", [projectId, at.toISOString()]);
    if (creating && Number(count.total) >= 1000) fail('Project invitation limit reached.', 409);
    const { rows: [duplicate] } = await tx.query("SELECT id FROM project_invitations WHERE project_id=$1 AND email=$2 AND status='pending' AND expires_at>$3 AND ($4::text IS NULL OR id<>$4) LIMIT 1", [projectId, email, at.toISOString(), excludeId ?? null]);
    if (duplicate) fail('A pending invitation already exists for this recipient.', 409);
    if (creating && Number(count.pending) >= 50) fail('Pending invitation limit reached.', 409);
    return Number(count.pending);
  }
  app.post(route, requireAuth, access, wrap(async (req, res) => {
    const input = normalizeInvitation(req.body), generated = token(), at = now();
    const row = await managed(req, async (tx, project) => {
      await pendingCapacity(tx, project.id, at, { creating: true, email: input.email });
      return (await tx.query(`INSERT INTO project_invitations(id,project_id,name,email,role,token_hash,created_by,expires_at,delivery_state) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${COLUMNS}`, [randomUUID(), project.id, input.name, input.email, input.role, generated.hash, req.user.id, new Date(+at + WEEK).toISOString(), invitationDelivery ? 'dispatching' : 'delivery-unconfigured'])).rows[0];
    });
    res.status(201).json({ invitation: await deliver(row, generated.raw), token: generated.raw });
  }));
  app.get(route, requireAuth, access, wrap(async (req, res) => {
    await readAllowed(req); const q = listQuery(req.query), at = now();
    const params = [req.params.id, at.toISOString()], where = ['project_id=$1'];
    // Use the same computed lifecycle state for filtering and returned metadata.
    const effective = "CASE WHEN status='pending' AND expires_at<=$2 THEN 'expired' ELSE status END";
    if (q.status) { params.push(q.status); where.push(`${effective}=$3`); }
    else where.push('$2::timestamptz IS NOT NULL');
    const clause = where.join(' AND '), { rows: [count] } = await db.query(`SELECT count(*)::int AS total FROM project_invitations WHERE ${clause}`, params);
    const page = [...params, q.limit, q.offset];
    const { rows } = await db.query(`SELECT ${COLUMNS} FROM project_invitations WHERE ${clause} ORDER BY created_at DESC,id DESC LIMIT $${page.length - 1} OFFSET $${page.length}`, page);
    const total = Number(count.total);
    res.json({ invitations: rows.map(row => invitationObject(row, at)), total, offset: q.offset, nextOffset: q.offset + rows.length < total ? q.offset + rows.length : null });
  }));
  app.get(`${route}/:invitationId`, requireAuth, access, wrap(async (req, res) => {
    await readAllowed(req);
    const { rows: [row] } = await db.query(`SELECT ${COLUMNS} FROM project_invitations WHERE project_id=$1 AND id=$2`, [req.params.id, req.params.invitationId]);
    if (!row) fail('Invitation not found.', 404); res.json({ invitation: invitationObject(row, now()) });
  }));
  app.post(`${route}/:invitationId/resend`, requireAuth, access, wrap(async (req, res) => {
    const version = expectedVersion(req.body), generated = token(), at = now();
    const row = await managed(req, async (tx, project) => {
      const current = await find(tx, project.id, req.params.invitationId);
      if (current.version !== version) fail('Invitation version conflict.', 409);
      if (current.status !== 'pending') fail('Only pending or expired invitations can be resent.', 409);
      const pending = await pendingCapacity(tx, project.id, at, { email: current.email, excludeId: current.id });
      if (state(current, at) === 'expired' && pending >= 50) fail('Pending invitation limit reached.', 409);
      return (await tx.query(`UPDATE project_invitations SET token_hash=$2,version=version+1,expires_at=$3,updated_at=now(),created_by=$4,delivery_state=$5 WHERE id=$1 RETURNING ${COLUMNS}`, [current.id, generated.hash, new Date(+at + WEEK).toISOString(), req.user.id, invitationDelivery ? 'dispatching' : 'delivery-unconfigured'])).rows[0];
    });
    res.json({ invitation: await deliver(row, generated.raw), token: generated.raw });
  }));
  app.delete(`${route}/:invitationId`, requireAuth, access, wrap(async (req, res) => {
    const version = expectedVersion(req.body);
    const row = await managed(req, async (tx, project) => {
      const current = await find(tx, project.id, req.params.invitationId);
      if (current.version !== version) fail('Invitation version conflict.', 409);
      if (current.status !== 'pending') fail('Only pending or expired invitations can be revoked.', 409);
      return (await tx.query(`UPDATE project_invitations SET status='revoked',token_hash=NULL,version=version+1,updated_at=now() WHERE id=$1 RETURNING ${COLUMNS}`, [current.id])).rows[0];
    }); res.json({ invitation: invitationObject(row, now()), revoked: true });
  }));

  app.post('/api/project-invitations/accept', requireAuth, wrap(async (req, res) => {
    bodyOnly(req.body, ['token']);
    if (typeof req.body.token !== 'string' || !TOKEN.test(req.body.token)) fail('Invitation is unavailable.', 404);
    if (!invitationIdentity) fail('Verified invitation identity is not configured.', 503);
    const tokenHash = HASH(req.body.token);
    const { rows: [candidate] } = await db.query('SELECT id,project_id FROM project_invitations WHERE token_hash=$1', [tokenHash]);
    if (!candidate) fail('Invitation is unavailable.', 404);
    let identity;
    try { identity = await bounded(signal => invitationIdentity(req.user, { signal })); }
    catch { fail('Verified invitation identity is unavailable.', 503); }
    let email;
    if (identity?.verified === true) {
      try { email = normalizeInvitation({ name: 'Verified recipient', email: identity.email, role: 'Viewer' }).email; } catch (error) { if (!(error instanceof InvitationError)) throw error; }
    }
    if (!email) fail('Invitation is unavailable.', 404);
    const result = await db.transaction(async tx => {
      const { rows: [project] } = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE', [candidate.project_id]);
      const { rows: [row] } = await tx.query('SELECT * FROM project_invitations WHERE id=$1 AND project_id=$2 AND token_hash=$3 FOR UPDATE', [candidate.id, candidate.project_id, tokenHash]);
      const at = now();
      if (!project || !row || row.email !== email || +new Date(row.expires_at) <= +at || row.status === 'revoked') fail('Invitation is unavailable.', 404);
      const inviter = await resolveActor(tx, row.created_by);
      if (projectAccessFailure(await readProjectPermissions(tx, project, inviter), 'manageMembers')) fail('Invitation is unavailable.', 404);
      if (row.status === 'accepted') {
        if (row.accepted_by !== req.user.id) fail('Invitation is unavailable.', 404);
        const current = await readProjectPermissions(tx, project, req.user);
        return { accepted: true, replayed: true, membershipRestored: false, membershipActive: current.read, projectId: project.id };
      }
      const existing = (await tx.query('SELECT role FROM project_members WHERE project_id=$1 AND user_id=$2', [project.id, req.user.id])).rows[0];
      if (project.owner_id === req.user.id || existing) fail('Existing project membership conflicts with this invitation.', 409);
      await tx.query('INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,$3)', [project.id, req.user.id, row.role]);
      await tx.query("UPDATE project_invitations SET status='accepted',accepted_by=$2,accepted_at=$3,version=version+1,updated_at=now() WHERE id=$1", [row.id, req.user.id, at.toISOString()]);
      return { accepted: true, replayed: false, projectId: project.id, role: row.role };
    }); res.json(result);
  }));
}
