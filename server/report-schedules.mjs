import { randomUUID } from 'node:crypto';
import { parseReportListQuery, ReportInputError, validateExpectedVersion, validateReportDraft } from './report-builder.mjs';
import { composeReport } from './report-composition.mjs';
import { projectAccessFailure, readProjectPermissions } from './project-access.mjs';

const DAY = 86400000;
const fail = (message, status = 400) => { throw new ReportInputError(message, status); };
const json = value => typeof value === 'string' ? JSON.parse(value) : value;
async function bounded(work) {
  const controller = new AbortController(); let timer;
  try {
    return await Promise.race([Promise.resolve().then(() => work(controller.signal)), new Promise((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new Error('Schedule operation deadline exceeded.')); }, 15000);
    })]);
  } finally { clearTimeout(timer); }
}
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(T00:00:00\.000Z)?$/.test(value)) fail('next must be a UTC date or midnight ISO timestamp.');
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value);
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== value.slice(0, 10) || parsed.getUTCFullYear() < 2000 || parsed.getUTCFullYear() > 9998) fail('Invalid schedule date.');
  return parsed;
}
const iso = value => value.toISOString();
/** Calendar arithmetic always uses the original anchor day, avoiding Feb -> Mar drift. */
export function nextScheduleDate(due, frequency, anchorDay = date(due).getUTCDate()) {
  const current = date(due);
  if (frequency === 'Weekly') return iso(new Date(+current + 7 * DAY));
  if (!['Monthly', 'Quarterly'].includes(frequency) || !Number.isInteger(anchorDay) || anchorDay < 1 || anchorDay > 31) fail('Invalid recurrence.');
  const month = current.getUTCMonth() + (frequency === 'Monthly' ? 1 : 3);
  const last = new Date(Date.UTC(current.getUTCFullYear(), month + 1, 0));
  return iso(new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(anchorDay, last.getUTCDate()))));
}
/** Weekly: prior seven days. Monthly/quarterly: prior completed calendar month/quarter. */
export function schedulePeriod(due, frequency) {
  const day = date(due); let from, end;
  if (frequency === 'Weekly') { end = new Date(+day - DAY); from = new Date(+day - 7 * DAY); }
  else if (frequency === 'Monthly') { from = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() - 1, 1)); end = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 0)); }
  else if (frequency === 'Quarterly') { const start = Math.floor(day.getUTCMonth() / 3) * 3; from = new Date(Date.UTC(day.getUTCFullYear(), start - 3, 1)); end = new Date(Date.UTC(day.getUTCFullYear(), start, 0)); }
  else fail('Invalid recurrence.');
  return { from: iso(from).slice(0, 10), to: iso(end).slice(0, 10) };
}
export function normalizeSchedule(input, { now = new Date() } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !['title', 'frequency', 'recipients', 'enabled', 'next', 'draft'].includes(key))) fail('Unsupported schedule fields.');
  if (typeof input.title !== 'string' || !input.title.trim() || input.title.length > 160) fail('Schedule title is required (at most 160 characters).');
  if (!['Weekly', 'Monthly', 'Quarterly'].includes(input.frequency)) fail('Invalid schedule frequency.');
  if (typeof input.enabled !== 'boolean') fail('enabled must be a boolean.');
  if (!Array.isArray(input.recipients) || input.recipients.length < 1 || input.recipients.length > 20 || !input.recipients.every(v => typeof v === 'string' && v.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v))) fail('Provide 1 to 20 valid email recipients.');
  const recipients = input.recipients.map(v => v.toLowerCase());
  if (new Set(recipients).size !== recipients.length) fail('Recipients must be unique.');
  const next = date(input.next);
  // Draft dates are validated but execution replaces them with the occurrence period.
  const draft = validateReportDraft(input.draft, { now });
  return { title: input.title.trim(), frequency: input.frequency, recipients, enabled: input.enabled, next: iso(next), draft };
}
const scheduleObject = row => ({ id: row.id, projectId: row.project_id, version: row.version, ...json(row.config), next: iso(new Date(row.next_at)), anchorDay: row.anchor_day, createdBy: row.created_by, createdAt: row.created_at, updatedAt: row.updated_at });
const runObject = row => ({ id: row.id, scheduleId: row.schedule_id, projectId: row.project_id, dueAt: row.due_at, scheduleVersion: row.schedule_version, state: row.state, attempts: row.attempts, error: row.error, document: row.document ? json(row.document) : null, createdAt: row.created_at, updatedAt: row.updated_at });

