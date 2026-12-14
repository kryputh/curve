import {randomUUID} from 'node:crypto';
import {projectAccessFailure,readProjectPermissions} from './project-access.mjs';

const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const object=value=>value && typeof value==='object' && !Array.isArray(value);
export class ProjectNotificationError extends Error{constructor(message,status=400){super(message);this.status=status;}}
const fail=(message,status=400)=>{throw new ProjectNotificationError(message,status);};
function id(value){if(typeof value!=='string'||!UUID.test(value))fail('Invalid notification subject.');return value.toLowerCase();}
function projectScope(value){if(typeof value!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(value))fail('Invalid notification project.');return value;}

/** Internal source events only; titles, destinations and descriptions are fixed safe text. */
export function buildProjectNotification(event){
  if(!object(event)||!['setup-required','report-ready'].includes(event.type))fail('Unsupported notification event.');
  const allowed=event.type==='setup-required'?['type','projectId']:['type','projectId','reportId','snapshotId'];
  if(Object.keys(event).some(key=>!allowed.includes(key)))fail('Unsupported notification event fields.');
  const projectId=projectScope(event.projectId);
  if(event.type==='setup-required')return {projectId,eventKey:`setup-required:${projectId}`,type:event.type,title:'Review your collection setup',description:'Configure website and API sources for this project.',view:'Integrations',subject:{kind:'project',projectId}};
  const reportId=id(event.reportId),snapshotId=id(event.snapshotId);
  return {projectId,eventKey:`report-ready:${snapshotId}`,type:event.type,title:'Your report is ready',description:'A generated report snapshot is ready to review.',view:'Reports',subject:{kind:'report-snapshot',projectId,reportId,snapshotId}};
}
export function parseNotificationQuery(query={}){
  if(!object(query)||Object.keys(query).some(key=>!['limit','offset','unread'].includes(key)))fail('Unsupported notification query.');
  const integer=(field,fallback,min,max)=>{const value=query[field];if(value===undefined)return fallback;if(!['string','number'].includes(typeof value)||!/^(0|[1-9]\d*)$/.test(String(value)))fail('Invalid notification pagination.');const number=Number(value);if(!Number.isSafeInteger(number)||number<min||number>max)fail('Invalid notification pagination.');return number;};
  if(query.unread!==undefined&&!['true','false'].includes(query.unread))fail('unread must be true or false.');
  return {limit:integer('limit',50,1,50),offset:integer('offset',0,0,100000),unread:query.unread===undefined?null:query.unread==='true'};
}
export function validateNotificationSettings(input){
  if(!object(input)||Object.keys(input).length!==1||typeof input.enabled!=='boolean')fail('Notification settings accept only enabled: boolean.');
  return {enabled:input.enabled};
}
const notification=row=>({id:row.id,projectId:row.project_id,type:row.event_type,title:row.title,description:row.description,view:row.view,subject:row.subject,createdAt:new Date(row.created_at).toISOString(),read:Boolean(row.read_at),readAt:row.read_at?new Date(row.read_at).toISOString():null});

/** Caller supplies the source transaction; publication rolls back with its source write. */
export async function publishProjectNotification(tx,event){
  const notice=buildProjectNotification(event);
  const {rows:[project]}=await tx.query('SELECT id,notifications_enabled FROM projects WHERE id=$1 FOR UPDATE',[notice.projectId]);
  if(!project)fail('Project not found',404);
  if(!project.notifications_enabled)return {published:false,reason:'notifications-disabled'};
  if(event.type==='report-ready'){
    const {rows:[snapshot]}=await tx.query('SELECT id FROM report_snapshots WHERE project_id=$1 AND report_id=$2 AND id=$3',[notice.projectId,notice.subject.reportId,notice.subject.snapshotId]);
    if(!snapshot)fail('Report snapshot not found',404);
  }
  const {rows:[row]}=await tx.query('INSERT INTO project_notifications(id,project_id,event_key,event_type,title,description,view,subject) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb) ON CONFLICT(project_id,event_key) DO NOTHING RETURNING id',[randomUUID(),notice.projectId,notice.eventKey,notice.type,notice.title,notice.description,notice.view,JSON.stringify(notice.subject)]);
  return {published:Boolean(row),reason:row?null:'event-already-published'};
}

