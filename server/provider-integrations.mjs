import {createCipheriv,createDecipheriv,randomBytes,randomUUID} from 'node:crypto';
import {projectAccessFailure,readProjectPermissions} from './project-access.mjs';

export const PROVIDERS=Object.freeze(['github','slack','datadog']);
export const DATADOG_SITES=Object.freeze({us1:'https://api.datadoghq.com',us3:'https://api.us3.datadoghq.com',us5:'https://api.us5.datadoghq.com',eu:'https://api.datadoghq.eu',ap1:'https://api.ap1.datadoghq.com',ap2:'https://api.ap2.datadoghq.com',uk1:'https://api.uk1.datadoghq.com'});
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
export class ProviderIntegrationError extends Error {constructor(message,status=400,reason=null){super(message);this.status=status;this.reason=reason;}}
const fail=(message,status=400,reason=null)=>{throw new ProviderIntegrationError(message,status,reason);};
const unavailable=reason=>fail('Provider request is unavailable.',503,reason);
const NOTICE_TEXT=Object.freeze({'setup-required':'Curve: collection setup needs review. Open Curve to review it.','report-ready':'Curve: a report is ready. Open Curve to review it.'});
function providerId(value){if(!PROVIDERS.includes(value))fail('Unsupported provider.');return value;}
function exact(value,keys){if(!object(value)||Object.keys(value).some(key=>!keys.includes(key)))fail('Unsupported provider fields.');}
function version(value){if(!Number.isSafeInteger(value)||value<0||value>2147483646)fail('expectedVersion must be a nonnegative integer.');return value;}
function secret(value){if(typeof value!=='string'||!/^[A-Za-z0-9_.-]{20,512}$/.test(value)||/^(?:crv?_preview|cv_|cvr_)/i.test(value))fail('Provide a real provider credential; preview collection keys are not provider credentials.');return value;}
export function validateProviderConfig(provider,input){
  providerId(provider);
  if(provider==='github'){
    exact(input,['owner','repo']);if(typeof input.owner!=='string'||!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(input.owner)||typeof input.repo!=='string'||!/^[A-Za-z0-9_.-]{1,100}$/.test(input.repo)||['.','..'].includes(input.repo)||input.repo.endsWith('.git'))fail('Provide a GitHub owner and repository name.');
    return {owner:input.owner,repo:input.repo};
  }
  if(provider==='datadog'){exact(input,['site']);if(!Object.hasOwn(DATADOG_SITES,input.site))fail('Select an allowlisted Datadog site.');return {site:input.site};}
  exact(input,[]);return {};
}
export function validateProviderCredentials(provider,input){
  providerId(provider);
  if(provider==='github'){exact(input,['token']);return {token:secret(input.token)};}
  if(provider==='datadog'){exact(input,['apiKey','applicationKey']);return {apiKey:secret(input.apiKey),applicationKey:secret(input.applicationKey)};}
  exact(input,['webhookUrl']);
  if(typeof input.webhookUrl!=='string'||!/^https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]{8,32}\/B[A-Z0-9]{8,32}\/[A-Za-z0-9]{16,128}$/.test(input.webhookUrl))fail('Provide a Slack incoming webhook on hooks.slack.com.');
  return {webhookUrl:input.webhookUrl};
}
export function validateProviderPatch(provider,input){
  providerId(provider);exact(input,['expectedVersion','config','credentials','enabled']);version(input.expectedVersion);
  if(!['config','credentials','enabled'].some(key=>Object.hasOwn(input,key)))fail('Provide at least one provider setting.');
  const result={expectedVersion:input.expectedVersion};
  if(Object.hasOwn(input,'config'))result.config=validateProviderConfig(provider,input.config);
  if(Object.hasOwn(input,'credentials'))result.credentials=validateProviderCredentials(provider,input.credentials);
  if(Object.hasOwn(input,'enabled')){if(typeof input.enabled!=='boolean')fail('enabled must be a boolean.');result.enabled=input.enabled;}
  return result;
}
export function parseProviderPage(input={}){
  exact(input,['page','limit']);
  const number=(value,fallback,max)=>{if(value===undefined)return fallback;if(typeof value==='string'&&/^[1-9]\d*$/.test(value))value=Number(value);if(!Number.isSafeInteger(value)||value<1||value>max)fail('Invalid provider page or limit.');return value;};
  return {page:number(input.page,1,1000),limit:number(input.limit,20,30)};
}

