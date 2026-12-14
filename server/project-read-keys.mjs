import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {projectAccessFailure,readProjectPermissions} from './project-access.mjs';
import {reportingPeriod} from './reporting-period.mjs';
import {parseEndpointQuery} from './api-endpoints.mjs';

export const PROJECT_READ_KEY_QUOTA=50;
const SCOPES=['metrics:read','evidence:read'],TOKEN=/^cvpr_[a-f0-9]{64}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const hash=value=>createHash('sha256').update(value).digest('hex'),day=86400000;
export class ProjectReadKeyError extends Error {constructor(message,status=400){super(message);this.status=status;}}
const fail=(message,status=400)=>{throw new ProjectReadKeyError(message,status);};
const object=value=>value && typeof value === 'object' && !Array.isArray(value);
function date(value){if(!(value instanceof Date)||!Number.isFinite(value.getTime()))throw new Error('Invalid read-key clock.');return value;}
function scopes(value) {
  if(!Array.isArray(value)||!value.length||value.length>2||new Set(value).size!==value.length||value.some(scope=>!SCOPES.includes(scope)))fail('Use unique metrics:read and/or evidence:read scopes.');
  return SCOPES.filter(scope=>value.includes(scope));
}
export function validateProjectReadKey(input,now=new Date()) {
  date(now);
  if(!object(input)||Object.keys(input).some(key=>!['name','scopes','expiresInDays'].includes(key)))fail('Unsupported project read-key fields.');
  if(typeof input.name!=='string'||!input.name.isWellFormed()||!input.name.trim()||input.name.length>80||/[\u0000-\u001f\u007f]/.test(input.name))fail('Read-key name must contain 1-80 printable characters.');
  const lifetime=input.expiresInDays===undefined?90:input.expiresInDays;
  if(!Number.isSafeInteger(lifetime)||lifetime<1||lifetime>365)fail('expiresInDays must be an integer from 1 to 365.');
  return {name:input.name.trim(),scopes:scopes(input.scopes),expiresAt:new Date(now.getTime()+lifetime*day).toISOString()};
}
export function createProjectReadCredential({randomBytesFn=randomBytes}={}) {
  const bytes=randomBytesFn(32);
  if(!(bytes instanceof Uint8Array)||bytes.length!==32)throw new Error('Read-key generator must return 32 random bytes.');
  const token='cvpr_'+Buffer.from(bytes).toString('hex');return {token,hash:hash(token)};
}
export function projectReadBearerContext(header){return typeof header==='string'&&/^Bearer\s+cvpr_/i.test(header);}
function bearer(header){const found=typeof header==='string'&&/^Bearer (cvpr_[a-f0-9]{64})$/.exec(header);if(!found||!TOKEN.test(found[1]))fail('Project read key required.',401);return found[1];}
export function parseReadKeyListQuery(query={}) {
  if(!object(query)||Object.keys(query).some(key=>!['limit','offset'].includes(key)))fail('Unsupported read-key list parameter.');
  const integer=(field,fallback,min,max)=>{const value=query[field];if(value===undefined)return fallback;if(!['number','string'].includes(typeof value)||! /^(0|[1-9]\d*)$/.test(String(value)))fail('Invalid read-key pagination.');const n=Number(value);if(!Number.isSafeInteger(n)||n<min||n>max)fail('Invalid read-key pagination.');return n;};
  return {limit:integer('limit',50,1,50),offset:integer('offset',0,0,100000)};
}
function metadata(row,now) {
  return {id:row.id,projectId:row.project_id,name:row.name,scopes:row.scopes,createdAt:new Date(row.created_at).toISOString(),expiresAt:new Date(row.expires_at).toISOString(),revokedAt:row.revoked_at?new Date(row.revoked_at).toISOString():null,status:row.revoked_at?'revoked':new Date(row.expires_at)<=now?'expired':'active'};
}
export function projectReadMetrics(overview) {
  // Explicit output allowlist excludes raw recentEvents, quality diagnostics and identities.
  return Object.fromEntries(['project','period','days','filter','metrics','web','sourceStatus','series','hourlySeries','hourlyStatus','pages','endpoints','apiServices','apiServiceCoverage','statusCodes'].filter(key=>Object.hasOwn(overview,key)).map(key=>[key,overview[key]]));
}
function machineQuery(query) {
  if(!object(query)||Object.keys(query).some(key=>!['days','from','to','service'].includes(key)))fail('Unsupported project read parameter.');
  const parsed=parseEndpointQuery(query);return {period:reportingPeriod(query),service:parsed.service};
}

/** Validate capability at request start; no req.user or account-wide authority is fabricated. */
export async function authenticateProjectReadKey(db,projectId,tokenHeader,scope,now=new Date()) {
  date(now);const token=bearer(tokenHeader);
  const {rows:[row]}=await db.query('SELECT * FROM project_read_keys WHERE key_hash=$1',[hash(token)]);
  if(!row||row.revoked_at||!Number.isFinite(new Date(row.expires_at).getTime())||new Date(row.expires_at)<=now)fail('Invalid project read key.',401);
  if(row.project_id!==projectId)fail('Project not found',404);
  let storedScopes;try{storedScopes=scopes(row.scopes);}catch{fail('Invalid project read key.',401);}
  if(!storedScopes.includes(scope))fail('Project read scope required.',403);
  const {rows:[project]}=await db.query('SELECT * FROM projects WHERE id=$1',[row.project_id]);
  if(!project)fail('Project not found',404);
  return project;
}

