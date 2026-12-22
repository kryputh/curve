import { mountReportStudio } from './report-studio.mjs';
import express from 'express';
import { ApiEndpointQueryError, buildApiEndpoints, parseEndpointQuery } from './api-endpoints.mjs';
import { ApiServiceQueryError, apiServiceFilter, apiServiceKey, buildApiServices, filterApiServices, parseApiService, UNATTRIBUTED_SERVICE } from './api-services.mjs';
import { readProjectPermissions, projectAccessFailure, ProjectAccessError, validateMemberId, validateMembership } from './project-access.mjs';
import { initializeAccounts, mountAccounts } from './accounts.mjs';
import { browserOrigin } from './firebase-accounts.mjs';
import { openDatabase } from './database.mjs';
import { InstrumentConflict, ReplayConflict, storeMetrics } from './ingestion.mjs';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { parseOtlp } from './core.mjs';
import { buildApiMetrics } from './api-metrics.mjs';
import { buildEvidenceReport, buildMetricsCsv } from './evidence-report.mjs';
import { ProjectConfigurationError, buildProjectUpdate, validateProjectConfiguration } from './project-configuration.mjs';
import { buildCollectionHealth } from './collection-health.mjs';
import { ComparisonQueryError, comparisonSql, ecosystemQuery } from './comparison-query.mjs';
import { assertEcosystemProjectLimit, buildEcosystemMetrics, compareProjectMetrics, ECOSYSTEM_PROJECT_LIMIT } from './ecosystem-metrics.mjs';
import { createProjectCredential } from './project-credentials.mjs';
import { approveEnrollment, EnrollmentDecisionError, initialEnrollment } from './project-enrollment.mjs';
import { applyMeasurementAvailability } from './measurement-results.mjs';
import { CollectionPausedError, getCollectionPreferences, PRIVACY_SAFEGUARDS, PrivacyConfigurationError, validatePrivacyPatch } from './project-privacy.mjs';
import { initializeRollups, pruneProjectRawMetrics, readDailyApi } from './rollups.mjs';
import { fetchUmami, fetchUmamiPages, fetchUmamiTechnology, fetchUmamiLive, provisionUmami, removeManagedUmami, umamiConfigured } from './umami.mjs';
import { createConfiguredUmamiAudienceSource } from './umami-audience-source.mjs';
import { buildWebAudience, parseWebAudienceQuery, unavailableWebAudience } from './web-audience.mjs';
import { createConfiguredWebBehaviourSource } from './web-behaviour-source.mjs';
import { buildWebBehaviour, parseWebBehaviourQuery, unavailableWebBehaviour } from './web-behaviour.mjs';
import { createConfiguredWebPagePerformanceSource } from './web-page-performance-source.mjs';
import { buildWebPagePerformance } from './web-page-performance.mjs';
import { parseWebPageQuery, unavailableWebPages, WebPageQueryError } from './web-pages.mjs';
import { buildEndpointHistory, ENDPOINT_HISTORY_LIMIT, EndpointHistoryQueryError, parseEndpointHistoryQuery } from './endpoint-history.mjs';
import { parseWebTechnologyQuery, unavailableWebTechnology, WebTechnologyQueryError } from './web-technology.mjs';
import { buildWebLive, parseWebLiveQuery, WebLiveQueryError } from './web-live.mjs';
import { parseOtlpHttp, sendOtlpMetricsResponse } from './otlp-http.mjs';
import { mountTracker, trackerSnippet } from './tracker.mjs';
import { mountWebGate } from './web-gate.mjs';
import { initializeWebRollups, readDailyWeb } from './web-rollups.mjs';
import { reportingPeriod, ReportingPeriodError } from './reporting-period.mjs';
import { buildMetricGrowth, GrowthQueryError, growthPeriods } from './metric-growth.mjs';
import { buildErasurePlan, ErasureProviderError, ErasureRequestError, parseErasureQueueQuery, sanitizeErasureReceipt, validateErasureRequest, validateExternalConfirmation } from './project-erasure.mjs';
import { parseReportListQuery, ReportInputError, validateExpectedVersion, validateReportDraft, validateReportDraftPatch } from './report-builder.mjs';
import { exportReportSnapshot, ReportExportError, validateReportDocument } from './report-export.mjs';
import { createShareToken, ReportShareError, sanitizeShare, validateShareRequest, validateShareToken } from './report-sharing.mjs';
import { mountReportSchedules } from './report-schedules.mjs';
import { mountEvidenceStore } from './evidence-store.mjs';
import { mountProjectInvitations } from './project-invitations.mjs';
import { mountProjectReadKeys, projectReadBearerContext } from './project-read-keys.mjs';
import { mountProjectNotifications } from './project-notifications.mjs';
import { mountStellarActivity } from './stellar-activity.mjs';
import { initializeWorkspaceSettings, mountWorkspaceSettings } from './workspace-settings.mjs';
import { mountProviderIntegrations } from './provider-integrations.mjs';
import { composeReport } from './report-composition.mjs';
import { decodeArtifactMetadataHeader, inspectArtifact, validateArtifactContent, validateArtifactMetadata } from './evidence-artifact.mjs';

const hash=s=>createHash('sha256').update(s).digest('hex');
const method={version:'curve-0.2',notes:['Web metrics originate from Umami frontend instrumentation; API metrics originate from authenticated tenant OTLP delta exports.','Synthetic demo fixtures are never mixed into newly enrolled projects.','Latency percentiles are histogram bucket upper-bound estimates. Null means an unbounded bucket or insufficient compatible histogram data; no finite percentile is claimed.','API counts use UTC daily rollups; raw diagnostics follow the project retention policy (eight days by default) and the known available-history floor.','API errors include HTTP 4xx and 5xx. Unique visitors are Umami estimates, not verified people.','Observed-day coverage counts days with positive Umami page views or API requests; it does not prove collection completeness. Live Umami last-event time is unknown. Zero values with not-configured/unavailable source state mean missing data, not measured zero usage.','A digest verifies report integrity, not genuine traffic or independent attestation.']};
const cleanProject=row=>{const {key_hash,owner_id,...p}=row;return {id:p.id,name:p.name,domain:p.domain,network:p.network,isDemo:p.is_demo,createdAt:p.created_at,umamiWebsiteId:p.umami_website_id,enrollment:p.enrollment};};