/** AES-GCM binds each encrypted credential to exactly one project and provider. */
export function createProviderCredentialVault(encodedKey){
  let key=null;
  if(typeof encodedKey==='string'&&/^[A-Za-z0-9+/]{43}=$/.test(encodedKey)){const decoded=Buffer.from(encodedKey,'base64');if(decoded.length===32&&decoded.toString('base64')===encodedKey)key=decoded;}
  const requireKey=()=>{if(!key)fail('Provider credential encryption is not configured.',503,'encryption-key-unavailable');};
  return {available:Boolean(key),requireKey,
    seal(projectId,provider,credentials){requireKey();const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);cipher.setAAD(Buffer.from(JSON.stringify([projectId,provider])));const encrypted=Buffer.concat([cipher.update(JSON.stringify(credentials),'utf8'),cipher.final()]);return ['v1',nonce.toString('base64'),cipher.getAuthTag().toString('base64'),encrypted.toString('base64')].join('.');},
    open(projectId,provider,value){requireKey();try{const [format,nonce,tag,ciphertext,...extra]=value.split('.');if(format!=='v1'||extra.length)throw new Error();const decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(nonce,'base64'));decipher.setAAD(Buffer.from(JSON.stringify([projectId,provider])));decipher.setAuthTag(Buffer.from(tag,'base64'));return validateProviderCredentials(provider,JSON.parse(Buffer.concat([decipher.update(Buffer.from(ciphertext,'base64')),decipher.final()]).toString('utf8')));}catch{fail('Provider credentials cannot be decrypted.',503,'credential-decryption-failed');}}
  };
}
function text(value,max=200,{nullable=false}={}){if(nullable&&(value===null||value===undefined))return null;if(typeof value!=='string'||value.length>max||/[\u0000-\u001f\u007f]/.test(value))unavailable('malformed-response');return value;}
function id(value){if(Number.isSafeInteger(value)&&value>=0)return String(value);if(typeof value==='string'&&/^\d{1,20}$/.test(value))return value;unavailable('malformed-response');}
function date(value,nullable=false){if(nullable&&(value===null||value===undefined))return null;if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value))unavailable('malformed-response');const time=new Date(value),canonical=value.includes('.')?value.replace(/\.(\d{1,3})Z$/,(_m,d)=>'.'+d.padEnd(3,'0')+'Z'):value.replace('Z','.000Z');if(!Number.isFinite(time.getTime())||time.toISOString()!==canonical)unavailable('malformed-response');return time.toISOString();}
function boolean(value){if(typeof value!=='boolean')unavailable('malformed-response');return value;}
function records(payload,limit){if(!Array.isArray(payload)||payload.length>limit||payload.some(item=>!object(item)))unavailable('malformed-response');return payload;}
function redact(value,secrets){if(typeof value==='string'){for(const secret of secrets)if(secret)value=value.split(secret).join('[redacted]');return value;}if(Array.isArray(value))return value.map(item=>redact(item,secrets));if(object(value))return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,redact(item,secrets)]));return value;}
export function projectGitHubResults({deployments,releases,page=1,limit=20}){
  const deploymentItems=records(deployments,limit).map(row=>({id:id(row.id),sha:text(row.sha,64),ref:text(row.ref,255),environment:text(row.environment,255),createdAt:date(row.created_at),updatedAt:date(row.updated_at),status:null}));
  if(deploymentItems.some(row=>!/^[a-f0-9]{40,64}$/.test(row.sha)))unavailable('malformed-response');
  const releaseItems=records(releases,limit).map(row=>({id:id(row.id),tagName:text(row.tag_name,255),name:text(row.name,255,{nullable:true}),draft:boolean(row.draft),prerelease:boolean(row.prerelease),createdAt:date(row.created_at),publishedAt:date(row.published_at,true)}));
  return {scope:'configured-repository',deployments:deploymentItems,releases:releaseItems,pagination:{page,limit,deploymentsMayHaveMore:deploymentItems.length===limit,releasesMayHaveMore:releaseItems.length===limit},limitations:['Deployments are deployment requests, not confirmed deployment success; deployment statuses are not fetched.','Only this bounded page is returned; no total, adoption, traffic or payment volume is inferred.']};
}
export function projectDatadogResults(payload,{page=1,limit=20}={}){
  if(!object(payload))unavailable('malformed-response');
  const statuses=['Alert','Ignored','No Data','OK','Skipped','Unknown','Warn'];
  const monitors=records(payload.monitors,limit).map(row=>{const status=row.status??null;if(status!==null&&!statuses.includes(status))unavailable('malformed-response');return {id:id(row.id),name:text(row.name,255),type:text(row.type,100,{nullable:true}),status};});
  return {scope:'configured-datadog-account-monitor-page',monitors,pagination:{page,limit,mayHaveMore:monitors.length===limit},limitations:['Monitor status is an observed provider state, not infrastructure telemetry collection or proof of project attribution.','Names, monitor IDs, type and status only; queries, notification handles, creators and tags are omitted.']};
}
function testOrigins(overrides={}){exact(overrides,PROVIDERS);return Object.fromEntries(Object.entries(overrides).map(([provider,origin])=>{try{const url=new URL(origin);if(url.origin!==origin||!['http:','https:'].includes(url.protocol)||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||url.username||url.password)throw new Error();return [provider,origin];}catch{throw new Error('Provider test origins must be loopback origins.');}}));}
async function bodyText(response){
  const cap=1024*1024,length=response.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>cap)){await response.body?.cancel();unavailable(Number(length)>cap?'source-response-too-large':'malformed-response');}
  const reader=response.body?.getReader();if(!reader)unavailable('malformed-response');const chunks=[];let bytes=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>cap)unavailable('source-response-too-large');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  return Buffer.concat(chunks).toString('utf8');
}
export function createProviderAdapter({origins,timeoutMs=5000}={}){
  const overrides=testOrigins(origins);if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000)throw new Error('Provider timeout must be 1..5000 ms.');
  return async({provider,config,credentials,page:inputPage={},noticeType})=>{
    validateProviderConfig(provider,config);validateProviderCredentials(provider,credentials);const pagination=parseProviderPage(inputPage),signal=AbortSignal.timeout(timeoutMs);
    if(noticeType!==undefined&&(provider!=='slack'||!Object.hasOwn(NOTICE_TEXT,noticeType)))fail('Unsupported source notification.');
    const request=async(url,options={})=>{
      try{
        const response=await fetch(url,{...options,redirect:'error',signal});
        if(!response.ok){await response.body?.cancel();unavailable(response.status===429||response.status===403&&response.headers.get('x-ratelimit-remaining')==='0'?'rate-limited':[401,403].includes(response.status)?'authentication-or-permission-rejected':response.status===404?'not-found':'upstream-error');}
        const body=await bodyText(response);if(provider==='slack'){if(body.trim()!=='ok')unavailable('malformed-response');return null;}
        if(!['application/json','application/vnd.github+json'].includes(response.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase()))unavailable('malformed-response');
        try{return JSON.parse(body);}catch{unavailable('malformed-response');}
      }catch(error){if(error instanceof ProviderIntegrationError)throw error;unavailable(signal.aborted?'timeout':'unreachable');}
    };
    let result;
    if(provider==='github'){
      const origin=overrides.github??'https://api.github.com',base=`${origin}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`,query=`?per_page=${pagination.limit}&page=${pagination.page}`;
      const options={headers:{Accept:'application/vnd.github+json',Authorization:`Bearer ${credentials.token}`,'X-GitHub-Api-Version':'2026-03-10','User-Agent':'Curve-provider-integration'}};
      const deployments=await request(base+'/deployments'+query,options),releases=await request(base+'/releases'+query,options);result=projectGitHubResults({deployments,releases,...pagination});
    }else if(provider==='datadog'){
      const origin=overrides.datadog??DATADOG_SITES[config.site],options={headers:{Accept:'application/json','DD-API-KEY':credentials.apiKey,'DD-APPLICATION-KEY':credentials.applicationKey}};
      const validation=await request(origin+'/api/v2/validate_keys',options);if(!object(validation)||validation.status!=='ok')unavailable('malformed-response');
      result=projectDatadogResults(await request(origin+`/api/v1/monitor/search?page=${pagination.page-1}&per_page=${pagination.limit}`,options),pagination);
    }else{
      const target=new URL(credentials.webhookUrl),url=overrides.slack?overrides.slack+target.pathname:target.href;
      await request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:noticeType?NOTICE_TEXT[noticeType]:'Curve integration test notification. This message was explicitly requested by a project administrator.'})});
      result={scope:noticeType?'explicit-project-notification':'explicit-test-notification',...(noticeType?{notificationType:noticeType}:{}),delivery:'accepted-by-slack',automaticDelivery:false};
    }
    return {status:'observed',checkedAt:new Date().toISOString(),...redact(result,Object.values(credentials))};
  };
}