export async function mountProjectNotifications({app,db,requireAuth,access,resolveActor}){
  await db.exec(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS notifications_enabled BOOLEAN NOT NULL DEFAULT true;
    CREATE TABLE IF NOT EXISTS project_notifications(
      id TEXT PRIMARY KEY,project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      event_key TEXT NOT NULL,event_type TEXT NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL,view TEXT NOT NULL,subject JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),UNIQUE(project_id,event_key)
    );CREATE INDEX IF NOT EXISTS project_notifications_inbox ON project_notifications(project_id,created_at,id);
    CREATE TABLE IF NOT EXISTS project_notification_reads(
      notification_id TEXT NOT NULL REFERENCES project_notifications(id) ON DELETE CASCADE,user_id TEXT NOT NULL,
      read_at TIMESTAMPTZ NOT NULL DEFAULT now(),PRIMARY KEY(notification_id,user_id)
    );`);
  const wrap=work=>async(req,res)=>{try{await work(req,res);}catch(error){if(error instanceof ProjectNotificationError)return res.status(error.status).json({error:error.message});throw error;}};
  const locked=(req,action,work)=>db.transaction(async tx=>{
    const {rows:[project]}=await tx.query('SELECT * FROM projects WHERE id=$1 FOR UPDATE',[req.params.id]);
    const actor=await resolveActor(tx,req.user.id),denied=projectAccessFailure(await readProjectPermissions(tx,project,actor),action);
    if(denied)fail(denied.error,denied.status);return work(tx,project,actor);
  });
  const noQuery=req=>{if(Object.keys(req.query).length)fail('This action accepts no query parameters.');};
  const emptyAction=req=>{noQuery(req);if(req.body!==undefined&&(!object(req.body)||Object.keys(req.body).length))fail('Read markers accept no fields.');};
  app.get('/api/projects/:id/notifications',requireAuth,access,wrap(async(req,res)=>{
    const parsed=parseNotificationQuery(req.query);
    const result=await locked(req,'read',async(tx,project,actor)=>{
      const params=[project.id,actor.id];
      const {rows:[counts]}=await tx.query('SELECT count(*)::int AS total,count(*) FILTER(WHERE r.read_at IS NULL)::int AS unread FROM project_notifications n LEFT JOIN project_notification_reads r ON r.notification_id=n.id AND r.user_id=$2 WHERE n.project_id=$1',params);
      const predicate=parsed.unread===null?'':parsed.unread?'AND r.read_at IS NULL':'AND r.read_at IS NOT NULL';
      const {rows}=await tx.query(`SELECT n.*,r.read_at FROM project_notifications n LEFT JOIN project_notification_reads r ON r.notification_id=n.id AND r.user_id=$2 WHERE n.project_id=$1 ${predicate} ORDER BY n.created_at DESC,n.id DESC LIMIT $3 OFFSET $4`,[...params,parsed.limit,parsed.offset]);
      const total=parsed.unread===null?counts.total:parsed.unread?counts.unread:counts.total-counts.unread;
      return {projectId:project.id,total,unreadCount:counts.unread,items:rows.map(notification),filter:{unread:parsed.unread},limit:parsed.limit,offset:parsed.offset,nextOffset:parsed.offset+rows.length<total?parsed.offset+rows.length:null};
    });res.json(result);
  }));
  app.post('/api/projects/:id/notifications/:notificationId/read',requireAuth,access,wrap(async(req,res)=>{
    emptyAction(req);if(!UUID.test(req.params.notificationId))fail('Notification not found',404);
    const result=await locked(req,'read',async(tx,project,actor)=>{
      const {rows:[row]}=await tx.query('SELECT * FROM project_notifications WHERE project_id=$1 AND id=$2',[project.id,req.params.notificationId]);
      if(!row)fail('Notification not found',404);
      await tx.query('INSERT INTO project_notification_reads(notification_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[row.id,actor.id]);
      const {rows:[read]}=await tx.query('SELECT read_at FROM project_notification_reads WHERE notification_id=$1 AND user_id=$2',[row.id,actor.id]);return {item:notification({...row,read_at:read.read_at})};
    });res.json(result);
  }));
  app.post('/api/projects/:id/notifications/read-all',requireAuth,access,wrap(async(req,res)=>{
    emptyAction(req);const result=await locked(req,'read',async(tx,project,actor)=>{
      const rows=await tx.query('INSERT INTO project_notification_reads(notification_id,user_id) SELECT id,$2 FROM project_notifications WHERE project_id=$1 ON CONFLICT DO NOTHING',[project.id,actor.id]);
      return {markedCount:Number(rows.rowCount??rows.affectedRows??0),unreadCount:0};
    });res.json(result);
  }));
  app.get('/api/projects/:id/notification-settings',requireAuth,access,wrap(async(req,res)=>{
    noQuery(req);res.json({projectId:req.project.id,enabled:req.project.notifications_enabled});
  }));
  app.patch('/api/projects/:id/notification-settings',requireAuth,access,wrap(async(req,res)=>{
    noQuery(req);const input=validateNotificationSettings(req.body);
    const result=await locked(req,'manageKeys',async(tx,project)=>{await tx.query('UPDATE projects SET notifications_enabled=$2,workspace_settings_version=workspace_settings_version+1 WHERE id=$1',[project.id,input.enabled]);return {projectId:project.id,...input};});res.json(result);
  }));
  return {publish:publishProjectNotification,erase:async(tx,projectId)=>{const result=await tx.query('DELETE FROM project_notifications WHERE project_id=$1',[projectId]);return {projectNotifications:Number(result.rowCount??result.affectedRows??0)};}};
}
