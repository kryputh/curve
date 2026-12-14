import {buildProjectUpdate,ProjectConfigurationError} from './project-configuration.mjs';
import {projectAccessFailure,readProjectPermissions} from './project-access.mjs';

const DAY=86400000;
export const RAW_RETENTION_DAYS=Object.freeze({'8 days':8,'30 days':30,'90 days':90,'1 year':365,'2 years':730});
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
export class WorkspaceSettingsError extends Error {
  constructor(message,status=400,details=null){super(message);this.status=status;this.details=details;}
}
const invalid=message=>{throw new WorkspaceSettingsError(message);};
function clock(now){if(!(now instanceof Date)||!Number.isFinite(now.getTime()))throw new Error('Invalid workspace settings clock.');return now.getTime();}
function storedDate(value){const date=value instanceof Date?value:new Date(value);if(!Number.isFinite(date.getTime()))throw new Error('Invalid raw history watermark.');return date;}

/** Policy boundary only: never evidence that collection was complete after it. */
export function rawRetentionPolicy(project,now=new Date()){
  const time=clock(now),days=project.raw_retention_days??8;
  if(!Object.values(RAW_RETENTION_DAYS).includes(days))throw new Error('Invalid stored raw retention policy.');
  const policyFloor=new Date(time-days*DAY),knownFloor=project.raw_history_floor==null?null:storedDate(project.raw_history_floor);
  return {days,hours:days*24,policyFloor,knownFloor,availableFrom:new Date(Math.max(policyFloor.getTime(),knownFloor?.getTime()??-Infinity))};
}
export function buildWorkspaceSettings(project,now=new Date()){
  const policy=rawRetentionPolicy(project,now),version=project.workspace_settings_version??1;
  if(!Number.isSafeInteger(version)||version<1)throw new Error('Invalid workspace settings version.');
  return {projectId:project.id,scope:'current-project-workspace',version,name:project.name,timeZone:project.display_timezone??'UTC',
    retention:Object.keys(RAW_RETENTION_DAYS).find(label=>RAW_RETENTION_DAYS[label]===policy.days),alerts:project.notifications_enabled??true,excludeBots:true,stripQueries:true,
    retentionPolicy:{rawMetricDays:policy.days,rawAvailableFrom:policy.availableFrom.toISOString(),knownHistoryFloor:policy.knownFloor?.toISOString()??null,
      rawScope:'api-raw-metrics-and-replay-diagnostics',aggregateCalendarMonths:24,aggregateWindows:'UTC',collectionCompleteness:'not-established'}};
}
export function validateWorkspaceSettingsPatch(project,input){
  const allowed=['expectedVersion','name','timeZone','retention','alerts','excludeBots','stripQueries','confirmRetentionReduction'];
  if(!object(input)||Object.keys(input).some(key=>!allowed.includes(key)))invalid('Unsupported workspace settings fields.');
  if(!Number.isSafeInteger(input.expectedVersion)||input.expectedVersion<1||input.expectedVersion>2147483646)invalid('expectedVersion must be a positive integer.');
  const keys=Object.keys(input).filter(key=>!['expectedVersion','confirmRetentionReduction'].includes(key));
  if(!keys.length)invalid('Provide at least one workspace setting.');
  if(Object.hasOwn(input,'confirmRetentionReduction')&&(typeof input.confirmRetentionReduction!=='boolean'||!Object.hasOwn(input,'retention')))invalid('Retention confirmation must be a boolean alongside retention.');
  const patch={};
  for(const field of keys){
    const value=input[field];
    if(field==='name'){
      try{patch.name=buildProjectUpdate(project,{name:value}).name;}catch(error){if(error instanceof ProjectConfigurationError)invalid(error.message);throw error;}
    }else if(field==='timeZone'){
      if(typeof value!=='string'||!value||value.length>128||value.trim()!==value)invalid('Provide a valid display time zone.');
      try{patch.display_timezone=new Intl.DateTimeFormat('en',{timeZone:value}).resolvedOptions().timeZone;}catch{invalid('Provide a valid display time zone.');}
    }else if(field==='retention'){
      if(typeof value!=='string'||!Object.hasOwn(RAW_RETENTION_DAYS,value))invalid('retention must be 8 days, 30 days, 90 days, 1 year or 2 years.');
      patch.raw_retention_days=RAW_RETENTION_DAYS[value];
    }else if(field==='alerts'){
      if(typeof value!=='boolean')invalid('alerts must be a boolean.');patch.notifications_enabled=value;
    }else if(value!==true)invalid(`${field} is a mandatory privacy safeguard and cannot be disabled.`);
  }
  return {expectedVersion:input.expectedVersion,patch,confirmRetentionReduction:input.confirmRetentionReduction===true};
}