const safeRow=(provider,row)=>({provider,version:row?.version??0,configured:Boolean(row?.config),credentialsPresent:Boolean(row?.encrypted_credentials),enabled:row?.enabled??false,config:row?.config??null,
  state:!row?.config?'disconnected':!row.enabled?'paused':row.observation?.status==='unavailable'?'unavailable':row.observation?'observed':'configured-unverified',observation:row?.enabled?row?.observation??null:null,updatedAt:row?.updated_at?new Date(row.updated_at).toISOString():null});

export async function initializeProviderIntegrations(db){
  await db.exec(`CREATE TABLE IF NOT EXISTS project_provider_integrations(
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,provider TEXT NOT NULL CHECK(provider IN ('github','slack','datadog')),
    version INTEGER NOT NULL DEFAULT 1,revision TEXT NOT NULL,attempt_revision TEXT,config JSONB,encrypted_credentials TEXT,enabled BOOLEAN NOT NULL DEFAULT true,
    observation JSONB,updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),PRIMARY KEY(project_id,provider));
    ALTER TABLE project_provider_integrations ADD COLUMN IF NOT EXISTS attempt_revision TEXT;`);
}

export async function mountProviderIntegrations({app,db,requireAuth,access,resolveActor,encryptionKey,origins,timeoutMs}){
  const vault=createProviderCredentialVault(encryptionKey),readProvider=createProviderAdapter({origins,timeoutMs});
  await initializeProviderIntegrations(db);
  const noQuery=req=>{if(Object.keys(req.query).length)fail('Provider actions accept no query parameters.');};
  const wrap=work=>async(req,res)=>{res.set('Cache-Control','no-store');try{await work(req,res);}catch(error){if(error instanceof ProviderIntegrationError)return res.status(error.status).json({error:error.message,...(error.reason?{reason:error.reason}:{})});throw error;}};
  const locked=(req,action,work)=>db.transaction(async tx=>{
    const {rows:[project]}=await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
    const actor=await resolveActor(tx,req.user.id),denied=projectAccessFailure(await readProjectPermissions(tx,project,actor),action);if(denied)fail(denied.error,denied.status);
    const provider=providerId(req.params.provider),{rows:[row]}=await tx.query('SELECT * FROM project_provider_integrations WHERE project_id=$1 AND provider=$2',[project.id,provider]);return work(tx,project,provider,row);
  });
  const assertVersion=(expected,row)=>{version(expected);if(expected!==(row?.version??0))fail('Provider configuration changed. Read the current version and retry.',409,'version-conflict');};
  app.get('/api/projects/:id/integrations',requireAuth,access,wrap(async(req,res)=>{noQuery(req);const {rows}=await db.query('SELECT * FROM project_provider_integrations WHERE project_id=$1',[req.project.id]);res.json({projectId:req.project.id,credentialEncryptionAvailable:vault.available,items:PROVIDERS.map(provider=>safeRow(provider,rows.find(row=>row.provider===provider)))});}));
  app.get('/api/projects/:id/integrations/:provider',requireAuth,access,wrap(async(req,res)=>{noQuery(req);const result=await locked(req,'read',(_tx,_project,provider,row)=>safeRow(provider,row));res.json(result);}));
  app.patch('/api/projects/:id/integrations/:provider',requireAuth,access,wrap(async(req,res)=>{
    noQuery(req);const result=await locked(req,'manageKeys',async(tx,project,provider,row)=>{
      const input=validateProviderPatch(provider,req.body);assertVersion(input.expectedVersion,row);
      const enabled=input.enabled??row?.enabled??true;
      // Pause blocks dispatch without decrypting; credential rotation still needs the key.
      if(enabled||input.credentials)vault.requireKey();
      const config=input.config??row?.config,encrypted=input.credentials?vault.seal(project.id,provider,input.credentials):row?.encrypted_credentials;
      if(!config||enabled&&!encrypted)fail('Configure provider settings and credentials before enabling this integration.');
      validateProviderConfig(provider,config);
      if(enabled||input.config||input.credentials){const credentials=input.credentials??(encrypted?vault.open(project.id,provider,encrypted):null);if(credentials&&Object.values(config).some(value=>Object.values(credentials).some(secret=>value.includes(secret))))fail('Provider configuration must not contain credential text.');}
      const {rows:[saved]}=await tx.query(`INSERT INTO project_provider_integrations(project_id,provider,version,revision,config,encrypted_credentials,enabled) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7)
        ON CONFLICT(project_id,provider) DO UPDATE SET version=EXCLUDED.version,revision=EXCLUDED.revision,config=EXCLUDED.config,encrypted_credentials=EXCLUDED.encrypted_credentials,enabled=EXCLUDED.enabled,observation=NULL,updated_at=now() RETURNING *`,[project.id,provider,(row?.version??0)+1,randomUUID(),JSON.stringify(config),encrypted,enabled]);
      return safeRow(provider,saved);
    });res.json(result);
  }));
  app.post('/api/projects/:id/integrations/:provider/disconnect',requireAuth,access,wrap(async(req,res)=>{
    noQuery(req);exact(req.body,['expectedVersion']);const result=await locked(req,'manageKeys',async(tx,project,provider,row)=>{assertVersion(req.body.expectedVersion,row);if(!row)return safeRow(provider,null);const {rows:[saved]}=await tx.query('UPDATE project_provider_integrations SET encrypted_credentials=NULL,config=NULL,enabled=false,observation=NULL,version=version+1,revision=$3,updated_at=now() WHERE project_id=$1 AND provider=$2 RETURNING *',[project.id,provider,randomUUID()]);return safeRow(provider,saved);});res.json(result);
  }));
  const sourceNotice=async(tx,projectId,notificationId)=>{
    if(typeof notificationId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(notificationId))fail('Project notification not found.',404);
    const {rows:[notice]}=await tx.query('SELECT event_type,subject FROM project_notifications WHERE project_id=$1 AND id=$2',[projectId,notificationId]);
    if(!notice)fail('Project notification not found.',404);
    if(!Object.hasOwn(NOTICE_TEXT,notice.event_type)||!object(notice.subject)||notice.subject.projectId!==projectId)fail('Project notification source is invalid.',503,'invalid-notification-source');
    if(notice.event_type==='report-ready'){
      const {rows}=await tx.query('SELECT id FROM report_snapshots WHERE project_id=$1 AND report_id=$2 AND id=$3',[projectId,notice.subject.reportId,notice.subject.snapshotId]);if(!rows.length)fail('Project notification source not found.',404);
    }
    return notice.event_type;
  };
  const observe=(slack,notice=false)=>wrap(async(req,res)=>{
    noQuery(req);exact(req.body,slack?['expectedVersion','confirmSend']:['expectedVersion','page','limit']);
    if(slack&&req.body.confirmSend!==true)fail('Explicit confirmSend: true is required to send a test notification.');
    if(slack?req.params.provider!=='slack':req.params.provider==='slack')fail('Use the explicit Slack test-notification action.');
    const pagination=slack?{}:parseProviderPage(Object.fromEntries(['page','limit'].filter(key=>Object.hasOwn(req.body,key)).map(key=>[key,req.body[key]])));
    const snapshot=await locked(req,'manageKeys',async(tx,project,provider,row)=>{const noticeType=notice?await sourceNotice(tx,project.id,req.params.notificationId):undefined;assertVersion(req.body.expectedVersion,row);if(!row?.encrypted_credentials||!row.enabled)fail('Provider is disconnected or paused.',409,'provider-inactive');const credentials=vault.open(project.id,provider,row.encrypted_credentials),attempt=randomUUID();await tx.query('UPDATE project_provider_integrations SET attempt_revision=$3 WHERE project_id=$1 AND provider=$2',[project.id,provider,attempt]);return {projectId:project.id,provider,row,credentials,attempt,noticeType,startedAt:new Date().toISOString()};});
    let observation,error;
    try{observation=await readProvider({provider:snapshot.provider,config:snapshot.row.config,credentials:snapshot.credentials,page:pagination,noticeType:snapshot.noticeType});}
    catch(failure){if(!(failure instanceof ProviderIntegrationError))throw failure;error=failure;observation={status:'unavailable',reason:failure.reason,checkedAt:new Date().toISOString(),...(slack?{delivery:'unknown-no-automatic-retry'}:{})};}
    const result=await locked(req,'manageKeys',async(tx,_project,provider,row)=>{
      if(notice)await sourceNotice(tx,snapshot.projectId,req.params.notificationId);
      if(!row?.enabled||row.revision!==snapshot.row.revision||row.version!==snapshot.row.version)fail('Provider configuration changed during the request. Result was discarded.',409,'configuration-changed');
      if(row.attempt_revision!==snapshot.attempt)fail('A newer provider action started. This older result was discarded.',409,'newer-provider-attempt');
      const savedObservation={...observation,...(notice?{notificationId:req.params.notificationId,notificationType:snapshot.noticeType}:{}),startedAt:snapshot.startedAt,configVersion:row.version};const {rows:[saved]}=await tx.query('UPDATE project_provider_integrations SET observation=$3::jsonb WHERE project_id=$1 AND provider=$2 RETURNING *',[snapshot.projectId,provider,JSON.stringify(savedObservation)]);return safeRow(provider,saved);
    });res.status(error?.status??200).json(result);
  });
  app.post('/api/projects/:id/integrations/:provider/refresh',requireAuth,access,observe(false));
  app.post('/api/projects/:id/integrations/:provider/test-notification',requireAuth,access,observe(true));
  app.post('/api/projects/:id/integrations/:provider/notifications/:notificationId/send',requireAuth,access,observe(true,true));
  return {erase:async(tx,projectId)=>{const result=await tx.query('DELETE FROM project_provider_integrations WHERE project_id=$1',[projectId]);return {providerIntegrations:result.rowCount??result.affectedRows};}};
}
