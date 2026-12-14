import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { parseReportListQuery, ReportInputError, validateReportDraft } from './report-builder.mjs';
import { exportReportSnapshot, ReportExportError, validateReportDocument } from './report-export.mjs';
import { projectAccessFailure, readProjectPermissions } from './project-access.mjs';

// The digest is public. Bind a preview to its issuer before accepting it back as evidence.
export function mountReportStudio({ app, db, requireAuth, access, projectNotifications }) {
  const key = randomBytes(32);
  const base = '/api/projects/:id/report-library';
  const generation = async (database, id) => Number((await database.query(
    'SELECT count(*)::int AS count FROM project_erasure_receipts WHERE project_id=$1', [id]
  )).rows[0].count);
  const seal = (req, document, revision) => createHmac('sha256', key)
    .update(JSON.stringify([req.project.id, req.user.id, revision, document.digest])).digest('hex');
  const wrap = handler => async (req, res) => {
    try { await handler(req, res); }
    catch (error) {
      if (error instanceof ReportInputError || error instanceof ReportExportError)
        return res.status(error.status).json({ error: error.message });
      throw error;
    }
  };

  // Order by generation, independent of edits to the report's draft.
  app.get(base, requireAuth, access, wrap(async (req, res) => {
    const { limit, offset } = parseReportListQuery(req.query);
    const revision = await generation(db, req.project.id);
    const { rows } = await db.query(`
      SELECT id, document, origin FROM (
        SELECT id, document, 'manual' AS origin FROM report_snapshots WHERE project_id=$1
        UNION ALL
        SELECT id, document, 'scheduled' AS origin FROM report_schedule_runs
          WHERE project_id=$1 AND document IS NOT NULL
      ) AS library ORDER BY (document->>'generatedAt')::timestamptz DESC,id DESC LIMIT $2 OFFSET $3`,
      [req.project.id, limit + 1, offset]);
    res.json({
      reports: rows.slice(0, limit).map(({id,document,origin}) => ({
        id, document, origin, proof:seal(req, document, revision)
      })),
      nextOffset: rows.length > limit ? offset + limit : null
    });
  }));

  const verify = (req, revision) => {
    const { document, proof } = req.body ?? {};
    validateReportDocument(document);
    if (document.project?.id !== req.project.id || typeof proof !== 'string' ||
        !/^[a-f0-9]{64}$/.test(proof) ||
        !timingSafeEqual(Buffer.from(proof), Buffer.from(seal(req, document, revision)))) {
      throw new ReportInputError('This report is out of date. Reopen the saved report or generate a new preview.', 409);
    }
    return document;
  };

  app.post(base + '/save', requireAuth, access, wrap(async (req, res) => {
    const result = await db.transaction(async tx => {
      const { rows:[project] } = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.project.id]);
      const denied = projectAccessFailure(await readProjectPermissions(tx,project,req.user),'configure');
      if (denied) return { denied };
      const document = verify(req, await generation(tx, project.id));
      const { sources, ...input } = document.draft;
      const draft = validateReportDraft(input);
      const reportId = randomUUID(), id = randomUUID();
      await tx.query('INSERT INTO report_drafts(id,project_id,draft,created_by) VALUES($1,$2,$3::jsonb,$4)',
        [reportId,project.id,JSON.stringify(draft),req.user.id]);
      await tx.query('INSERT INTO report_snapshots(id,project_id,report_id,report_version,document,generated_by) VALUES($1,$2,$3,1,$4::jsonb,$5)',
        [id,project.id,reportId,JSON.stringify(document),req.user.id]);
      await projectNotifications.publish(tx,{type:'report-ready',projectId:project.id,reportId,snapshotId:id});
      return { id, reportId, digest:document.digest };
    });
    if (result.denied) return res.status(result.denied.status).json({error:result.denied.error});
    res.status(201).json(result);
  }));

  app.post(base + '/export', requireAuth, access, wrap(async (req, res) => {
    const document = verify(req, await generation(db,req.project.id));
    const format = req.query.format ?? 'json';
    const file = exportReportSnapshot(document,format);
    res.attachment('curve-report-' + document.digest.slice(0,12) + '.' + format).type(file.contentType).send(file.body);
  }));

  return { generation, seal };
}