export async function createApp({dataDir='memory://',databaseUrl,mode=databaseUrl?'service':'local-demo',seed=mode==='local-demo'||mode==='layout',publicOrigin,enrollmentMode='open',frontendDevOrigin,reportScheduleClock,reportScheduleOverview,reportScheduleDelivery,invitationIdentity,invitationDelivery,invitationClock,stellarHorizonOrigins,stellarHorizonTimeoutMs,providerEncryptionKey=process.env.CURVE_PROVIDER_ENCRYPTION_KEY,providerTestOrigins,providerTimeoutMs,umamiAudienceSource,webBehaviourSource,webPagePerformanceSource}={}) {
  const service = mode === 'service';
  const layout = mode === 'layout';
  const development = mode === 'development' || layout;
  if (!['development','service','local-demo','layout'].includes(mode)) throw new Error('Invalid application mode.');
  if (mode === 'development' && (publicOrigin || seed)) throw new Error('Development mode requires a local origin and no seeded data.');
  if (layout && (databaseUrl || publicOrigin || dataDir !== 'memory://')) throw new Error('Layout preview requires an isolated in-memory database.');
  if (!['open','approval'].includes(enrollmentMode)) throw new Error('Invalid enrollment mode.');

  const origin = publicOrigin ? new URL(publicOrigin) : null;
  if (origin && (origin.origin !== publicOrigin || origin.protocol !== 'https:')) throw new Error('CURVE_PUBLIC_ORIGIN must be an HTTPS origin.');
  if (service && !databaseUrl && seed) throw new Error('Service mode cannot seed demo data.');
  const db = await openDatabase({dataDir,databaseUrl});
  // Layout and demo modes never inherit a real Umami source. Tests may inject
  // the same read-only adapter with a temporary executor.
  const audienceSource = layout ? null : (umamiAudienceSource === undefined ? createConfiguredUmamiAudienceSource() : umamiAudienceSource);
  const ownsAudienceSource = !layout && umamiAudienceSource === undefined && Boolean(audienceSource);
  const behaviourSource = layout || mode === 'local-demo' ? null : (webBehaviourSource === undefined ? createConfiguredWebBehaviourSource() : webBehaviourSource);
  const ownsBehaviourSource = webBehaviourSource === undefined && Boolean(behaviourSource);
  const pagePerformanceSource = layout || mode === 'local-demo' ? null : (webPagePerformanceSource === undefined ? (service ? createConfiguredWebPagePerformanceSource() : null) : webPagePerformanceSource);
  const ownsPagePerformanceSource = webPagePerformanceSource === undefined && Boolean(pagePerformanceSource);
  await db.exec(`CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY,name TEXT NOT NULL,domain TEXT NOT NULL,network TEXT NOT NULL,is_demo BOOLEAN NOT NULL DEFAULT false,owner_id TEXT NOT NULL,key_hash TEXT,umami_website_id TEXT,created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY,project_id TEXT NOT NULL REFERENCES projects(id),ts TIMESTAMPTZ NOT NULL,data JSONB NOT NULL);
    CREATE INDEX IF NOT EXISTS records_project_ts ON records(project_id,ts);
    CREATE TABLE IF NOT EXISTS quality (project_id TEXT PRIMARY KEY REFERENCES projects(id),duplicates BIGINT NOT NULL DEFAULT 0,rejected BIGINT NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS project_members (project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,user_id TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('viewer','editor','admin')),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),PRIMARY KEY(project_id,user_id));
    ALTER TABLE project_members DROP CONSTRAINT IF EXISTS project_members_role_check;
    ALTER TABLE project_members ADD CONSTRAINT project_members_role_check CHECK(role IN ('viewer','editor','admin'));
    CREATE TABLE IF NOT EXISTS read_keys (id TEXT PRIMARY KEY,key_hash TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),revoked BOOLEAN NOT NULL DEFAULT false);`);
  const { rows: duplicateUmamiSites } = await db.query(`
    SELECT lower(umami_website_id) AS website_id, count(*)::int AS copies
    FROM projects
    WHERE umami_website_id IS NOT NULL
    GROUP BY lower(umami_website_id)
    HAVING count(*) > 1
    LIMIT 1
  `);
  if (duplicateUmamiSites.length) { await db.close(); throw new Error('Cannot initialize project schema: duplicate Umami website bindings require deliberate resolution before the unique binding index can be created. Existing rows were not changed.'); }
  await db.exec('CREATE UNIQUE INDEX IF NOT EXISTS projects_umami_website_id_unique ON projects(lower(umami_website_id)) WHERE umami_website_id IS NOT NULL;');
  await db.exec(`
    CREATE TABLE IF NOT EXISTS instruments (
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      service TEXT NOT NULL, path TEXT NOT NULL, status INT NOT NULL, metric TEXT NOT NULL,
      PRIMARY KEY(project_id,service,path,status)
    );
    INSERT INTO instruments(project_id,service,path,status,metric)
    SELECT DISTINCT ON (project_id,data->>'service',data->>'path',data->>'status')
      project_id,data->>'service',data->>'path',(data->>'status')::int,data->>'metric'
    FROM records WHERE data->>'metric' IS NOT NULL
    ORDER BY project_id,data->>'service',data->>'path',data->>'status',ts,id
    ON CONFLICT DO NOTHING;
  `);
  await initializeWorkspaceSettings(db);
  await initializeRollups(db);
  await initializeWebRollups(db);
  if(seed) {
    for (const [id,name,domain,mult] of [['demo-project','Meridian Pay','meridian.example',1],['demo-orbit','Orbit Exchange','orbit.example',0.64]]) {
      await db.query('INSERT INTO projects(id,name,domain,network,is_demo,owner_id) VALUES ($1,$2,$3,$4,true,$5) ON CONFLICT DO NOTHING',[id,name,domain,'mainnet',id==='demo-project'?'demo-tenant':'another-tenant']);
      const existing=await db.query('SELECT id FROM records WHERE project_id=$1 LIMIT 1',[id]);
      if(!existing.rows.length) await db.transaction(async tx=>{
        for(let i=89;i>=0;i--) {
          const date=new Date();
          if (i === 0) date.setUTCSeconds(0,0);
          else { date.setUTCHours(12,0,0,0);date.setUTCDate(date.getUTCDate()-i); }
          const wave=1+Math.sin(i*.6)*.22;const growth=1+(89-i)/110;
          for (const [j,path] of ['/','/dashboard','/send','/developers'].entries()) {
            const count=Math.round((110+23*j)*wave*growth*mult);
            const r={id:`${id}-web-${i}-${j}`,type:'pageview',path,count,status:200,duration:84+j*19,timestamp:date.toISOString(),source:'synthetic',disposition:'accepted',visitors:Math.round(count*.72),bounces:Math.round(count*.29),buckets:[]};
            await tx.query('INSERT INTO records(id,project_id,ts,data) VALUES ($1,$2,$3,$4)',[r.id,id,r.timestamp,JSON.stringify(r)]);
          }
          for(const [j,path] of ['/api/payments','/api/accounts/:address','/api/quotes','/api/transactions/:hash'].entries()) {
            const count=Math.round((1850-j*330)*wave*growth*mult),errors=Math.round(count*(.006+j*.002));
            const b1=Math.floor(count*.56),b2=Math.floor(count*.4),b3=count-b1-b2;
            const r={id:`${id}-api-${i}-${j}`,type:'api',path,count,errors,status:200,duration:92+j*12,timestamp:date.toISOString(),source:'synthetic',disposition:'accepted',service:'meridian-api',buckets:[{bound:100,count:b1},{bound:250,count:b2},{bound:500,count:b3}]};
            await tx.query('INSERT INTO records(id,project_id,ts,data) VALUES ($1,$2,$3,$4)',[r.id,id,r.timestamp,JSON.stringify(r)]);
          }
        }
      });
    }
  }
  if (service) await initializeAccounts(db);
  await db.exec(`
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS manages_umami BOOLEAN NOT NULL DEFAULT false;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS enrollment TEXT NOT NULL DEFAULT 'approved'
      CHECK(enrollment IN ('approved','pending'));
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS web_collection_enabled BOOLEAN NOT NULL DEFAULT true;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS api_collection_enabled BOOLEAN NOT NULL DEFAULT true;
    CREATE TABLE IF NOT EXISTS web_quality (
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      day DATE NOT NULL, outcome TEXT NOT NULL, attempts BIGINT NOT NULL,
      PRIMARY KEY(project_id,day,outcome)
    );
    CREATE TABLE IF NOT EXISTS project_erasure_receipts (
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      request_id TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      completed_at TIMESTAMPTZ,
      status TEXT NOT NULL CHECK(status IN ('completed','pending-external')),
      external_website_id TEXT,
      external_disposition TEXT,
      counts JSONB NOT NULL DEFAULT '{}'::jsonb,
      PRIMARY KEY(project_id,request_id)
    );
    CREATE INDEX IF NOT EXISTS project_erasure_receipts_status ON project_erasure_receipts(status,created_at);
    CREATE TABLE IF NOT EXISTS report_drafts (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      version INT NOT NULL DEFAULT 1,
      draft JSONB NOT NULL,
      created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS report_drafts_project_updated ON report_drafts(project_id,updated_at,id);
    CREATE TABLE IF NOT EXISTS report_snapshots (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      report_id TEXT NOT NULL REFERENCES report_drafts(id) ON DELETE CASCADE,
      report_version INT NOT NULL,
      document JSONB NOT NULL,
      generated_by TEXT NOT NULL,
      generated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS report_snapshots_report_generated ON report_snapshots(report_id,generated_at,id);
    CREATE TABLE IF NOT EXISTS report_snapshot_shares (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      report_id TEXT NOT NULL REFERENCES report_drafts(id) ON DELETE CASCADE,
      snapshot_id TEXT NOT NULL REFERENCES report_snapshots(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      created_by TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS report_snapshot_shares_scope ON report_snapshot_shares(project_id,report_id,snapshot_id,created_at);
  `);
  const app=express(); app.disable('x-powered-by');
  const trustedProxy = process.env.CURVE_TRUSTED_PROXY;
  if (service && trustedProxy) app.set('trust proxy',trustedProxy);
  const webSecret = layout ? undefined : process.env.CURVE_WEB_GATE_SECRET;
  const umamiBase = layout ? undefined : process.env.UMAMI_BASE_URL;
  const sessions=new Map(),rate=new Map();
  // The immutable tracker is public and must support cross-origin SRI.
  mountTracker(app);
  app.use((req,res,next)=>{
    res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','no-referrer');res.set('Cache-Control','no-store');
    const hostname=req.hostname;
    if(hostname!==origin?.hostname && !['localhost','127.0.0.1','::1','[::1]'].includes(hostname)) return res.status(403).json({error:'Host is not configured for this service.'});
    if (webSecret && umamiBase && ['/api/web-challenge','/api/send'].includes(req.path)) return next();
    if(service && browserOrigin(req,res,next)) return;
    if(service && req.headers.origin && req.headers.origin !== (publicOrigin || `http://${req.headers.host}`)) return res.status(403).json({error:'Cross-origin requests are not allowed'});
    if(!service && req.headers.origin) {let origin;try{origin=new URL(req.headers.origin);}catch{return res.status(403).json({error:'Invalid origin'});} if(!['localhost','127.0.0.1','[::1]'].includes(origin.hostname)) return res.status(403).json({error:'Cross-origin requests are not allowed'});}
    next();
  });
  if (webSecret && umamiBase) {
    mountWebGate(app,{
      secret:webSecret,
      upstream:umamiBase,
      findWebsite:async id=>{
        if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) return null;
        const {rows} = await db.query(
          'SELECT id,domain,umami_website_id,is_demo,enrollment,web_collection_enabled FROM projects WHERE umami_website_id=$1 LIMIT 2',
          [id],
        );
        return rows.length === 1 ? rows[0] : null;
      },
      observe:(project,outcome,time)=>db.query(`
        INSERT INTO web_quality(project_id,day,outcome,attempts) VALUES($1,$2,$3,1)
        ON CONFLICT(project_id,day,outcome) DO UPDATE SET attempts=web_quality.attempts+1
      `,[project.id,time.toISOString().slice(0,10),outcome]),
    });
  }
  const jsonParser = express.json({limit:'512kb'});
  app.use((req,res,next)=>{
    if (req.path.startsWith('/api/otlp/') || (req.path.startsWith('/api/projects/') && req.path.includes('/evidence-items') && req.headers['content-type']?.split(';')[0] === 'application/octet-stream')) return next();
    return jsonParser(req,res,next);
  });
  if (service) mountAccounts(app, db, Boolean(origin));
  else if (development) app.use((req,_res,next)=>{
    req.user={id:'local-developer',role:'operator',name:'Developer'};
    next();
  });
  else app.use((req,res,next)=>{
    const cookie=req.headers.cookie?.match(/(?:^|;\s*)curve_session=([a-f0-9]+)/)?.[1];
    const session=cookie&&sessions.get(cookie);if(session&&session.expires>Date.now())req.user=session.user;
    next();
  });
  const requireAuth=(req,res,next)=>req.user&&!projectReadBearerContext(req.headers.authorization)?next():res.status(401).json({error:'Sign in to continue.'});
  const operator=(req,res,next)=>req.user?.role==='operator'?next():res.status(403).json({error:'Operator access required'});
  const storage = databaseUrl ? 'postgresql' : dataDir === 'memory://' ? 'temporary' : 'local-persistent';
  const resetsOnRestart = storage === 'temporary';
  app.get('/api/health',async (_req,res)=>{
    try {
      await db.query('SELECT 1');
      res.json({status:'ok',mode,database:databaseUrl?'PostgreSQL server':'PGlite PostgreSQL',storage,resetsOnRestart,productionReady:false});
    } catch {
      res.status(503).json({status:'unavailable',storage,resetsOnRestart,error:'Database is unavailable'});
    }
  });
  if (mode === 'local-demo') app.post('/api/auth/demo',(req,res)=>{
    if(!['tenant','operator'].includes(req.body.role))return res.status(400).json({error:'role must be tenant or operator'});
    const role=req.body.role,user={id:role==='tenant'?'demo-tenant':'demo-operator',role,name:role==='tenant'?'Demo builder':'SCF operator demo'};
    const session=randomBytes(32).toString('hex');sessions.set(session,{user,expires:Date.now()+8*3600000});
    res.cookie('curve_session',session,{httpOnly:true,sameSite:'strict',maxAge:8*3600000,path:'/'}).json({user,session:user,mode:'local-demo'});
  });
  app.get('/api/auth/me',requireAuth,(req,res)=>res.json({user:req.user,session:req.user,mode}));
  if (mode === 'local-demo') app.post('/api/auth/logout',(req,res)=>{const token=req.headers.cookie?.match(/curve_session=([a-f0-9]+)/)?.[1];sessions.delete(token);res.clearCookie('curve_session').json({ok:true});});
  const lookup=async(id)=> (await db.query('SELECT * FROM projects WHERE id=$1',[id])).rows[0];
  const access=async(req,res,next)=>{
    const p=await lookup(req.params.id);
    const permissions = await readProjectPermissions(db,p,req.user);
    const denied = projectAccessFailure(permissions,'read');
    if (denied) return res.status(denied.status).json({error:denied.error});
    req.project=p;req.projectPermissions=permissions;next();
  };
  app.get('/api/projects',requireAuth,async(req,res)=>{
    const q=req.user.role==='operator'?await db.query('SELECT * FROM projects ORDER BY created_at,id'):await db.query('SELECT * FROM projects WHERE owner_id=$1 OR EXISTS (SELECT 1 FROM project_members WHERE project_members.project_id=projects.id AND project_members.user_id=$1) ORDER BY created_at,id',[req.user.id]);
    const projects = [];
    for (const project of q.rows) {
      const permissions = await readProjectPermissions(db,project,req.user);
      if (permissions.read) projects.push({...cleanProject(project),accessRole:permissions.accessRole,permissions});
    }
    res.json({projects});
  });
  app.post('/api/projects',requireAuth,async(req,res)=>{
    let configuration;
    try { configuration = validateProjectConfiguration(req.body, { role: req.user.role }); }
    catch (error) {
      if (error instanceof ProjectConfigurationError) return res.status(error.status).json({error:error.message});
      throw error;
    }
    const {name,domain,network,umamiWebsiteId}=configuration;
    if (umamiWebsiteId) {
      const {rows} = await db.query('SELECT id FROM projects WHERE umami_website_id=$1 LIMIT 1',[umamiWebsiteId]);
      if (rows.length) return res.status(409).json({error:'This Umami site is already linked to a project.'});
    }
    if (!service) {
      const count = await db.query('SELECT count(*) FROM projects');
      if (Number(count.rows[0].count)>=100) return res.status(429).json({error:'Local preview project limit reached'});
    }
    const id=randomUUID(),credential=createProjectCredential({hashFn:hash});
    const enrollment = initialEnrollment({mode:enrollmentMode,role:req.user.role});
    try {
      await db.transaction(async tx=>{
        await tx.query(
          'INSERT INTO projects(id,name,domain,network,owner_id,key_hash,umami_website_id,enrollment) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
          [id,name,domain,network,req.user.id,credential.hash,umamiWebsiteId||null,enrollment],
        );
        await projectNotifications.publish(tx,{type:'setup-required',projectId:id});
      });
    } catch (error) {
      if (error?.code === '23505' && error.constraint === 'projects_umami_website_id_unique') return res.status(409).json({error:'This Umami site is already linked to a project.'});
      throw error;
    }
    res.status(201).json({project:cleanProject(await lookup(id)),apiKey:credential.secret});
  });
  app.patch('/api/projects/:id',requireAuth,access,async(req,res)=>{
    try {
      const result = await db.transaction(async tx => {
        const {rows:[current]} = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
        const denied = projectAccessFailure(await readProjectPermissions(tx,current,req.user),'configure');
        if (denied) return {denied};
        const patch = buildProjectUpdate(current, req.body);
        if (Object.hasOwn(patch, 'domain') && current.umami_website_id && patch.domain !== String(current.domain).toLowerCase()) return {conflict:true};
        const columns = {name:'name',domain:'domain',network:'network'};
        const fields = Object.keys(patch);
        const assignments = fields.map((field,index) => `${columns[field]}=$${index + 2}`).join(',');
        const {rows:[updated]} = await tx.query(`UPDATE projects SET ${assignments}${fields.includes('name')?',workspace_settings_version=workspace_settings_version+1':''} WHERE id=$1 RETURNING *`, [req.params.id,...fields.map(field => patch[field])]);
        return {project:cleanProject(updated)};
      });
      if (result.denied) return res.status(result.denied.status).json({error:result.denied.error});
      if (result.conflict) return res.status(409).json({error:'Disconnect or replace the linked website before changing the project domain.'});
      return res.json(result);
    } catch (error) {
      if (error instanceof ProjectConfigurationError) return res.status(error.status).json({error:error.message});
      throw error;
    }
  });
  app.get('/api/projects/:id/privacy',requireAuth,access,async(req,res)=>res.json({
    projectId:req.project.id,
    preferences:getCollectionPreferences(req.project),
    safeguards:PRIVACY_SAFEGUARDS,
  }));
  app.patch('/api/projects/:id/privacy',requireAuth,access,async(req,res)=>{
    try {
      const patch = validatePrivacyPatch(req.body);
      const result = await db.transaction(async tx => {
        const {rows:[current]} = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
        const denied = projectAccessFailure(await readProjectPermissions(tx,current,req.user),'configure');
        if (denied) return {denied};
        const columns = {webCollectionEnabled:'web_collection_enabled',apiCollectionEnabled:'api_collection_enabled'};
        const fields = Object.keys(patch);
        const assignments = fields.map((field,index) => `${columns[field]}=$${index + 2}`).join(',');
        const {rows:[updated]} = await tx.query(`UPDATE projects SET ${assignments} WHERE id=$1 RETURNING *`, [req.params.id,...fields.map(field => patch[field])]);
        return {projectId:updated.id,preferences:getCollectionPreferences(updated),safeguards:PRIVACY_SAFEGUARDS};
      });
      if (result.denied) return res.status(result.denied.status).json({error:result.denied.error});
      return res.json(result);
    } catch (error) {
      if (error instanceof PrivacyConfigurationError) return res.status(error.status).json({error:error.message});
      throw error;
    }
  });
  // Only existing identities can be assigned; these routes never create accounts or send invites.
  const localIdentities = new Map([
    ...(mode === 'local-demo' || layout ? [['demo-tenant','Demo builder'],['another-tenant','Other demo builder'],['demo-operator','SCF operator demo']] : []),
    ...(development ? [['local-developer','Developer']] : []),
  ]);
  const identity = async (tx,id) => service
    ? (await tx.query('SELECT id,username AS name,role FROM accounts WHERE id=$1',[id])).rows[0]
    : localIdentities.has(id) ? {id,name:localIdentities.get(id),role:['demo-operator','local-developer'].includes(id)?'operator':'tenant'} : null;
  const resolveActor = (tx,id) => identity(tx,id);
  const projectNotifications=await mountProjectNotifications({app,db,requireAuth,access,resolveActor});
  mountWorkspaceSettings({app,db,requireAuth,access,resolveActor,pruneRaw:pruneProjectRawMetrics});
  const providerIntegrations=await mountProviderIntegrations({app,db,requireAuth,access,resolveActor,encryptionKey:layout?undefined:providerEncryptionKey,origins:providerTestOrigins,timeoutMs:providerTimeoutMs});
  await mountProjectInvitations({app,db,requireAuth,access,resolveActor,invitationIdentity,invitationDelivery,clock:invitationClock});
  app.get('/api/projects/:id/members',requireAuth,access,async(req,res)=>{
    const denied = projectAccessFailure(req.projectPermissions,'manageMembers');
    if (denied) return res.status(denied.status).json({error:denied.error});
    const owner = await identity(db,req.project.owner_id);
    const {rows} = await db.query('SELECT user_id,role,created_at FROM project_members WHERE project_id=$1 ORDER BY created_at,user_id',[req.project.id]);
    const members = [{id:req.project.owner_id,name:owner?.name ?? req.project.owner_id,role:'owner'}];
    for (const row of rows) {
      const account = await identity(db,row.user_id);
      members.push({id:row.user_id,name:account?.name ?? row.user_id,role:row.role,createdAt:row.created_at});
    }
    return res.json({projectId:req.project.id,members});
  });
  async function changeMembership(req,res,remove) {
    try {
      const result = await db.transaction(async tx => {
        const {rows:[project]} = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
        const denied = projectAccessFailure(await readProjectPermissions(tx,project,req.user),'manageMembers');
        if (denied) return {denied};
        const userId = validateMemberId(req.params.userId);
        const membership = remove ? null : validateMembership(req.body);
        if (remove && req.body && (typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.body).length)) throw new ProjectAccessError('Member removal does not accept fields.');
        if (userId === project.owner_id || userId === req.user.id) throw new ProjectAccessError('Owner and self membership cannot be changed.');
        const account = await identity(tx,userId);
        if (!account) return {denied:{status:404,error:'User not found'}};
        if (remove) {
          await tx.query('DELETE FROM project_members WHERE project_id=$1 AND user_id=$2',[project.id,userId]);
          return {projectId:project.id,userId,removed:true};
        }
        await tx.query(`INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,$3)
          ON CONFLICT(project_id,user_id) DO UPDATE SET role=EXCLUDED.role`,[project.id,userId,membership.role]);
        return {projectId:project.id,member:{id:userId,name:account.name,role:membership.role}};
      });
      if (result.denied) return res.status(result.denied.status).json({error:result.denied.error});
      return res.json(result);
    } catch (error) {
      if (error instanceof ProjectAccessError) return res.status(error.status).json({error:error.message});
      throw error;
    }
  }
  app.put('/api/projects/:id/members/:userId',requireAuth,(req,res)=>changeMembership(req,res,false));
  app.delete('/api/projects/:id/members/:userId',requireAuth,(req,res)=>changeMembership(req,res,true));
  async function projectApiRows(p,period,observations) {
    if (!p.is_demo) return readDailyApi(db,p.id,period.start.toISOString().slice(0,10),period.end.toISOString().slice(0,10));
    if (observations) return observations.filter(row=>row.type === 'api');
    const {rows}=await db.query("SELECT data FROM records WHERE project_id=$1 AND ts BETWEEN $2 AND $3 AND data->>'type'='api' ORDER BY ts,id",[p.id,period.start.toISOString(),period.end.toISOString()]);
    return rows.map(row=>row.data);
  }
  const serviceOptions=req=>({service:parseApiService(req.query.service)});
  async function overview(p,period,{aggregation=false,service}={}) {
    service=parseApiService(service);
    const {start,end,days}=period;
    const startDay = start.toISOString().slice(0,10);
    const endDay = end.toISOString().slice(0,10);
    const {rows: recent} = await db.query(
      `SELECT data FROM records WHERE project_id=$1 AND ts >= $2 AND ts <= $3
       ${p.is_demo || service === undefined ? '' : "AND (data->>'type'<>'api' OR COALESCE(data->>'service','')=$4)"}
       ORDER BY ts DESC,id DESC${p.is_demo ? '' : ' LIMIT 20'}`,
      [p.id,start.toISOString(),end.toISOString(),...(p.is_demo || service === undefined ? [] : [service === UNATTRIBUTED_SERVICE ? '' : service])],
    );
    const observations = recent.map(row => row.data);
    const webRows = p.is_demo ? observations.filter(row => row.type === 'pageview') : [];
    const allApiRows=await projectApiRows(p,period,observations);
    const apiRows=filterApiServices(allApiRows,service);
    const apiCatalog=buildApiServices(allApiRows);
    const incompleteHourlyAttribution=service !== undefined && allApiRows.some(row=>apiServiceKey(row.service) === UNATTRIBUTED_SERVICE);
    const rows = [...webRows,...apiRows];
    const sum=(r,k='count')=>r.reduce((a,b)=>a+Number(b[k]||0),0);
    const grouped=(r)=>{const m=new Map();for(const e of r){if(!m.has(e.path))m.set(e.path,[]);m.get(e.path).push(e);}return [...m.entries()];};
    const api = buildApiMetrics(apiRows);
    const webStatus=p.is_demo?{status:'synthetic',data:null}:await fetchUmami(p.umami_website_id,start,end,{hourly:days===1});
    const synthWeb=sum(webRows),synthVisitors=sum(webRows,'visitors');
    const metrics={pageviews:webStatus.data?.pageviews??synthWeb,visitors:webStatus.data?.visitors??synthVisitors,apiRequests:api.apiRequests,acceptedEvents:sum(rows),excludedEvents:0,errorRate:api.errorRate,successRate:api.successRate,p50Latency:api.p50Latency,p95Latency:api.p95Latency,activeDays:0,bounceRate:webStatus.data?.bounceRate??(synthWeb?sum(webRows,'bounces')/synthWeb*100:0),avgDuration:webStatus.data?.avgDuration??(webRows.length?sum(webRows,'duration')/webRows.length:0)};
    const dailyCounts = new Map();
    for (const [kind, observations] of [['web',webRows],['api',apiRows]]) {
      for (const row of observations) {
        const day = row.timestamp.slice(0,10);
        const totals = dailyCounts.get(day) ?? {web:0,api:0};
        totals[kind] += row.count;
        dailyCounts.set(day,totals);
      }
    }
    const series = Array.from({length:days}, (_,i) => {
      const day = new Date(start);
      day.setUTCDate(day.getUTCDate()+i);
      const date = day.toISOString().slice(0,10);
      return {date,...(dailyCounts.get(date) ?? {web:0,api:0})};
    });
    if (webStatus.data) {
      const webDays = new Map();
      for (const point of webStatus.data.series) {
        const day = point.date.slice(0,10);
        webDays.set(day,(webDays.get(day) ?? 0)+point.web);
      }
      for (const point of series) point.web = webDays.get(point.date) ?? 0;
    }
    // Coverage counts UTC days with observed web or API traffic, including live Umami days.
    metrics.activeDays = series.filter(point => point.web > 0 || point.api > 0).length;
    let hourlySeries;
    if (days === 1 && !incompleteHourlyAttribution && (p.is_demo || start.getTime() >= Date.now()-7*86400000)) {
      hourlySeries = Array.from({length:24},(_,hour)=>({
        date:new Date(start.getTime()+hour*3600000).toISOString(),web:0,api:0,
      }));
      if (p.is_demo) {
        // The synthetic fixtures store daily totals. Shape the demo day while preserving those totals.
        const weights = hourlySeries.map((_,hour)=>hour <= end.getUTCHours()
          ? 2 + Math.sin(hour * .42) + Math.cos(hour * .93) * .4 : 0);
        const totalWeight = weights.reduce((a,b)=>a+b,0);
        for (const key of ['web','api']) {
          let accumulated = 0, assigned = 0;
          for (const [hour, weight] of weights.entries()) {
            accumulated += weight;
            const total = Math.round(series[0][key] * accumulated / totalWeight);
            hourlySeries[hour][key] = total - assigned;
            assigned = total;
          }
        }
      } else {
        const {rows: hours} = await db.query(`
          SELECT EXTRACT(HOUR FROM ts AT TIME ZONE 'UTC')::int AS hour, SUM((data->>'count')::bigint) AS requests
          FROM records WHERE project_id=$1 AND ts BETWEEN $2 AND $3 AND data->>'type'='api'
          ${service === undefined ? '' : "AND COALESCE(data->>'service','')=$4"}
          GROUP BY 1
        `,[p.id,start.toISOString(),end.toISOString(),...(service === undefined ? [] : [service === UNATTRIBUTED_SERVICE ? '' : service])]);
        for (const row of hours) hourlySeries[row.hour].api = Number(row.requests);
        const webHours = new Map(webStatus.data?.series.map(point=>[point.date,point.web]));
        for (const point of hourlySeries) point.web = webHours.get(point.date.slice(0,13)) ?? 0;
      }
    }
    metrics.acceptedEvents=metrics.pageviews+metrics.apiRequests;
    const qualityRow=(await db.query('SELECT * FROM quality WHERE project_id=$1',[p.id])).rows[0];
    const quality={duplicate:Number(qualityRow?.duplicates||0),bot:0,invalid:Number(qualityRow?.rejected||0),accepted:metrics.acceptedEvents,coverageDays:metrics.activeDays,lastEventAt:rows.reduce((latest,row)=>latest===null||row.timestamp>latest?row.timestamp:latest,null),scope:'Duplicate and invalid counters are lifetime; accepted metrics are selected period. Bot filtering is delegated to Umami; no bot count imported.'};
    if (p.manages_umami && webSecret) {
      const {rows:diagnostics} = await db.query(`
        SELECT outcome,sum(attempts) AS attempts FROM web_quality
        WHERE project_id=$1 AND day BETWEEN $2::date AND $3::date GROUP BY outcome
      `,[p.id,startDay,endDay]);
      const outcomes = Object.fromEntries(diagnostics.map(row=>[row.outcome,Number(row.attempts)]));
      quality.webGate = {
        forwarded:outcomes.forwarded ?? 0, suspectedBots:outcomes.bot ?? 0,
        rateLimited:outcomes.limited ?? 0, upstreamErrors:outcomes.upstream_error ?? 0,
      };
      quality.scope = 'API duplicates and invalid counts are lifetime. Web gate diagnostics are attempts in the selected period. Forwarded attempts are distinct from pageviews confirmed by Umami.';
    }
    if (service !== undefined) quality.scope += ' Lifetime API duplicate and invalid counters cover all services; no service attribution is stored for these counters.';
    metrics.excludedEvents=quality.duplicate+quality.invalid;
    const splits=(items)=>items.map(([name,share])=>({name,events:Math.round(metrics.pageviews*share)}));
    const countries=webStatus.data?.countries??(p.is_demo?splits([['Nigeria',.38],['United States',.26],['Kenya',.19],['United Kingdom',.1],['Other',.07]]):[]);
    const devices=webStatus.data?.devices??(p.is_demo?splits([['Mobile',.61],['Desktop',.35],['Tablet',.04]]):[]);
    const browsers=webStatus.data?.browsers??(p.is_demo?splits([['Chrome',.64],['Safari',.25],['Firefox',.11]]):[]);
    const referrers=webStatus.data?.referrers??(p.is_demo?splits([['Direct',.52],['stellar.org',.26],['Google',.14],['Other',.08]]):[]);
    const result = applyMeasurementAvailability({project:cleanProject(p),days,metrics,series,hourlySeries,hourlyStatus:days!==1?'not-requested':incompleteHourlyAttribution?'service-attribution-incomplete':hourlySeries?'available':'outside-raw-retention',statusCodes:api.statusCodes,pages:webStatus.data?.pages??grouped(webRows).map(([path,rs])=>({path,views:sum(rs)})).sort((a,b)=>b.views-a.views||(a.path<b.path?-1:a.path>b.path?1:0)),endpoints:api.endpoints,sources:[{name:p.is_demo?'Synthetic web fixture':'Umami browser',events:metrics.pageviews},{name:p.is_demo?'Synthetic API fixture':'Authenticated OTLP',events:metrics.apiRequests}],quality,recentEvents:observations.filter(row=>row.type !== 'api' || service === undefined || apiServiceKey(row.service) === service).slice(0,20),methodology:method,countries,devices,browsers,referrers,web:{visitors:metrics.visitors,sessions:p.is_demo?null:webStatus.data?.visits??null,bounceRate:metrics.bounceRate,avgDuration:metrics.avgDuration,countries,devices,browsers,referrers},filter:apiServiceFilter(service),apiServices:apiCatalog.services,apiServiceCoverage:apiCatalog.coverage,sourceStatus:{web:webStatus.status,api:apiRows.length || p.is_demo && service === undefined ? (p.is_demo?'synthetic':'connected'):'awaiting-data'},period:{start:start.toISOString(),end:end.toISOString()}});
    return aggregation ? {overview:result,apiRows,webTotals:webStatus.status === 'connected' && webStatus.data ? {sessions:webStatus.data.visits,bounces:webStatus.data.bounces,totalDuration:webStatus.data.totalDuration} : null} : result;
  }
  async function comparison(projects, period,{aggregation=false,service}={}) {
    const results = new Array(projects.length);
    let next = 0;
    await Promise.all(Array.from({length:Math.min(4,projects.length)},async()=>{
      while (next < projects.length) {
        const index = next++;
        const item = await overview(projects[index],period,{aggregation,service});
        results[index] = aggregation ? item : {
          project:item.project,metrics:item.metrics,web:item.web,pages:item.pages,
          statusCodes:item.statusCodes,endpoints:item.endpoints,
          sourceStatus:item.sourceStatus,coverageDays:item.quality.coverageDays,filter:item.filter,apiServices:item.apiServices,apiServiceCoverage:item.apiServiceCoverage,
        };
      }
    }));
    return results;
  }
  async function boundedEcosystemProjects({where,params}) {
    const {rows} = await db.query(`SELECT * FROM projects ${where} ORDER BY id ASC LIMIT $${params.length+1}`,[...params,ECOSYSTEM_PROJECT_LIMIT+1]);
    assertEcosystemProjectLimit(rows.length);
    return rows;
  }
  app.get('/api/operator/overview',requireAuth,operator,async(req,res)=>{
    try {
      const parsed=ecosystemQuery(req.query),period=reportingPeriod(req.query);
      const projects=await boundedEcosystemProjects(parsed);
      const entries=await comparison(projects,period,{aggregation:true,service:parsed.service});
      res.json({...buildEcosystemMetrics(entries,{period:{start:period.start.toISOString(),end:period.end.toISOString()},service:parsed.service}),days:period.days,
        filter:{search:parsed.search ?? null,network:parsed.network ?? null,enrollment:parsed.enrollment ?? null,...apiServiceFilter(parsed.service)}});
    } catch (error) {
      if (error instanceof ComparisonQueryError || error.status === 422) return res.status(error.status).json({error:error.message});
      throw error;
    }
  });
  app.get('/api/operator/comparison',requireAuth,operator,async(req,res)=>{
    try {
      const parsed = comparisonSql(req.query);
      const period = reportingPeriod(req.query);
      const { where, params, orderBy, limit, offset } = parsed;
      let total,results;
      if (parsed.metricSort) {
        const projects=await boundedEcosystemProjects(parsed);
        total=projects.length;
        results=(await comparison(projects,period,{service:parsed.service})).sort((a,b)=>compareProjectMetrics(a,b,parsed.sort,parsed.direction)).slice(offset,offset+limit);
      } else {
        const count=await db.query(`SELECT count(*)::int AS total FROM projects ${where}`,params);
        total=count.rows[0].total;
        const {rows:projects}=await db.query(`SELECT * FROM projects ${where} ORDER BY ${orderBy} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,[...params,limit,offset]);
        results=await comparison(projects,period,{service:parsed.service});
      }
      res.json({days:period.days,period:{start:period.start.toISOString(),end:period.end.toISOString()},total,offset,nextOffset:offset+results.length<total?offset+results.length:null,
        filter:{search:parsed.search ?? null,network:parsed.network ?? null,enrollment:parsed.enrollment ?? null,...apiServiceFilter(parsed.service)},sort:{field:parsed.sort,direction:parsed.direction},
        projects:results});
    } catch (error) {
      if (error instanceof ComparisonQueryError || error.status === 422) return res.status(error.status).json({error:error.message});
      throw error;
    }
  });
  const projectReadKeys=await mountProjectReadKeys({app,db,requireAuth,access,resolveActor,overview,evidence:buildEvidenceReport});
  mountStellarActivity({app,requireAuth,access,origins:stellarHorizonOrigins,timeoutMs:stellarHorizonTimeoutMs});
  app.get('/api/projects/:id/overview',requireAuth,access,async(req,res)=>res.json(await overview(req.project,reportingPeriod(req.query),serviceOptions(req))));
  app.get('/api/projects/:id/web-pages',requireAuth,access,async(req,res)=>{
    parseWebPageQuery(req.query);
    const period=reportingPeriod(req.query);
    const endExclusive=new Date(period.end.getTime()+1);
    let source;
    if(req.project.is_demo)source={status:'synthetic',data:null};
    else if(!req.project.umami_website_id)source={status:'not-configured',data:null};
    else if(pagePerformanceSource) {
      try {
        const result=await pagePerformanceSource.fetch(req.project.umami_website_id,period.start,endExclusive);
        if(!result || !['connected','not-configured','unavailable'].includes(result.status))throw new Error('Invalid page performance source status.');
        source={status:result.status,data:result.status==='connected'?buildWebPagePerformance(result.rows,req.query,result.metadata,result.diagnostics):null};
      } catch {source={status:'unavailable',data:null};}
    } else source=await fetchUmamiPages(req.project.umami_website_id,period.start,period.end,req.query);
    res.status(source.status === 'unavailable' ? 503 : 200).json({projectId:req.project.id,period:{start:period.start.toISOString(),end:period.end.toISOString(),endExclusive:endExclusive.toISOString()},...(source.data ?? unavailableWebPages(source.status,req.query))});
  });
  app.get('/api/projects/:id/web-technology',requireAuth,access,async(req,res)=>{
    parseWebTechnologyQuery(req.query);
    const period=reportingPeriod(req.query);
    const source=req.project.is_demo ? {status:'synthetic',data:null} : await fetchUmamiTechnology(req.project.umami_website_id,period.start,period.end,req.query);
    res.status(source.status === 'unavailable' ? 503 : 200).json({projectId:req.project.id,period:{start:period.start.toISOString(),end:period.end.toISOString()},...(source.data ?? unavailableWebTechnology(source.status,req.query))});
  });
  app.get('/api/projects/:id/web-audience',requireAuth,access,async(req,res)=>{
    const period=parseWebAudienceQuery(req.query);
    const endExclusive=new Date(period.end.getTime()+1);
    let source;
    if (req.project.is_demo) source={status:'synthetic',data:null};
    else if (!req.project.umami_website_id || !audienceSource) source={status:'not-configured',data:null};
    else {
      try {
        const result=await audienceSource.fetch(req.project.umami_website_id,period.start,endExclusive);
        if (!result || !['connected','unavailable','not-configured'].includes(result.status)) throw new Error('Invalid audience source status.');
        source={status:result.status,data:result.status==='connected' ? buildWebAudience(result.rows,result.metadata) : null};
      } catch {
        source={status:'unavailable',data:null};
      }
    }
    const data=source.data ?? unavailableWebAudience(source.status);
    res.status(source.status === 'unavailable' ? 503 : 200).json({projectId:req.project.id,period:{start:period.start.toISOString(),endExclusive:endExclusive.toISOString()},...data});
  });
  app.get('/api/projects/:id/web-behaviour',requireAuth,access,async(req,res)=>{
    const period=parseWebBehaviourQuery(req.query),endExclusive=new Date(period.end.getTime()+1);
    let source;
    if (req.project.is_demo) source={status:'synthetic',data:null};
    else if (!req.project.umami_website_id || !behaviourSource) source={status:'not-configured',data:null};
    else {
      try {
        const result=await behaviourSource.fetch(req.project.umami_website_id,period.start,endExclusive);
        if (!result || !['connected','unavailable','not-configured'].includes(result.status)) throw new Error('Invalid behaviour source status.');
        source={status:result.status,data:result.status==='connected' ? buildWebBehaviour(result.rows,result.metadata) : null};
      } catch {source={status:'unavailable',data:null};}
    }
    res.status(source.status==='unavailable'?503:200).json({projectId:req.project.id,period:{start:period.start.toISOString(),endExclusive:endExclusive.toISOString()},...(source.data ?? unavailableWebBehaviour(source.status))});
  });
  app.get('/api/projects/:id/web-live',requireAuth,access,async(req,res)=>{
    parseWebLiveQuery(req.query);
    const source=req.project.is_demo ? {status:'synthetic',data:buildWebLive({}, {activeStatus:'synthetic',countriesStatus:'synthetic'})} : await fetchUmamiLive(req.project.umami_website_id);
    res.status(source.status === 'unavailable' ? 503 : 200).json({projectId:req.project.id,...source.data});
  });
  app.get('/api/projects/:id/services',requireAuth,access,async(req,res)=>{
    const period=reportingPeriod(req.query),{service}=serviceOptions(req),rows=await projectApiRows(req.project,period);
    const selected=filterApiServices(rows,service);
    res.json({projectId:req.project.id,period:{start:period.start.toISOString(),end:period.end.toISOString()},...buildApiServices(rows),filter:apiServiceFilter(service),metrics:selected.length?buildApiMetrics(selected):null,sourceStatus:selected.length?(req.project.is_demo?'synthetic':'connected'):'awaiting-data'});
  });
  app.get('/api/projects/:id/endpoints',requireAuth,access,async(req,res)=>{
    // Validate the dedicated controls before loading any retained observations.
    parseEndpointQuery(req.query);
    const period=reportingPeriod(req.query),rows=await projectApiRows(req.project,period);
    res.json({projectId:req.project.id,sourceStatus:rows.length?(req.project.is_demo?'synthetic':'connected'):'awaiting-data',...buildApiEndpoints(rows,req.query,{period:{start:period.start.toISOString(),end:period.end.toISOString()}})});
  });
  app.get('/api/projects/:id/endpoint-history',requireAuth,access,async(req,res)=>{
    const now=new Date(),parsed=parseEndpointHistoryQuery(req.query,now,req.project);
    if(req.project.is_demo) return res.json({projectId:req.project.id,...buildEndpointHistory([],req.query,{now,project:req.project,synthetic:true})});
    try {
      const params=[req.project.id,new Date(Math.max(parsed.start.getTime(),parsed.retentionFloor.getTime())).toISOString(),new Date(Math.min(parsed.end.getTime(),now.getTime())).toISOString(),parsed.path];
      const predicates=[];
      if(parsed.service !== undefined) {
        params.push(parsed.service === UNATTRIBUTED_SERVICE ? '' : parsed.service);
        predicates.push(`AND (CASE WHEN data->>'service' ~ '^[a-zA-Z0-9_.-]{1,80}$' THEN data->>'service' ELSE '' END)=$${params.length}`);
      }
      if(parsed.method !== undefined) {
        params.push(parsed.method === ':unattributed' ? '' : parsed.method);
        predicates.push(`AND (CASE WHEN data->>'method' ~ '^[a-zA-Z_][a-zA-Z0-9_-]{0,31}$' THEN upper(data->>'method') ELSE '' END)=$${params.length}`);
      }
      params.push(ENDPOINT_HISTORY_LIMIT+1);
      const {rows}=await db.query(`SELECT ts,data FROM records WHERE project_id=$1 AND ts >= $2 AND ts < $3 AND data->>'type'='api' AND data->>'path'=$4 ${predicates.join(' ')} ORDER BY ts,id LIMIT $${params.length}`,params);
      const observations=rows.slice(0,ENDPOINT_HISTORY_LIMIT).map(row=>({...row.data,timestamp:new Date(row.ts).toISOString()}));
      res.json({projectId:req.project.id,...buildEndpointHistory(observations,req.query,{now,project:req.project,truncated:rows.length > ENDPOINT_HISTORY_LIMIT})});
    } catch {
      res.status(503).json({projectId:req.project.id,...buildEndpointHistory([],req.query,{now,project:req.project,unavailable:true})});
    }
  });
  app.get('/api/projects/:id/growth',requireAuth,access,async(req,res)=>{
    try {
      const {service:rawService,...periodQuery}=req.query;
      const service=parseApiService(rawService),periods=growthPeriods(periodQuery,new Date());
      const [current,previous]=await Promise.all([
        overview(req.project,periods.current,{service}),
        periods.baselineAvailable?overview(req.project,periods.previous,{service}):Promise.resolve(null),
      ]);
      res.json(buildMetricGrowth(current,previous,{periods}));
    } catch (error) {
      if (error instanceof GrowthQueryError) return res.status(error.status).json({error:error.message});
      throw error;
    }
  });
  app.get('/api/projects/:id/collection-health',requireAuth,access,async(req,res)=>{
    const o=await overview(req.project,reportingPeriod(req.query),serviceOptions(req));
    res.json(buildCollectionHealth(o,{now:new Date()}));
  });
  app.get('/api/projects/:id/web-history',requireAuth,access,async(req,res)=>{
    const requested=reportingPeriod(req.query);
    if (!req.project.umami_website_id) return res.json({status:'not-configured',series:[],missingDays:[],pageviews:0,visitorDays:0,uniqueVisitors:null});
    const today = new Date(); today.setUTCHours(0,0,0,0);
    const end = new Date(requested.custom ? Math.min(requested.end.getTime(),today.getTime()-1) : today.getTime()-1);
    const start = requested.custom ? requested.start : new Date(today.getTime()-requested.days*86400000);
    const created = new Date(req.project.web_connected_at ?? req.project.created_at); created.setUTCHours(0,0,0,0);
    if (created > end || start > end) return res.json({status:'awaiting-completed-day',series:[],missingDays:[],pageviews:0,visitorDays:0,uniqueVisitors:null});
    const report = await readDailyWeb(db,req.project.id,
      new Date(Math.max(start.getTime(),created.getTime())).toISOString().slice(0,10),end.toISOString().slice(0,10));
    res.json({...report,period:{start:new Date(Math.max(start.getTime(),created.getTime())).toISOString(),end:end.toISOString().slice(0,10)+'T23:59:59.999Z'},
      source:'Stored Umami daily aggregates',notes:['Only completed UTC days are included. Missing days are not zero traffic.','Visitor-days sum each day’s estimate; they are not unique visitors across the period.']});
  });
  app.get('/api/projects/:id/events',requireAuth,access,async(req,res)=>{
    const selected=parseApiService(req.query.service),limit=Math.min(100,Math.max(1,Number(req.query.limit)||50));
    const data=await db.query(`SELECT data FROM records WHERE project_id=$1 ${selected === undefined ? '' : "AND (data->>'type'<>'api' OR COALESCE(data->>'service','')=$3)"} ORDER BY ts DESC LIMIT $2`,[req.project.id,limit,...(selected === undefined ? [] : [selected === UNATTRIBUTED_SERVICE ? '' : selected])]);
    res.json({events:data.rows.map(r=>r.data),filter:apiServiceFilter(selected)});
  });
  app.get('/api/projects/:id/evidence',requireAuth,access,async(req,res)=>{
    const o=await overview(req.project,reportingPeriod(req.query),serviceOptions(req));const report=buildEvidenceReport(o,{generatedAt:new Date()});
    res.setHeader('Content-Disposition',`attachment; filename="curve-${req.project.id}-evidence.json"`);res.json(report);
  });
  app.get('/api/projects/:id/export',requireAuth,access,async(req,res)=>{
    const o=await overview(req.project,reportingPeriod(req.query),serviceOptions(req));res.setHeader('X-Curve-API-Service',o.filter.service ?? ':all');res.setHeader('X-Curve-API-Service-Attribution-Complete',String(o.apiServiceCoverage.unattributedRequests === 0));res.setHeader('Content-Disposition',`attachment; filename="curve-${req.project.id}${o.filter.service === null ? '' : '-service-'+(o.filter.service === UNATTRIBUTED_SERVICE ? 'unattributed' : o.filter.service)}.csv"`);res.type('text/csv').send(buildMetricsCsv(o));
  });
  const reportSchedules = await mountReportSchedules({app,db,requireAuth,access,operator,overview:reportScheduleOverview ?? overview,clock:reportScheduleClock,deliveryTransport:reportScheduleDelivery,
    resolveCreator:resolveActor});
  const evidenceStore = await mountEvidenceStore({app,db,requireAuth,access,validateArtifactMetadata,decodeArtifactMetadataHeader,validateArtifactContent,inspectArtifact,createShareToken,validateShareRequest,validateShareToken});
  const reportObject = row => ({id:row.id,projectId:row.project_id,version:row.version,draft:typeof row.draft==='string'?JSON.parse(row.draft):row.draft,createdBy:row.created_by,createdAt:row.created_at,updatedAt:row.updated_at});
  const snapshotObject = row => ({id:row.id,reportId:row.report_id,projectId:row.project_id,reportVersion:row.report_version,document:typeof row.document==='string'?JSON.parse(row.document):row.document,generatedBy:row.generated_by,generatedAt:row.generated_at});
  const reportBody = (body, {partial=false}={}) => {
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => key !== 'draft' && key !== 'expectedVersion') || !Object.hasOwn(body,'draft')) throw new ReportInputError('Report request must contain only draft and optional expectedVersion.');
    if (!partial && Object.hasOwn(body,'expectedVersion')) throw new ReportInputError('expectedVersion is only accepted for report updates.');
    return {draft:body.draft,expectedVersion:body.expectedVersion,partial};
  };
  app.get('/api/projects/:id/reports',requireAuth,access,async(req,res)=>{
    try {
      const query=parseReportListQuery(req.query),count=(await db.query('SELECT count(*)::int AS total FROM report_drafts WHERE project_id=$1',[req.project.id])).rows[0].total;
      const {rows}=await db.query('SELECT * FROM report_drafts WHERE project_id=$1 ORDER BY updated_at DESC,id DESC LIMIT $2 OFFSET $3',[req.project.id,query.limit,query.offset]);
      res.json({projectId:req.project.id,total:Number(count),offset:query.offset,nextOffset:query.offset+rows.length<Number(count)?query.offset+rows.length:null,reports:rows.map(reportObject)});
    } catch(error) { if(error instanceof ReportInputError)return res.status(error.status).json({error:error.message});throw error; }
  });
  app.post('/api/projects/:id/reports',requireAuth,access,async(req,res)=>{
    try {
      const body=reportBody(req.body),draft=validateReportDraft(body.draft,{allowIncomplete:true}),id=randomUUID();
      const result=await db.transaction(async tx=>{
        const {rows:[project]}=await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
        const denied=projectAccessFailure(await readProjectPermissions(tx,project,req.user),'configure');if(denied)return {denied};
        const {rows:[row]}=await tx.query('INSERT INTO report_drafts(id,project_id,draft,created_by) VALUES($1,$2,$3::jsonb,$4) RETURNING *',[id,req.params.id,JSON.stringify(draft),req.user.id]);
        return {row};
      });
      if(result.denied)return res.status(result.denied.status).json({error:result.denied.error});
      const row=result.row;
      res.status(201).json({report:reportObject(row)});
    } catch(error) { if(error instanceof ReportInputError)return res.status(error.status).json({error:error.message});throw error; }
  });
  app.get('/api/projects/:id/reports/:reportId',requireAuth,access,async(req,res)=>{
    const {rows:[row]}=await db.query('SELECT * FROM report_drafts WHERE project_id=$1 AND id=$2',[req.project.id,req.params.reportId]);
    if(!row)return res.status(404).json({error:'Report not found'});
    res.json({report:reportObject(row)});
  });
  app.patch('/api/projects/:id/reports/:reportId',requireAuth,access,async(req,res)=>{
    try {
      const body=reportBody(req.body,{partial:true});
      if(body.expectedVersion===undefined) throw new ReportInputError('expectedVersion is required for report updates.');
      validateExpectedVersion(body.expectedVersion);
      const result=await db.transaction(async tx=>{
        const {rows:[project]}=await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
        const denied=projectAccessFailure(await readProjectPermissions(tx,project,req.user),'configure'); if(denied)return {denied};
        const {rows:[current]}=await tx.query('SELECT * FROM report_drafts WHERE project_id=$1 AND id=$2 FOR UPDATE',[req.params.id,req.params.reportId]);
        if(!current)return {missing:true};
        if(current.version!==body.expectedVersion)return {conflict:true,current:reportObject(current)};
        const draft=validateReportDraftPatch(body.draft,typeof current.draft==='string'?JSON.parse(current.draft):current.draft,{now:new Date()});
        const {rows:[updated]}=await tx.query('UPDATE report_drafts SET draft=$3::jsonb,version=version+1,updated_at=now() WHERE project_id=$1 AND id=$2 RETURNING *',[req.params.id,req.params.reportId,JSON.stringify(draft)]);
        return {report:reportObject(updated)};
      });
      if(result.denied)return res.status(result.denied.status).json({error:result.denied.error});
      if(result.missing)return res.status(404).json({error:'Report not found'});
      if(result.conflict)return res.status(409).json({error:'Report version is stale.',report:result.current});
      res.json({report:result.report});
    } catch(error) { if(error instanceof ReportInputError)return res.status(error.status).json({error:error.message});throw error; }
  });
  app.delete('/api/projects/:id/reports/:reportId',requireAuth,access,async(req,res)=>{
    try {
      if(req.body!==undefined && req.body!==null && (typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).some(key=>key!=='expectedVersion'))) throw new ReportInputError('Delete accepts only expectedVersion.');
      if(req.body?.expectedVersion!==undefined)validateExpectedVersion(req.body.expectedVersion);
      const result=await db.transaction(async tx=>{
        const {rows:[project]}=await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
        const denied=projectAccessFailure(await readProjectPermissions(tx,project,req.user),'configure');if(denied)return {denied};
        const {rows:[current]}=await tx.query('SELECT * FROM report_drafts WHERE project_id=$1 AND id=$2 FOR UPDATE',[req.params.id,req.params.reportId]);
        if(!current)return {missing:true};
        if(req.body?.expectedVersion!==undefined&&current.version!==req.body.expectedVersion)return {conflict:true,current:reportObject(current)};
        await tx.query('DELETE FROM report_drafts WHERE project_id=$1 AND id=$2',[req.params.id,req.params.reportId]); return {deleted:true};
      });
      if(result.denied)return res.status(result.denied.status).json({error:result.denied.error});if(result.missing)return res.status(404).json({error:'Report not found'});if(result.conflict)return res.status(409).json({error:'Report version is stale.',report:result.current});res.json({deleted:true});
    } catch(error) { if(error instanceof ReportInputError)return res.status(error.status).json({error:error.message});throw error; }
  });
  async function reportDraftForRoute(projectId,reportId) {
    const {rows:[row]}=await db.query('SELECT * FROM report_drafts WHERE project_id=$1 AND id=$2',[projectId,reportId]);
    if(!row) return null; return reportObject(row);
  }
  const studio = mountReportStudio({ app,db,requireAuth,access,projectNotifications });
  app.post('/api/projects/:id/reports/preview',requireAuth,access,async(req,res)=>{
    try {
      const body=reportBody(req.body);
      const revision=req.query.studio==='1'?await studio.generation(db,req.project.id):null;
      const report=await composeReport({project:req.project,draft:body.draft,overviewProvider:overview});
      if (revision === null) return res.json({report,persisted:false});
      // Match snapshot JSONB key ordering even before the first save.
      const { rows:[{document}] } = await db.query('SELECT $1::jsonb AS document',[JSON.stringify(report)]);
      res.json({report:document,persisted:false,proof:studio.seal(req,document,revision)});
    }
    catch(error) { if(error instanceof ReportInputError||error.status===400)return res.status(400).json({error:error.message});throw error; }
  });
  app.post('/api/projects/:id/reports/:reportId/generate',requireAuth,access,async(req,res)=>{
    const initialContext=await db.transaction(async tx=>{
      const {rows:[project]}=await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
      const denied=projectAccessFailure(await readProjectPermissions(tx,project,req.user),'configure');if(denied)return {denied};
      const {rows:[row]}=await tx.query('SELECT * FROM report_drafts WHERE project_id=$1 AND id=$2',[req.params.id,req.params.reportId]);
      if(!row)return {missing:true};
      const {rows:[generation]}=await tx.query('SELECT count(*)::int AS count FROM project_erasure_receipts WHERE project_id=$1',[req.params.id]);
      return {report:reportObject(row),erasureGeneration:Number(generation.count)};
    });
    if(initialContext.denied)return res.status(initialContext.denied.status).json({error:initialContext.denied.error});if(initialContext.missing)return res.status(404).json({error:'Report not found'});
    const initial=initialContext.report;
    let document;
    try { document=await composeReport({project:req.project,draft:initial.draft,overviewProvider:overview}); }
    catch(error) { if(error instanceof ReportInputError||error.status===400)return res.status(400).json({error:error.message});throw error; }
    const result=await db.transaction(async tx=>{
      const {rows:[project]}=await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);const denied=projectAccessFailure(await readProjectPermissions(tx,project,req.user),'configure');if(denied)return {denied};
      const {rows:[current]}=await tx.query('SELECT * FROM report_drafts WHERE project_id=$1 AND id=$2 FOR UPDATE',[req.params.id,req.params.reportId]);if(!current)return {missing:true};
      const {rows:[generation]}=await tx.query('SELECT count(*)::int AS count FROM project_erasure_receipts WHERE project_id=$1',[req.params.id]);
      if(Number(generation.count)!==initialContext.erasureGeneration)return {conflict:true,reason:'Project analytics changed while the report was being generated.',current:reportObject(current)};
      if(current.version!==initial.version)return {conflict:true,reason:'Report changed while it was being generated.',current:reportObject(current)};
      const id=randomUUID(),{rows:[row]}=await tx.query('INSERT INTO report_snapshots(id,project_id,report_id,report_version,document,generated_by) VALUES($1,$2,$3,$4,$5::jsonb,$6) RETURNING *',[id,req.params.id,req.params.reportId,current.version,JSON.stringify(document),req.user.id]);
      await projectNotifications.publish(tx,{type:'report-ready',projectId:project.id,reportId:req.params.reportId,snapshotId:id});
      return {snapshot:snapshotObject(row)};
    });
    if(result.denied)return res.status(result.denied.status).json({error:result.denied.error});if(result.missing)return res.status(404).json({error:'Report not found'});if(result.conflict)return res.status(409).json({error:result.reason,report:result.current});res.status(201).json({snapshot:result.snapshot});
  });
  app.get('/api/projects/:id/reports/:reportId/snapshots',requireAuth,access,async(req,res)=>{
    try { const query=parseReportListQuery(req.query),report=await reportDraftForRoute(req.project.id,req.params.reportId);if(!report)return res.status(404).json({error:'Report not found'});const count=(await db.query('SELECT count(*)::int AS total FROM report_snapshots WHERE project_id=$1 AND report_id=$2',[req.project.id,req.params.reportId])).rows[0].total;const {rows}=await db.query('SELECT * FROM report_snapshots WHERE project_id=$1 AND report_id=$2 ORDER BY generated_at DESC,id DESC LIMIT $3 OFFSET $4',[req.project.id,req.params.reportId,query.limit,query.offset]);res.json({reportId:req.params.reportId,total:Number(count),offset:query.offset,nextOffset:query.offset+rows.length<Number(count)?query.offset+rows.length:null,snapshots:rows.map(snapshotObject)}); }
    catch(error) { if(error instanceof ReportInputError)return res.status(error.status).json({error:error.message});throw error; }
  });
  app.get('/api/projects/:id/reports/:reportId/snapshots/:snapshotId',requireAuth,access,async(req,res)=>{const report=await reportDraftForRoute(req.project.id,req.params.reportId);if(!report)return res.status(404).json({error:'Report not found'});const {rows:[row]}=await db.query('SELECT * FROM report_snapshots WHERE project_id=$1 AND report_id=$2 AND id=$3',[req.project.id,req.params.reportId,req.params.snapshotId]);if(!row)return res.status(404).json({error:'Snapshot not found'});res.json({snapshot:snapshotObject(row)});});
  app.get('/api/projects/:id/reports/:reportId/snapshots/:snapshotId/export',requireAuth,access,async(req,res)=>{
    try {
      const format=Array.isArray(req.query.format)?null:(req.query.format ?? 'json');
      const {rows:[row]}=await db.query('SELECT * FROM report_snapshots WHERE project_id=$1 AND report_id=$2 AND id=$3',[req.project.id,req.params.reportId,req.params.snapshotId]);
      if(!row)return res.status(404).json({error:'Snapshot not found'});
      const output=exportReportSnapshot(typeof row.document==='string'?JSON.parse(row.document):row.document,format);res.setHeader('Content-Disposition',`attachment; filename="curve-report-${row.id}.${format}"`);res.type(output.contentType);res.send(output.body);
    } catch(error) { if(error instanceof ReportExportError)return res.status(error.status).json({error:error.message});throw error; }
  });
  app.post('/api/projects/:id/reports/:reportId/snapshots/:snapshotId/shares',requireAuth,access,async(req,res)=>{
    try {
      const request=validateShareRequest(req.body),now=new Date(),result=await db.transaction(async tx=>{
        const {rows:[project]}=await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);const denied=projectAccessFailure(await readProjectPermissions(tx,project,req.user),'configure');if(denied)return {denied};
        const {rows:[snapshot]}=await tx.query('SELECT * FROM report_snapshots WHERE project_id=$1 AND report_id=$2 AND id=$3 FOR UPDATE',[req.params.id,req.params.reportId,req.params.snapshotId]);if(!snapshot)return {missing:true};
        const token=createShareToken({now,expiresInHours:request.expiresInHours});const id=randomUUID();
        const {rows:[share]}=await tx.query('INSERT INTO report_snapshot_shares(id,project_id,report_id,snapshot_id,token_hash,created_by,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[id,req.params.id,req.params.reportId,req.params.snapshotId,token.hash,req.user.id,token.expiresAt]);return {share:sanitizeShare(share),token:token.token};
      });
      if(result.denied)return res.status(result.denied.status).json({error:result.denied.error});if(result.missing)return res.status(404).json({error:'Snapshot not found'});res.status(201).json({share:result.share,token:result.token});
    } catch(error) { if(error instanceof ReportShareError)return res.status(error.status).json({error:error.message});throw error; }
  });
  app.get('/api/projects/:id/reports/:reportId/snapshots/:snapshotId/shares',requireAuth,access,async(req,res)=>{
    try { const query=parseReportListQuery(req.query),snapshot=await db.query('SELECT id FROM report_snapshots WHERE project_id=$1 AND report_id=$2 AND id=$3',[req.project.id,req.params.reportId,req.params.snapshotId]);if(!snapshot.rows[0])return res.status(404).json({error:'Snapshot not found'});const {rows}=await db.query('SELECT * FROM report_snapshot_shares WHERE project_id=$1 AND report_id=$2 AND snapshot_id=$3 ORDER BY created_at DESC,id DESC LIMIT $4 OFFSET $5',[req.project.id,req.params.reportId,req.params.snapshotId,query.limit,query.offset]);const {rows:[{total}]}=await db.query('SELECT count(*)::int AS total FROM report_snapshot_shares WHERE project_id=$1 AND report_id=$2 AND snapshot_id=$3',[req.project.id,req.params.reportId,req.params.snapshotId]);res.json({snapshotId:req.params.snapshotId,total:Number(total),offset:query.offset,nextOffset:query.offset+rows.length<Number(total)?query.offset+rows.length:null,shares:rows.map(sanitizeShare)}); }
    catch(error) { if(error instanceof ReportShareError||error instanceof ReportInputError)return res.status(error.status).json({error:error.message});throw error; }
  });
  app.delete('/api/projects/:id/reports/:reportId/snapshots/:snapshotId/shares/:shareId',requireAuth,access,async(req,res)=>{
    const result=await db.transaction(async tx=>{const {rows:[project]}=await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);const denied=projectAccessFailure(await readProjectPermissions(tx,project,req.user),'configure');if(denied)return {denied};const {rows:[share]}=await tx.query('SELECT * FROM report_snapshot_shares WHERE id=$1 AND project_id=$2 AND report_id=$3 AND snapshot_id=$4 FOR UPDATE',[req.params.shareId,req.params.id,req.params.reportId,req.params.snapshotId]);if(!share)return {missing:true};const {rows:[revoked]}=await tx.query('UPDATE report_snapshot_shares SET revoked_at=COALESCE(revoked_at,now()) WHERE id=$1 RETURNING *',[share.id]);return {share:revoked};});
    if(result.denied)return res.status(result.denied.status).json({error:result.denied.error});if(result.missing)return res.status(404).json({error:'Share not found'});res.json({revoked:true,share:sanitizeShare(result.share)});
  });
  app.get('/api/shared-reports/:token',async(req,res)=>{
    try { const token=validateShareToken(req.params.token),tokenHash=hash(token);const {rows:[row]}=await db.query(`SELECT snap.document FROM report_snapshot_shares share JOIN report_snapshots snap ON snap.id=share.snapshot_id AND snap.project_id=share.project_id AND snap.report_id=share.report_id WHERE share.token_hash=$1 AND share.revoked_at IS NULL AND share.expires_at>now()`,[tokenHash]);if(!row)return res.status(404).json({error:'Shared report not found'});res.json(validateReportDocument(typeof row.document==='string'?JSON.parse(row.document):row.document)); }
    catch(error) { if(error instanceof ReportShareError)return res.status(404).json({error:'Shared report not found'});throw error; }
  });
  app.post('/api/projects/:id/approve', requireAuth, async (req,res) => {
    try {
      const result = await db.transaction(async tx => {
        const {rows:[current]} = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
        const decision = approveEnrollment(current,{role:req.user.role});
        if (!decision.changed) return {project:cleanProject(current)};
        const {rows:[updated]} = await tx.query("UPDATE projects SET enrollment='approved' WHERE id=$1 RETURNING *",[req.params.id]);
        return {project:cleanProject(updated)};
      });
      return res.json(result);
    } catch (error) {
      if (error instanceof EnrollmentDecisionError) return res.status(error.status).json({error:error.message});
      throw error;
    }
  });
  app.post('/api/projects/:id/web', requireAuth, access, async (req,res) => {
    const denied = projectAccessFailure(req.projectPermissions,'configure');
    if (denied) return res.status(denied.status).json({error:denied.error});
    if (req.project.is_demo) return res.status(400).json({error:'Create a project before connecting web analytics.'});
    if (req.project.enrollment !== 'approved') return res.status(403).json({error:'This project is awaiting operator approval.'});
    if (!umamiConfigured()) return res.status(503).json({error:'The operator has not configured the web analytics service.'});
    try {
      const result = await db.transaction(async tx => {
        const {rows:[project]} = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.project.id]);
        const denied = projectAccessFailure(await readProjectPermissions(tx,project,req.user),'configure');
        if (denied) return {denied};
        if (project.is_demo) return {denied:{status:400,error:'Create a project before connecting web analytics.'}};
        if (project.enrollment !== 'approved') return {denied:{status:403,error:'This project is awaiting operator approval.'}};
        if (project.umami_website_id) return project;
        const websiteId = await provisionUmami(project);
        const {rows:[updated]} = await tx.query(
          'UPDATE projects SET umami_website_id=$2, manages_umami=true, web_connected_at=now() WHERE id=$1 RETURNING *',
          [project.id,websiteId],
        );
        return updated;
      });
      if (result.denied) return res.status(result.denied.status).json({error:result.denied.error});
      return res.json({project:cleanProject(result)});
    } catch {
      return res.status(502).json({error:'Umami could not provision the website. Check that the project has a valid domain and try again.'});
    }
  });
  app.get('/api/projects/:id/integration',requireAuth,access,async(req,res)=>{
    const id=req.project.id;
    const curveOrigin = publicOrigin || `http://127.0.0.1:${process.env.PORT || 3001}`;
    const script = await trackerSnippet(req.project,curveOrigin);
    res.json({endpoint:`${curveOrigin}/api/otlp/v1/metrics`,script,canProvision:req.projectPermissions.configure && umamiConfigured() && req.project.enrollment === 'approved' && !req.project.is_demo && !req.project.umami_website_id,serverExample:`# Dual export using your OpenTelemetry Collector\n# Keep your existing APM exporter and add Curve to metrics only.\nexporters:\n  otlphttp/curve:\n    endpoint: ${curveOrigin}/api/otlp\n    encoding: proto\n    headers:\n      Authorization: Bearer YOUR_PROJECT_KEY\n# Use DELTA temporality, metric http.server.request.duration,\n# service.name and tenant.id=${id}.\n# Send histogram and not a duplicate counter for the same requests.`,privacyNotes:['Use the pinned Umami frontend script and upgrade intentionally after review.','Raw traces, spans and logs are discarded. Arbitrary OTLP attributes and exemplars are never persisted.','Route normalization strips IDs, addresses, hashes and query strings. Prefer http.route templates.','Use delta metrics over OTLP/HTTP protobuf or JSON. Use the Collector to convert cumulative metrics before export.','Only use a tracker on a domain you administer.'],umamiConfigured:Boolean(process.env.UMAMI_BASE_URL&&req.project.umami_website_id)});
  });
  app.post('/api/projects/:id/keys/rotate',requireAuth,async(req,res)=>{
    const result = await db.transaction(async tx => {
      const {rows:[project]} = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
      const denied = projectAccessFailure(await readProjectPermissions(tx,project,req.user),'manageKeys');
      if (denied) return {denied};
      const credential = createProjectCredential({hashFn:hash});
      await tx.query('UPDATE projects SET key_hash=$2 WHERE id=$1',[project.id,credential.hash]);
      return credential.secret;
    });
    if (result.denied) return res.status(result.denied.status).json({error:result.denied.error});
    res.json({apiKey:result});
  });
  app.delete('/api/projects/:id/keys',requireAuth,async(req,res)=>{
    const exists = await db.transaction(async tx => {
      const {rows:[project]} = await tx.query('SELECT id,owner_id FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
      const denied = projectAccessFailure(await readProjectPermissions(tx,project,req.user),'manageKeys');
      if (denied) return {denied};
      await tx.query('UPDATE projects SET key_hash=NULL WHERE id=$1',[project.id]);
      return true;
    });
    if (exists.denied) return res.status(exists.denied.status).json({error:exists.denied.error});
    res.json({revoked:true});
  });
  const affectedRows = result => Number(result?.rowCount ?? result?.affectedRows ?? 0);
  const eraseProjectData = async (tx, projectId) => {
    const counts = {};
    await tx.query("UPDATE report_schedules SET config=jsonb_set(config,'{enabled}','false'::jsonb),version=version+1,updated_at=now() WHERE project_id=$1",[projectId]);
    counts.reportScheduleRuns=affectedRows(await tx.query('DELETE FROM report_schedule_runs WHERE project_id=$1',[projectId]));
    for (const [key,table] of [['records','records'],['quality','quality'],['instruments','instruments'],['apiDaily','api_daily'],['webDaily','web_daily'],['webQuality','web_quality'],['reportSnapshots','report_snapshots']]) {
      counts[key] = affectedRows(await tx.query(`DELETE FROM ${table} WHERE project_id=$1`,[projectId]));
    }
    Object.assign(counts, await evidenceStore.erase(tx, projectId));
    Object.assign(counts, await projectReadKeys.revokeForErasure(tx, projectId));
    Object.assign(counts, await projectNotifications.erase(tx, projectId));
    Object.assign(counts, await providerIntegrations.erase(tx, projectId));
    return counts;
  };
  app.post('/api/projects/:id/erasure',requireAuth,async(req,res)=>{
    let requested;
    try { requested=validateErasureRequest(req.body,req.params.id); }
    catch(error) { if(error instanceof ErasureRequestError)return res.status(error.status).json({error:error.message});throw error; }
    try {
      const result=await db.transaction(async tx=>{
        const {rows:[project]}=await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
        const denied=projectAccessFailure(await readProjectPermissions(tx,project,req.user),'manageKeys');
        if(denied)return {denied};
        const {rows:[existing]}=await tx.query('SELECT * FROM project_erasure_receipts WHERE project_id=$1 AND request_id=$2',[project.id,requested.requestId]);
        if(existing)return {receipt:sanitizeErasureReceipt(existing),replay:true};
        const plan=buildErasurePlan(project);
        let externalDisposition='not-configured', status='completed';
        if(plan.externalMode==='managed') {
          try { await removeManagedUmami(plan.externalWebsiteId); }
          catch(error) { throw new ErasureProviderError(error); }
          externalDisposition='managed-deleted';
        } else if(plan.externalMode==='external') {
          externalDisposition='pending-external';
          status='pending-external';
        }
        const counts=await eraseProjectData(tx,project.id);
        await tx.query(`UPDATE projects SET key_hash=NULL,web_collection_enabled=false,api_collection_enabled=false,
          umami_website_id=NULL,manages_umami=false,web_connected_at=NULL WHERE id=$1`,[project.id]);
        const {rows:[receipt]}=await tx.query(`
          INSERT INTO project_erasure_receipts(project_id,request_id,completed_at,status,external_website_id,external_disposition,counts)
          VALUES($1,$2,CASE WHEN $3='completed' THEN now() ELSE NULL END,$3,$4,$5,$6::jsonb) RETURNING *
        `,[project.id,requested.requestId,status,plan.externalWebsiteId,externalDisposition,JSON.stringify(counts)]);
        return {receipt:sanitizeErasureReceipt(receipt),replay:false};
      });
      if(result.denied)return res.status(result.denied.status).json({error:result.denied.error});
      const pending=result.receipt.status==='pending-external';
      return res.status(pending?202:200).json({receipt:result.receipt,localErased:true,localErasedAt:result.receipt.createdAt,providerDisposition:result.receipt.externalDisposition,replayed:Boolean(result.replay)});
    } catch(error) {
      if(error instanceof ErasureProviderError)return res.status(502).json({error:error.message});
      throw error;
    }
  });
  app.get('/api/projects/:id/erasure',requireAuth,async(req,res)=>{
    let query;
    try { query=parseErasureQueueQuery(req.query); }
    catch(error) { if(error instanceof ErasureRequestError)return res.status(error.status).json({error:error.message});throw error; }
    const {rows:[project]}=await db.query('SELECT * FROM projects WHERE id=$1',[req.params.id]);
    const denied=projectAccessFailure(await readProjectPermissions(db,project,req.user),'manageKeys');
    if(denied)return res.status(denied.status).json({error:denied.error});
    const filter=query.status ? ' AND status=$2' : '';
    const params=query.status?[project.id,query.status]:[project.id];
    const {rows:[{total}]}=await db.query(`SELECT count(*)::int AS total FROM project_erasure_receipts WHERE project_id=$1${filter}`,params);
    const {rows}=await db.query(`SELECT * FROM project_erasure_receipts WHERE project_id=$1${filter} ORDER BY created_at DESC,request_id DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`,[...params,query.limit,query.offset]);
    res.json({projectId:project.id,total:Number(total),offset:query.offset,nextOffset:query.offset+rows.length<Number(total)?query.offset+rows.length:null,receipts:rows.map(sanitizeErasureReceipt)});
  });
  app.post('/api/projects/:id/erasure/:requestId/confirm-external',requireAuth,operator,async(req,res)=>{
    try { validateExternalConfirmation(req.body,req.params.requestId); }
    catch(error) { if(error instanceof ErasureRequestError)return res.status(error.status).json({error:error.message});throw error; }
    const result=await db.transaction(async tx=>{
      const {rows:[receipt]}=await tx.query('SELECT * FROM project_erasure_receipts WHERE project_id=$1 AND request_id=$2 FOR UPDATE',[req.params.id,req.params.requestId.toLowerCase()]);
      if(!receipt)return {missing:true};
      if(receipt.status==='completed')return {receipt:sanitizeErasureReceipt(receipt),replay:true};
      const {rows:[updated]}=await tx.query(`UPDATE project_erasure_receipts SET status='completed',completed_at=now(),external_disposition='operator-attested' WHERE project_id=$1 AND request_id=$2 RETURNING *`,[req.params.id,req.params.requestId.toLowerCase()]);
      return {receipt:sanitizeErasureReceipt(updated),replay:false};
    });
    if(result.missing)return res.status(404).json({error:'Erasure request not found'});
    res.json({receipt:result.receipt,providerDisposition:result.receipt.externalDisposition,replayed:Boolean(result.replay)});
  });
  app.get('/api/operator/erasure-requests',requireAuth,operator,async(req,res)=>{
    let query;
    try { query=parseErasureQueueQuery(req.query); }
    catch(error) { if(error instanceof ErasureRequestError)return res.status(error.status).json({error:error.message});throw error; }
    const filter=query.status ? ' WHERE status=$1' : '';
    const params=query.status?[query.status]:[];
    const {rows:[{total}]}=await db.query(`SELECT count(*)::int AS total FROM project_erasure_receipts${filter}`,params);
    const {rows}=await db.query(`SELECT * FROM project_erasure_receipts${filter} ORDER BY created_at ASC,project_id ASC,request_id ASC LIMIT $${params.length+1} OFFSET $${params.length+2}`,[...params,query.limit,query.offset]);
    res.json({total:Number(total),offset:query.offset,nextOffset:query.offset+rows.length<Number(total)?query.offset+rows.length:null,requests:rows.map(sanitizeErasureReceipt)});
  });
  app.delete('/api/projects/:id',requireAuth,operator,access,async(req,res)=>{
    if(req.project.is_demo)return res.status(400).json({error:'Demo fixtures cannot be removed.'});
    await db.transaction(async tx=>{
      const {rows:[project]} = await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.project.id]);
      if (!project) return;
      if (project.manages_umami) await removeManagedUmami(project.umami_website_id);
      await tx.query('DELETE FROM records WHERE project_id=$1',[project.id]);
      await tx.query('DELETE FROM quality WHERE project_id=$1',[project.id]);
      await tx.query('DELETE FROM projects WHERE id=$1',[project.id]);
    });
    res.json({deleted:true});
  });
  app.post('/api/operator/read-keys',requireAuth,operator,async(req,res)=>{const id=randomUUID(),apiKey=`cvr_${randomBytes(32).toString('hex')}`;await db.query('INSERT INTO read_keys(id,key_hash) VALUES($1,$2)',[id,hash(apiKey)]);res.status(201).json({id,apiKey,scope:'global:metrics:read'});});
  app.get('/api/operator/read-keys',requireAuth,operator,async(_req,res)=>{
    const {rows} = await db.query('SELECT id,created_at AS "createdAt",revoked FROM read_keys ORDER BY created_at DESC LIMIT 200');
    res.json({keys:rows});
  });
  app.delete('/api/operator/read-keys/:keyId',requireAuth,operator,async(req,res)=>{await db.query('UPDATE read_keys SET revoked=true WHERE id=$1',[req.params.keyId]);res.json({revoked:true});});
  app.get('/api/metrics',async(req,res)=>{const key=req.headers.authorization?.replace(/^Bearer /,'');if(!key)return res.status(401).json({error:'Metrics read key required'});const found=await db.query('SELECT id FROM read_keys WHERE key_hash=$1 AND revoked=false',[hash(key)]);if(!found.rows.length)return res.status(401).json({error:'Invalid read key'});const projects=await db.query("SELECT * FROM projects WHERE enrollment='approved'");const period=reportingPeriod(req.query),options=serviceOptions(req);const items=[];for(const p of projects.rows) {const o=await overview(p,period,options);items.push({project:o.project,metrics:o.metrics,web:{sessions:o.web.sessions},statusCodes:o.statusCodes,sourceStatus:o.sourceStatus,filter:o.filter,apiServices:o.apiServices,apiServiceCoverage:o.apiServiceCoverage});}res.json({filter:apiServiceFilter(options.service),period:{start:period.start.toISOString(),end:period.end.toISOString()},projects:items});});
  async function ingestionAuth(req,res,next) {
    const key=req.headers.authorization?.replace(/^Bearer /,'');if(!key)return res.status(401).json({error:'Project API key required'});
    const rows=await db.query('SELECT * FROM projects WHERE key_hash=$1',[hash(key)]);if(!rows.rows.length)return res.status(401).json({error:'Invalid API key'});req.project=rows.rows[0];
    if(req.project.enrollment !== 'approved') return res.status(403).json({error:'This project is awaiting operator approval.'});
    if(req.project.api_collection_enabled === false) return res.status(403).json({error:'API collection is paused for this project.'});
    const now=Date.now(),bucket=rate.get(req.project.id);if(bucket&&bucket.until>now){bucket.count++;if(bucket.count>120)return res.status(429).json({error:'Rate limit: 120 export requests per minute'});}else rate.set(req.project.id,{count:1,until:now+60000});next();
  }
  app.post('/api/otlp/v1/metrics',ingestionAuth,parseOtlpHttp,async(req,res)=>{
    let parsed;try{parsed=parseOtlp(req.body,req.project.id);}catch(e){await db.query('INSERT INTO quality(project_id,rejected) VALUES($1,1) ON CONFLICT(project_id) DO UPDATE SET rejected=quality.rejected+1',[req.project.id]);return res.status(400).json({error:e.message});}
    let result;
    try { result = await storeMetrics(db, req.project, parsed); }
    catch (error) {
      if (error instanceof CollectionPausedError) return res.status(403).json({error:error.message});
      if (error instanceof ReplayConflict) return res.status(409).json({error:'Conflicting values for an already received HTTP metric interval.'});
      if (!(error instanceof InstrumentConflict)) throw error;
      return res.status(400).json({error:'Conflicting HTTP request instruments. Use one canonical histogram or counter per service/route/status.'});
    }
    if (!result) return res.status(401).json({error:'Project API key is no longer valid'});
    return sendOtlpMetricsResponse(req,res,result,parsed.rejected);
  });
  app.post(['/api/otlp/v1/traces','/api/otlp/v1/logs'],ingestionAuth,(req,res)=>res.json({discarded:true,reason:'Curve persists standardized metrics only; no trace or log content was retained.'}));
  app.post('/api/collect',(req,res)=>res.status(400).json({error:'Use Umami frontend instrumentation for web data, or authenticated OTLP/HTTP for API metrics.'}));
  app.get('/tracker.js',(req,res)=>res.status(410).type('text/javascript').send('/* Curve requires the pinned, locally vendored Umami tracker. See project Integration. */'));
  app.use('/api',(req,res)=>res.status(404).json({error:'API route not found'}));
  if (frontendDevOrigin) {
    app.get('/{*path}', (req, res) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) {
        return res.status(404).json({error: 'API route not found'});
      }
      res.setHeader('Cache-Control', 'no-store');
      res.redirect(302, new URL(req.originalUrl, frontendDevOrigin).href);
    });
  }
  app.use(express.static(resolve('dist'),{index:'index.html',setHeaders:res=>res.setHeader('Cache-Control','no-cache')}));
  app.get('/{*path}',(req,res)=>res.sendFile(resolve('dist/index.html'),err=>{if(err&&!res.headersSent)res.status(404).send('Run npm run dev, or npm run build first.');}));
  app.use((error,req,res,next)=>{if(res.headersSent)return next(error);res.status(error.status||500).json({error:error.type==='entity.too.large'?'Payload too large':error instanceof SyntaxError?'Invalid JSON':error instanceof ReportingPeriodError || error instanceof ApiServiceQueryError || error instanceof ApiEndpointQueryError || error instanceof WebPageQueryError || error instanceof EndpointHistoryQueryError || error instanceof WebTechnologyQueryError || error instanceof WebLiveQueryError?error.message:'Request could not be completed'});});
  return {app,db,runReportSchedules:reportSchedules.runDue,close:async()=>{try{if(ownsAudienceSource) await audienceSource?.close?.();}finally{try{if(ownsBehaviourSource) await behaviourSource?.close?.();}finally{try{if(ownsPagePerformanceSource) await pagePerformanceSource?.close?.();}finally{await db.close();}}}}};
}