/** No timers. Transport is opt-in and receives a stable occurrence idempotency key. */
export async function mountReportSchedules({ app, db, requireAuth, access, operator, overview, clock = () => new Date(), deliveryTransport, resolveCreator }) {
  await db.exec(`CREATE TABLE IF NOT EXISTS report_schedules (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    version INT NOT NULL DEFAULT 1, config JSONB NOT NULL, next_at TIMESTAMPTZ NOT NULL,
    anchor_day INT NOT NULL, created_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS report_schedules_due ON report_schedules(next_at,id);
  CREATE TABLE IF NOT EXISTS report_schedule_runs (
    id TEXT PRIMARY KEY, schedule_id TEXT NOT NULL REFERENCES report_schedules(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, due_at TIMESTAMPTZ NOT NULL,
    schedule_version INT NOT NULL, erasure_generation INT NOT NULL, state TEXT NOT NULL,
    attempts INT NOT NULL DEFAULT 1, error TEXT, document JSONB, claim_token TEXT NOT NULL, lease_until TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(schedule_id,due_at)
  );
  ALTER TABLE report_schedule_runs ADD COLUMN IF NOT EXISTS claim_token TEXT NOT NULL DEFAULT 'legacy-claim';
  ALTER TABLE report_schedule_runs ADD COLUMN IF NOT EXISTS lease_until TIMESTAMPTZ NOT NULL DEFAULT now();`);
  async function locked(projectId, user, work) {
    return db.transaction(async tx => {
      const { rows: [project] } = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE', [projectId]);
      const denied = projectAccessFailure(await readProjectPermissions(tx, project, user), 'configure');
      if (denied) fail(denied.error, denied.status);
      return work(tx, project);
    });
  }
  const wrap = work => async (req, res) => { try { await work(req, res); } catch (error) { if (error instanceof ReportInputError) return res.status(error.status).json({ error: error.message }); throw error; } };
  const route = '/api/projects/:id/report-schedules';
  app.get(route, requireAuth, access, wrap(async (req, res) => {
    const q = parseReportListQuery(req.query);
    const { rows } = await db.query('SELECT * FROM report_schedules WHERE project_id=$1 ORDER BY created_at DESC,id DESC LIMIT $2 OFFSET $3', [req.params.id, q.limit, q.offset]);
    const { rows: [count] } = await db.query('SELECT count(*)::int AS total FROM report_schedules WHERE project_id=$1', [req.params.id]);
    res.json({ schedules: rows.map(scheduleObject), total: count.total, offset: q.offset, nextOffset: q.offset + rows.length < count.total ? q.offset + rows.length : null });
  }));
  app.post(route, requireAuth, access, wrap(async (req, res) => {
    const config = normalizeSchedule(req.body, { now: clock() });
    if (config.next.slice(0, 10) < iso(clock()).slice(0, 10)) fail('New schedule next date cannot be in the past.');
    const row = await locked(req.params.id, req.user, async tx => {
      const { rows: [count] } = await tx.query('SELECT count(*)::int AS total FROM report_schedules WHERE project_id=$1', [req.params.id]);
      if (Number(count.total) >= 50) fail('Project schedule limit reached.', 409);
      return (await tx.query('INSERT INTO report_schedules(id,project_id,config,next_at,anchor_day,created_by) VALUES($1,$2,$3::jsonb,$4,$5,$6) RETURNING *', [randomUUID(), req.params.id, JSON.stringify(config), config.next, date(config.next).getUTCDate(), req.user.id])).rows[0];
    });
    res.status(201).json({ schedule: scheduleObject(row) });
  }));
  app.get(`${route}/:scheduleId`, requireAuth, access, wrap(async (req, res) => {
    const { rows: [row] } = await db.query('SELECT * FROM report_schedules WHERE project_id=$1 AND id=$2', [req.params.id, req.params.scheduleId]);
    if (!row) fail('Schedule not found.', 404); res.json({ schedule: scheduleObject(row) });
  }));
  app.patch(`${route}/:scheduleId`, requireAuth, access, wrap(async (req, res) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) fail('Invalid schedule patch.');
    const { expectedVersion, ...patch } = req.body; validateExpectedVersion(expectedVersion);
    const row = await locked(req.params.id, req.user, async tx => {
      const { rows: [current] } = await tx.query('SELECT * FROM report_schedules WHERE project_id=$1 AND id=$2 FOR UPDATE', [req.params.id, req.params.scheduleId]);
      if (!current) fail('Schedule not found.', 404); if (current.version !== expectedVersion) fail('Schedule version conflict.', 409);
      const config = normalizeSchedule({ ...json(current.config), next: iso(new Date(current.next_at)), ...patch }, { now: clock() });
      const reset = Object.hasOwn(patch, 'next') || Object.hasOwn(patch, 'frequency');
      if ((reset || (config.enabled && !json(current.config).enabled)) && config.next.slice(0, 10) < iso(clock()).slice(0, 10)) fail('Rescheduled next date cannot be in the past.');
      return (await tx.query('UPDATE report_schedules SET config=$3::jsonb,next_at=$4,anchor_day=$5,version=version+1,updated_at=now() WHERE project_id=$1 AND id=$2 RETURNING *', [req.params.id, current.id, JSON.stringify(config), config.next, reset ? date(config.next).getUTCDate() : current.anchor_day])).rows[0];
    }); res.json({ schedule: scheduleObject(row) });
  }));
  app.delete(`${route}/:scheduleId`, requireAuth, access, wrap(async (req, res) => {
    if (!req.body || Object.keys(req.body).some(k => k !== 'expectedVersion')) fail('Use expectedVersion only.'); validateExpectedVersion(req.body.expectedVersion);
    await locked(req.params.id, req.user, async tx => {
      const { rows: [row] } = await tx.query('SELECT * FROM report_schedules WHERE project_id=$1 AND id=$2 FOR UPDATE', [req.params.id, req.params.scheduleId]);
      if (!row) fail('Schedule not found.', 404); if (row.version !== req.body.expectedVersion) fail('Schedule version conflict.', 409);
      await tx.query('DELETE FROM report_schedules WHERE id=$1', [row.id]);
    }); res.json({ deleted: true });
  }));
  app.get(`${route}/:scheduleId/runs`, requireAuth, access, wrap(async (req, res) => {
    const q = parseReportListQuery(req.query);
    const exists = (await db.query('SELECT id FROM report_schedules WHERE project_id=$1 AND id=$2', [req.params.id, req.params.scheduleId])).rows[0];
    if (!exists) fail('Schedule not found.', 404);
    const { rows } = await db.query('SELECT * FROM report_schedule_runs WHERE project_id=$1 AND schedule_id=$2 ORDER BY due_at DESC,id DESC LIMIT $3 OFFSET $4', [req.params.id, req.params.scheduleId, q.limit, q.offset]);
    res.json({ runs: rows.map(runObject), offset: q.offset });
  }));
  const generation = async (tx, id) => Number((await tx.query('SELECT count(*)::int AS count FROM project_erasure_receipts WHERE project_id=$1', [id])).rows[0].count);
  async function eligible(tx, project, row) {
    const creator = await resolveCreator(tx, row.created_by);
    return !projectAccessFailure(await readProjectPermissions(tx, project, creator), 'configure') && json(row.config).enabled;
  }
  async function claim(candidate, now, retry) {
    return db.transaction(async tx => {
      const { rows: [project] } = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE', [candidate.project_id]);
      const { rows: [row] } = await tx.query('SELECT * FROM report_schedules WHERE id=$1 FOR UPDATE', [candidate.schedule_id || candidate.id]);
      if (!row) return null;
      const canRun = await eligible(tx, project, row);
      const epoch = await generation(tx, row.project_id);
      if (candidate.schedule_id) {
        const { rows: [run] } = await tx.query('SELECT * FROM report_schedule_runs WHERE id=$1 FOR UPDATE', [candidate.id]);
        if (!run) return null;
        const stale = +new Date(run.lease_until) <= +now;
        if (run.state === 'dispatching' && stale) {
          await tx.query("UPDATE report_schedule_runs SET state='delivery-unknown',error='Dispatch lease expired; delivery outcome unknown.',updated_at=now() WHERE id=$1", [run.id]); return null;
        }
        const allowed = retry ? ['generation-failed', 'delivery-failed', 'delivery-unconfigured'].includes(run.state) : run.state === 'running' && stale;
        if (!canRun || !allowed || run.attempts >= 3 || run.schedule_version !== row.version || run.erasure_generation !== epoch) {
          if (!retry && run.state === 'running' && stale) await tx.query("UPDATE report_schedule_runs SET state='cancelled',document=NULL,error='Expired claim no longer eligible or attempt limit reached.',updated_at=now() WHERE id=$1", [run.id]);
          return null;
        }
        const { rows: [claimed] } = await tx.query("UPDATE report_schedule_runs SET state='running',claim_token=$2,lease_until=$3,attempts=attempts+1,error=NULL,updated_at=now() WHERE id=$1 RETURNING *", [run.id, randomUUID(), iso(new Date(+now + 60000))]);
        return { project, schedule: row, run: claimed };
      }
      if (!canRun || +new Date(row.next_at) > +now) return null;
      const due = iso(new Date(row.next_at)), id = randomUUID();
      const { rows: [run] } = await tx.query("INSERT INTO report_schedule_runs(id,schedule_id,project_id,due_at,schedule_version,erasure_generation,state,claim_token,lease_until) VALUES($1,$2,$3,$4,$5,$6,'running',$7,$8) ON CONFLICT(schedule_id,due_at) DO NOTHING RETURNING *", [id, row.id, row.project_id, due, row.version, epoch, randomUUID(), iso(new Date(+now + 60000))]);
      await tx.query('UPDATE report_schedules SET next_at=$2,updated_at=now() WHERE id=$1', [row.id, nextScheduleDate(due, json(row.config).frequency, row.anchor_day)]);
      if (!run) return null;
      return { project, schedule: row, run };
    });
  }
  async function execute(context, now) {
    const { schedule, run, project } = context; const config = json(schedule.config);
    let document = run.document ? json(run.document) : null, generationFailed = false;
    try {
      if (!document) {
        const draft = { ...config.draft, ...schedulePeriod(iso(new Date(run.due_at)), config.frequency) };
        document = await bounded(signal => composeReport({ project, draft, overviewProvider: overview, clock: () => now, signal }));
      }
    } catch { generationFailed = true; }
    const fenced = await db.transaction(async tx => {
      const { rows: [currentProject] } = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE', [project.id]);
      const { rows: [current] } = await tx.query('SELECT * FROM report_schedules WHERE id=$1 FOR UPDATE', [schedule.id]);
      const { rows: [currentRun] } = await tx.query('SELECT * FROM report_schedule_runs WHERE id=$1 FOR UPDATE', [run.id]);
      if (!currentRun) return { id: run.id, state: 'cancelled', reason: 'erased-or-deleted' };
      if (currentRun.claim_token !== run.claim_token || currentRun.state !== 'running') return { id: run.id, state: 'cancelled', reason: 'claim-superseded' };
      let state, error = null;
      if (!current || current.version !== schedule.version || !await eligible(tx, currentProject, current) || await generation(tx, project.id) !== run.erasure_generation) { state = 'cancelled'; document = null; error = 'Schedule changed, disabled, access revoked or analytics erased.'; }
      else if (generationFailed) { state = 'generation-failed'; error = 'Source query or report composition failed.'; }
      else if (!deliveryTransport) { state = 'delivery-unconfigured'; error = 'No delivery transport configured; no message was sent.'; }
      else state = 'dispatching';
      const { rows: [saved] } = await tx.query('UPDATE report_schedule_runs SET state=$2,error=$3,document=$4::jsonb,lease_until=$5,updated_at=now() WHERE id=$1 RETURNING *', [run.id, state, error, document ? JSON.stringify(document) : null, iso(new Date(+new Date(clock()) + 60000))]);
      return runObject(saved);
    });
    if (fenced.state !== 'dispatching') return fenced;
    let state, error = null;
    try {
      const result = await bounded(signal => deliveryTransport({ document, recipients: [...config.recipients], signal, idempotencyKey: `curve-report-schedule:${schedule.id}:${iso(new Date(run.due_at))}` }));
      if (result?.state === 'sent') state = 'sent';
      else if (result?.state === 'not-sent') { state = 'delivery-failed'; error = 'Transport confirmed no message sent.'; }
      else { state = 'delivery-unknown'; error = 'Transport did not confirm delivery; automatic retry prohibited.'; }
    } catch { state = 'delivery-unknown'; error = 'Transport failed with unknown delivery outcome; automatic retry prohibited.'; }
    const { rows: [saved] } = await db.query("UPDATE report_schedule_runs SET state=$2,error=$3,updated_at=now() WHERE id=$1 AND claim_token=$4 AND state='dispatching' RETURNING *", [run.id, state, error, run.claim_token]);
    return saved ? runObject(saved) : { id: run.id, state: 'cancelled', reason: 'erased-deleted-or-claim-superseded', deliveryOutcome: state };
  }
  async function runDue(options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options) || Object.keys(options).some(k => !['limit', 'retryRunId'].includes(k))) fail('Use limit and optional retryRunId only.');
    const { limit = 10, retryRunId } = options;
    if (!Number.isInteger(limit) || limit < 1 || limit > 25) fail('Runner limit must be between 1 and 25.');
    if (retryRunId !== undefined && (typeof retryRunId !== 'string' || !/^[a-f0-9-]{36}$/.test(retryRunId))) fail('Invalid retry run ID.');
    const now = new Date(clock());
    let rows;
    if (retryRunId) rows = (await db.query('SELECT * FROM report_schedule_runs WHERE id=$1', [retryRunId])).rows;
    else {
      rows = (await db.query("SELECT * FROM report_schedule_runs WHERE state IN ('running','dispatching') AND lease_until<=$1 ORDER BY lease_until ASC,id ASC LIMIT $2", [iso(now), limit])).rows;
      if (rows.length < limit) rows.push(...(await db.query("SELECT * FROM report_schedules WHERE next_at<=$1 AND config->>'enabled'='true' ORDER BY next_at ASC,id ASC LIMIT $2", [iso(now), limit - rows.length])).rows);
    }
    const runs = [];
    for (const row of rows) { const context = await claim(row, now, Boolean(retryRunId)); if (context) runs.push(await execute(context, now)); }
    return { runs, processed: runs.length, transportConfigured: Boolean(deliveryTransport) };
  }
  app.post('/api/report-schedules/run-due', requireAuth, operator, wrap(async (req, res) => res.json(await runDue(req.body))));
  return { runDue };
}
