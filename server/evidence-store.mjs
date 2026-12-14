import { randomUUID, createHash } from 'node:crypto';
import express from 'express';
import { readProjectPermissions, projectAccessFailure } from './project-access.mjs';

const MAX_BYTES = 10 * 1024 * 1024;
const PROJECT_BYTES = 100 * 1024 * 1024;
const COLUMNS = 'id,project_id,version,metadata,sha256,size,created_by,created_at,updated_at';
const SHARE_COLUMNS = 'id,project_id,evidence_item_id,created_by,created_at,expires_at,revoked_at';
const TYPES = ['Report', 'Integration', 'Verification', 'Activity', 'Data export'];
const SOURCES = ['Web + API', 'Web analytics', 'API analytics', 'System'];
const hash = value => createHash('sha256').update(value).digest('hex');
const parse = value => typeof value === 'string' ? JSON.parse(value) : value;
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const itemObject = row => ({
  id: row.id, projectId: row.project_id, version: row.version, ...parse(row.metadata),
  sha256: row.sha256, size: Number(row.size), createdBy: row.created_by,
  createdAt: row.created_at, updatedAt: row.updated_at, trust: 'user-supplied', confidence: null,
});
const shareObject = row => ({
  id: row.id, projectId: row.project_id, evidenceItemId: row.evidence_item_id,
  createdBy: row.created_by, createdAt: row.created_at, expiresAt: row.expires_at,
  revokedAt: row.revoked_at ?? null,
});
const wrap = handler => async (req, res, next) => {
  try { await handler(req, res, next); }
  catch (error) {
    if (Number.isInteger(error?.status) && error.status >= 400 && error.status < 500) return res.status(error.status).json({ error: error.message });
    throw error;
  }
};
function integerQuery(value, fallback, min, max) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) fail('Invalid pagination.');
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) fail('Invalid pagination.');
  return number;
}
function utcDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('Use UTC calendar dates for from/to.');
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value) fail('Invalid UTC calendar date.');
  return date;
}
function listQuery(input, { paginationOnly = false } = {}) {
  const keys = paginationOnly ? ['limit', 'offset'] : ['limit', 'offset', 'type', 'source', 'search', 'sort', 'from', 'to'];
  if (!object(input) || Object.keys(input).some(key => !keys.includes(key)) || Object.values(input).some(value => typeof value !== 'string')) fail('Unsupported list filter.');
  const result = { limit: integerQuery(input.limit, 50, 1, 50), offset: integerQuery(input.offset, 0, 0, 100000) };
  if (paginationOnly) return result;
  if (input.type !== undefined && !TYPES.includes(input.type)) fail('Invalid type filter.');
  if (input.source !== undefined && !SOURCES.includes(input.source)) fail('Invalid source filter.');
  if (input.search !== undefined && (input.search.length > 120 || !input.search.isWellFormed() || /[\u0000-\u001f\u007f]/.test(input.search))) fail('Invalid search filter.');
  if (input.sort !== undefined && !['newest', 'oldest', 'name'].includes(input.sort)) fail('Invalid sort.');
  const from = input.from === undefined ? undefined : utcDay(input.from);
  const to = input.to === undefined ? undefined : utcDay(input.to);
  if (from && to && +from > +to) fail('from must not be after to.');
  return { ...result, type: input.type, source: input.source, search: input.search, sort: input.sort ?? 'newest', from, to };
}
function mutationBody(body, { patch = false } = {}) {
  const keys = patch ? ['expectedVersion', 'title', 'notes'] : ['expectedVersion'];
  if (!object(body) || Object.keys(body).some(key => !keys.includes(key)) || !Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 1) fail('Use a positive integer expectedVersion and supported fields only.');
  if (patch && !Object.hasOwn(body, 'title') && !Object.hasOwn(body, 'notes')) fail('Provide title or notes to update.');
  return body;
}
const encodedFilename = filename => encodeURIComponent(filename).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