export async function initializeWorkspaceSettings(db){
  // Feature columns only. Schema initialization never deletes or backfills data.
  await db.exec(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS display_timezone TEXT NOT NULL DEFAULT 'UTC';
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS workspace_settings_version INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS raw_retention_days INTEGER NOT NULL DEFAULT 8;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS raw_history_floor TIMESTAMPTZ;`);
}

/** Existing project row is the workspace boundary; no new identity or workspace store. */
export function mountWorkspaceSettings({app,db,requireAuth,access,resolveActor,pruneRaw}){
  const noQuery=req=>{if(Object.keys(req.query).length)invalid('Workspace settings accept no query parameters.');};
  const wrap=work=>async(req,res)=>{res.set('Cache-Control','no-store');try{await work(req,res);}catch(error){if(error instanceof WorkspaceSettingsError)return res.status(error.status).json({error:error.message,...(error.details??{})});throw error;}};
  app.get('/api/projects/:id/workspace-settings',requireAuth,access,wrap(async(req,res)=>{
    noQuery(req);res.json(buildWorkspaceSettings(req.project));
  }));
  app.patch('/api/projects/:id/workspace-settings',requireAuth,access,wrap(async(req,res)=>{
    noQuery(req);
    const result=await db.transaction(async tx=>{
      const {rows:[project]}=await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
      const actor=await resolveActor(tx,req.user.id),denied=projectAccessFailure(await readProjectPermissions(tx,project,actor),'manageKeys');
      if(denied)throw new WorkspaceSettingsError(denied.error,denied.status);
      const input=validateWorkspaceSettingsPatch(project,req.body);
      if(input.expectedVersion!==project.workspace_settings_version)throw new WorkspaceSettingsError('Workspace settings changed. Read the current settings and retry.',409,{reason:'version-conflict',currentVersion:project.workspace_settings_version});
      const now=new Date(),before=rawRetentionPolicy(project,now),nextDays=input.patch.raw_retention_days??before.days;
      let impact=null;
      if(nextDays<before.days){
        const cutoff=new Date(now.getTime()-nextDays*DAY).toISOString();
        const {rows:[counts]}=await tx.query("SELECT count(*)::text AS count,min(ts) AS oldest,max(ts) AS newest FROM records WHERE project_id=$1 AND data->>'type'='api' AND ts < $2::timestamptz",[project.id,cutoff]);
        const count=Number(counts.count);if(!Number.isSafeInteger(count))throw new Error('Raw retention impact exceeds safe count range.');
        impact={projectId:project.id,scope:'api-raw-metrics-and-replay-diagnostics',previousDays:before.days,nextDays,cutoff,recordsToDelete:project.is_demo?0:count,
          oldestRecord:!project.is_demo&&counts.oldest?new Date(counts.oldest).toISOString():null,newestRecord:!project.is_demo&&counts.newest?new Date(counts.newest).toISOString():null,aggregateRecordsDeleted:0};
        if(impact.recordsToDelete&&!input.confirmRetentionReduction)throw new WorkspaceSettingsError('Reducing raw retention would delete existing API raw records. Review the impact and confirm this reduction.',409,{reason:'retention-reduction-confirmation-required',impact});
      }
      // Extension keeps the previously effective history boundary. It cannot
      // resurrect expired records or widen reported historical availability.
      if(nextDays>before.days)input.patch.raw_history_floor=before.availableFrom.toISOString();
      const fields=Object.keys(input.patch),assignments=fields.map((field,index)=>`${field}=$${index+2}`);
      const {rows:[updated]}=await tx.query(`UPDATE projects SET ${[...assignments,'workspace_settings_version=workspace_settings_version+1'].join(',')} WHERE id=$1 RETURNING *`,[project.id,...fields.map(field=>input.patch[field])]);
      let deleted=0;
      if(nextDays<before.days&&!project.is_demo){deleted=await pruneRaw(tx,updated,now);const {rows:[after]}=await tx.query('SELECT * FROM projects WHERE id=$1',[project.id]);return {...buildWorkspaceSettings(after,now),retentionChange:{...impact,deletedRecords:deleted}};}
      return {...buildWorkspaceSettings(updated,now),...(impact?{retentionChange:{...impact,deletedRecords:deleted}}:{})};
    });res.json(result);
  }));
}