export async function mountProjectReadKeys({app,db,requireAuth,access,resolveActor,overview,evidence}) {
  await db.exec(`CREATE TABLE IF NOT EXISTS project_read_keys (
    id TEXT PRIMARY KEY,project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,scopes JSONB NOT NULL,key_hash TEXT NOT NULL UNIQUE,
    created_by TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL,expires_at TIMESTAMPTZ NOT NULL,revoked_at TIMESTAMPTZ,
    CHECK(jsonb_typeof(scopes)='array'),CHECK(expires_at>created_at)
  );CREATE INDEX IF NOT EXISTS project_read_keys_project ON project_read_keys(project_id,created_at,id);`);
  const wrap=work=>async(req,res)=>{try{await work(req,res);}catch(error){if(error instanceof ProjectReadKeyError)return res.status(error.status).json({error:error.message});throw error;}};
  const manager=(req,work)=>db.transaction(async tx=>{
    const {rows:[project]}=await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
    const actor=await resolveActor(tx,req.user.id),denied=projectAccessFailure(await readProjectPermissions(tx,project,actor),'manageKeys');
    if(denied)fail(denied.error,denied.status);
    return work(tx,project,actor);
  });
  const noQuery=req=>{if(Object.keys(req.query).length)fail('This action accepts no query parameters.');};
  app.post('/api/projects/:id/read-keys',requireAuth,access,wrap(async(req,res)=>{
    noQuery(req);const now=new Date(),input=validateProjectReadKey(req.body,now);
    const result=await manager(req,async(tx,project,actor)=>{
      const {rows:[quota]}=await tx.query('SELECT count(*)::int AS count FROM project_read_keys WHERE project_id=$1 AND revoked_at IS NULL AND expires_at>$2',[project.id,now.toISOString()]);
      if(quota.count>=PROJECT_READ_KEY_QUOTA)fail('Maximum active project read keys reached.',409);
      const credential=createProjectReadCredential(),id=randomUUID();
      const {rows:[row]}=await tx.query('INSERT INTO project_read_keys(id,project_id,name,scopes,key_hash,created_by,created_at,expires_at) VALUES($1,$2,$3,$4::jsonb,$5,$6,$7,$8) RETURNING *',[id,project.id,input.name,JSON.stringify(input.scopes),credential.hash,actor.id,now.toISOString(),input.expiresAt]);
      return {key:metadata(row,now),token:credential.token};
    });
    res.status(201).json({...result,oneTimeToken:true});
  }));
  app.get('/api/projects/:id/read-keys',requireAuth,access,wrap(async(req,res)=>{
    const parsed=parseReadKeyListQuery(req.query),now=new Date();
    const result=await manager(req,async(tx,project)=>{
      const {rows:[counts]}=await tx.query('SELECT count(*)::int AS total,count(*) FILTER(WHERE revoked_at IS NULL AND expires_at>$2)::int AS active FROM project_read_keys WHERE project_id=$1',[project.id,now.toISOString()]);
      const {rows}=await tx.query('SELECT * FROM project_read_keys WHERE project_id=$1 ORDER BY created_at DESC,id DESC LIMIT $2 OFFSET $3',[project.id,parsed.limit,parsed.offset]);
      return {keys:rows.map(row=>metadata(row,now)),total:counts.total,active:counts.active,quota:PROJECT_READ_KEY_QUOTA,...parsed,nextOffset:parsed.offset+rows.length<counts.total?parsed.offset+rows.length:null};
    });res.json(result);
  }));
  app.delete('/api/projects/:id/read-keys/:keyId',requireAuth,access,wrap(async(req,res)=>{
    noQuery(req);if(!UUID.test(req.params.keyId))fail('Read key not found',404);
    const result=await manager(req,async(tx,project)=>{
      const {rows:[row]}=await tx.query('UPDATE project_read_keys SET revoked_at=COALESCE(revoked_at,$3) WHERE project_id=$1 AND id=$2 RETURNING *',[project.id,req.params.keyId,new Date().toISOString()]);
      if(!row)fail('Read key not found',404);return {key:metadata(row,new Date()),revoked:true};
    });res.json(result);
  }));
  for(const [endpoint,scope]of [['metrics','metrics:read'],['evidence','evidence:read']])app.get(`/api/projects/:id/read/${endpoint}`,wrap(async(req,res)=>{
    const project=await authenticateProjectReadKey(db,req.params.id,req.headers.authorization,scope),parsed=machineQuery(req.query);
    const result=await overview(project,parsed.period,{service:parsed.service});
    res.json(endpoint==='metrics'?projectReadMetrics(result):evidence(result,{generatedAt:new Date()}));
  }));
  return {revokeForErasure:async(tx,projectId)=>{
    const result=await tx.query('UPDATE project_read_keys SET revoked_at=$2 WHERE project_id=$1 AND revoked_at IS NULL',[projectId,new Date().toISOString()]);
    return {projectReadKeysRevoked:Number(result.rowCount??result.affectedRows??0)};
  }};
}