export async function mountEvidenceStore({ app, db, requireAuth, access, validateArtifactMetadata, decodeArtifactMetadataHeader, validateArtifactContent, inspectArtifact, createShareToken, validateShareRequest, validateShareToken }) {
  await db.exec(`CREATE TABLE IF NOT EXISTS evidence_items (
    id TEXT PRIMARY KEY,project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    version INT NOT NULL DEFAULT 1,metadata JSONB NOT NULL,content BYTEA NOT NULL,
    sha256 TEXT NOT NULL,size BIGINT NOT NULL,created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS evidence_items_project_created ON evidence_items(project_id,created_at DESC,id DESC);
  CREATE TABLE IF NOT EXISTS evidence_item_shares (
    id TEXT PRIMARY KEY,project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    evidence_item_id TEXT NOT NULL REFERENCES evidence_items(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),expires_at TIMESTAMPTZ NOT NULL,revoked_at TIMESTAMPTZ
  );`);

  const route = '/api/projects/:id/evidence-items';
  const erasureGeneration = async (tx, projectId) => Number((await tx.query('SELECT count(*)::int AS count FROM project_erasure_receipts WHERE project_id=$1', [projectId])).rows[0].count);
  async function configure(req, work) {
    return db.transaction(async tx => {
      const { rows: [project] } = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE', [req.params.id]);
      const denied = projectAccessFailure(await readProjectPermissions(tx, project, req.user), 'configure');
      if (denied) fail(denied.error, denied.status);
      return work(tx, project);
    });
  }
  async function itemFor(req, { content = false, tx = db, lock = false } = {}) {
    const columns = content ? `${COLUMNS},content` : COLUMNS;
    const { rows: [row] } = await tx.query(`SELECT ${columns} FROM evidence_items WHERE project_id=$1 AND id=$2${lock ? ' FOR UPDATE' : ''}`, [req.params.id, req.params.itemId]);
    if (!row) fail('Evidence item not found', 404);
    return row;
  }
  function sendContent(res, row) {
    const metadata = parse(row.metadata), bytes = Buffer.from(row.content);
    const inspection = inspectArtifact(bytes, { sha256: row.sha256, size: Number(row.size), filename: metadata.filename, mime: metadata.mime });
    if (inspection.storageIntegrity !== 'match') fail('Evidence integrity check failed.', 409);
    res.set({ 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodedFilename(metadata.filename)}`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    res.send(bytes);
  }

  // Capture authorization and erasure generation before reading the raw request body.
  const beginUpload = wrap(async (req, res, next) => {
    if (!req.is('application/octet-stream')) fail('Upload requires application/octet-stream.', 415);
    req.evidenceMetadata = decodeArtifactMetadataHeader(req.headers['x-curve-evidence-metadata']);
    req.evidenceErasureGeneration = await configure(req, (tx, project) => erasureGeneration(tx, project.id));
    next();
  });
  app.post(route, requireAuth, access, beginUpload, express.raw({ type: 'application/octet-stream', limit: MAX_BYTES }), wrap(async (req, res) => {
    const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const metadata = req.evidenceMetadata, validated = validateArtifactContent(bytes, metadata);
    const row = await configure(req, async (tx, project) => {
      if (await erasureGeneration(tx, project.id) !== req.evidenceErasureGeneration) fail('Project analytics were erased while the upload was received.', 409);
      const { rows: [usage] } = await tx.query('SELECT COALESCE(sum(size),0)::bigint AS total,count(*)::int AS count FROM evidence_items WHERE project_id=$1', [project.id]);
      if (Number(usage.total) + bytes.length > PROJECT_BYTES || Number(usage.count) >= 1000) fail('Project evidence storage limit exceeded.', 413);
      return (await tx.query(`INSERT INTO evidence_items(id,project_id,metadata,content,sha256,size,created_by) VALUES($1,$2,$3::jsonb,$4,$5,$6,$7) RETURNING ${COLUMNS}`, [randomUUID(), project.id, JSON.stringify(metadata), bytes, validated.sha256, validated.size, req.user.id])).rows[0];
    });
    res.status(201).json({ item: itemObject(row) });
  }));

  app.get(route, requireAuth, access, wrap(async (req, res) => {
    const q = listQuery(req.query), where = ['project_id=$1'], params = [req.params.id];
    const condition = (sql, value) => { params.push(value); where.push(sql.replace('?', `$${params.length}`)); };
    if (q.type !== undefined) condition("metadata->>'type'=?", q.type);
    if (q.source !== undefined) condition("metadata->>'source'=?", q.source);
    // POSITION treats %, _ and backslash literally, unlike SQL LIKE patterns.
    if (q.search !== undefined) condition("POSITION(lower(?) IN lower(metadata->>'title'))>0", q.search);
    if (q.from) condition('created_at>=?', q.from.toISOString());
    if (q.to) condition('created_at<?', new Date(+q.to + 86400000).toISOString());
    const clause = where.join(' AND ');
    const order = q.sort === 'name' ? "metadata->>'title' ASC,id ASC" : q.sort === 'oldest' ? 'created_at ASC,id ASC' : 'created_at DESC,id DESC';
    const { rows: [count] } = await db.query(`SELECT count(*)::int AS total FROM evidence_items WHERE ${clause}`, params);
    const pagination = [...params, q.limit, q.offset];
    const { rows } = await db.query(`SELECT ${COLUMNS} FROM evidence_items WHERE ${clause} ORDER BY ${order} LIMIT $${pagination.length - 1} OFFSET $${pagination.length}`, pagination);
    const total = Number(count.total);
    res.json({ projectId: req.params.id, total, offset: q.offset, nextOffset: q.offset + rows.length < total ? q.offset + rows.length : null, items: rows.map(itemObject) });
  }));
  app.get(`${route}/:itemId`, requireAuth, access, wrap(async (req, res) => res.json({ item: itemObject(await itemFor(req)) })));
  app.get(`${route}/:itemId/content`, requireAuth, access, wrap(async (req, res) => sendContent(res, await itemFor(req, { content: true }))));
  app.post(`${route}/:itemId/verify`, requireAuth, access, wrap(async (req, res) => {
    const row = await itemFor(req, { content: true }), metadata = parse(row.metadata);
    res.json({ inspection: inspectArtifact(Buffer.from(row.content), { sha256: row.sha256, size: Number(row.size), filename: metadata.filename, mime: metadata.mime }) });
  }));
  app.patch(`${route}/:itemId`, requireAuth, access, wrap(async (req, res) => {
    const body = mutationBody(req.body, { patch: true });
    const row = await configure(req, async tx => {
      const current = await itemFor(req, { tx, lock: true });
      if (current.version !== body.expectedVersion) fail('Evidence item version conflict.', 409);
      const metadata = validateArtifactMetadata({ ...parse(current.metadata), ...(Object.hasOwn(body, 'title') ? { title: body.title } : {}), ...(Object.hasOwn(body, 'notes') ? { notes: body.notes } : {}) });
      return (await tx.query(`UPDATE evidence_items SET metadata=$1::jsonb,version=version+1,updated_at=now() WHERE id=$2 AND project_id=$3 RETURNING ${COLUMNS}`, [JSON.stringify(metadata), current.id, req.params.id])).rows[0];
    });
    res.json({ item: itemObject(row) });
  }));
  app.delete(`${route}/:itemId`, requireAuth, access, wrap(async (req, res) => {
    const body = mutationBody(req.body);
    await configure(req, async tx => {
      const row = await itemFor(req, { tx, lock: true });
      if (row.version !== body.expectedVersion) fail('Evidence item version conflict.', 409);
      await tx.query('DELETE FROM evidence_items WHERE id=$1 AND project_id=$2', [row.id, req.params.id]);
    });
    res.json({ deleted: true });
  }));

  app.post(`${route}/:itemId/shares`, requireAuth, access, wrap(async (req, res) => {
    const input = validateShareRequest(req.body);
    const result = await configure(req, async tx => {
      const item = await itemFor(req, { tx });
      const token = createShareToken({ expiresInHours: input.expiresInHours });
      const { rows: [share] } = await tx.query(`INSERT INTO evidence_item_shares(id,project_id,evidence_item_id,token_hash,created_by,expires_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING ${SHARE_COLUMNS}`, [randomUUID(), req.params.id, item.id, token.hash, req.user.id, token.expiresAt]);
      return { share: shareObject(share), token: token.token };
    });
    // The raw credential is returned once on explicit creation, never in metadata.
    res.status(201).json(result);
  }));
  app.get(`${route}/:itemId/shares`, requireAuth, access, wrap(async (req, res) => {
    const q = listQuery(req.query, { paginationOnly: true }); await itemFor(req);
    const params = [req.params.id, req.params.itemId];
    const { rows: [count] } = await db.query('SELECT count(*)::int AS total FROM evidence_item_shares WHERE project_id=$1 AND evidence_item_id=$2', params);
    const { rows } = await db.query(`SELECT ${SHARE_COLUMNS} FROM evidence_item_shares WHERE project_id=$1 AND evidence_item_id=$2 ORDER BY created_at DESC,id DESC LIMIT $3 OFFSET $4`, [...params, q.limit, q.offset]);
    const total = Number(count.total);
    res.json({ shares: rows.map(shareObject), total, offset: q.offset, nextOffset: q.offset + rows.length < total ? q.offset + rows.length : null });
  }));
  app.delete(`${route}/:itemId/shares/:shareId`, requireAuth, access, wrap(async (req, res) => {
    await configure(req, async tx => {
      await itemFor(req, { tx });
      const { rows: [share] } = await tx.query('UPDATE evidence_item_shares SET revoked_at=COALESCE(revoked_at,now()) WHERE id=$1 AND project_id=$2 AND evidence_item_id=$3 RETURNING id', [req.params.shareId, req.params.id, req.params.itemId]);
      if (!share) fail('Share not found', 404);
    });
    res.json({ revoked: true });
  }));
  app.get('/api/shared-evidence/:token', wrap(async (req, res) => {
    let token;
    try { token = validateShareToken(req.params.token); }
    catch (error) { if (error?.status === 400) fail('Shared evidence not found', 404); throw error; }
    const { rows: [row] } = await db.query(`SELECT item.* FROM evidence_item_shares share
      JOIN evidence_items item ON item.id=share.evidence_item_id AND item.project_id=share.project_id
      WHERE share.token_hash=$1 AND share.revoked_at IS NULL AND share.expires_at>now()`, [hash(token)]);
    if (!row) fail('Shared evidence not found', 404);
    sendContent(res, row);
  }));

  return {
    erase: async (tx, projectId) => {
      // Child share credentials disappear via ON DELETE CASCADE; count actual artifacts.
      const result = await tx.query('DELETE FROM evidence_items WHERE project_id=$1 RETURNING id', [projectId]);
      return { evidenceArtifacts: result.rows.length };
    },
  };
}
