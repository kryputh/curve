import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {createAccount} from '../server/accounts.mjs';
import {buildProjectNotification,parseNotificationQuery,publishProjectNotification,validateNotificationSettings} from '../server/project-notifications.mjs';

const projectId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',reportId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',snapshotId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const makeDraft=()=>{const day=new Date(Date.now()-86400000).toISOString().slice(0,10);return {title:'Notification report',type:'API reliability',from:day,to:day,web:false,api:true,sections:['API performance'],charts:false,notes:''};};

test('source notification contract has fixed safe content/destinations, strict subject identity and bounded inbox controls',()=>{
  const setup=buildProjectNotification({type:'setup-required',projectId});assert.equal(setup.view,'Integrations');assert.equal(setup.eventKey,'setup-required:'+projectId);
  const report=buildProjectNotification({type:'report-ready',projectId,reportId,snapshotId});assert.equal(report.view,'Reports');assert.equal(report.eventKey,'report-ready:'+snapshotId);assert.deepEqual(report.subject,{kind:'report-snapshot',projectId,reportId,snapshotId});
  assert.equal(buildProjectNotification({type:'setup-required',projectId:'Legacy-Project_1'}).projectId,'Legacy-Project_1');
  for(const value of [null,[],{}, {type:'email',projectId},{type:'setup-required',projectId,url:'https://unsafe.example'},{type:'setup-required',projectId,title:'secret'},{type:'setup-required',projectId:'private@example.com'},{type:'report-ready',projectId,reportId},{type:'report-ready',projectId,reportId,snapshotId,analytics:{visitors:10}}])assert.throws(()=>buildProjectNotification(value),error=>error.status===400);
  assert.deepEqual(parseNotificationQuery({limit:'1',offset:'100000',unread:'true'}),{limit:1,offset:100000,unread:true});
  for(const value of [null,[],{limit:0},{limit:51},{offset:100001},{unread:'yes'},{unread:['true']},{unread:true},{userId:'other'},{sort:'title'}])assert.throws(()=>parseNotificationQuery(value),error=>error.status===400);
  assert.deepEqual(validateNotificationSettings({enabled:false}),{enabled:false});for(const value of [null,{},[],{enabled:0},{enabled:true,userId:'other'}])assert.throws(()=>validateNotificationSettings(value),error=>error.status===400);
});

async function fixture(){
  const application=await createApp({mode:'service',seed:false}),server=application.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,request=(path,{user,token,method='GET',body}={})=>fetch(base+path,{method,headers:{...(user?{Cookie:user.cookie}:{}),...(token?{Authorization:`Bearer ${token}`} : {}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const expect=async(path,status,options)=>{const res=await request(path,options);assert.equal(res.status,status,await res.clone().text());return res;};
  const users={};for(const name of ['owner','viewer','editor','foreign']){await createAccount(application.db,'notice-'+name,'Notification-test-long-password');const login=await expect('/api/auth/login',200,{method:'POST',body:{username:'notice-'+name,password:'Notification-test-long-password'}});users[name]={...(await login.json()).user,cookie:login.headers.get('set-cookie').split(';')[0]};}
  const created=await(await expect('/api/projects',201,{user:users.owner,method:'POST',body:{name:'Notification fixture',domain:'notifications.example'}})).json();
  const path=`/api/projects/${created.project.id}`;
  for(const role of ['viewer','editor'])await expect(`${path}/members/${users[role].id}`,200,{user:users.owner,method:'PUT',body:{role}});
  return {application,users,created,path,expect,request,close:async()=>{await new Promise(resolve=>server.close(resolve));await application.close();}};
}

test('actual project/report events persist once, user read states stay private, and disabled settings suppress future notices',async()=>{
  const f=await fixture(),{application,users,created,path,expect}=f;
  const list=async(user=users.owner,query='')=>(await(await expect(`${path}/notifications${query}`,200,{user})).json());
  try{
    const initial=await list();assert.equal(initial.total,1);assert.equal(initial.unreadCount,1);assert.equal(initial.items[0].type,'setup-required');assert.equal(initial.items[0].view,'Integrations');const setup=initial.items[0];
    await application.db.transaction(tx=>publishProjectNotification(tx,{type:'setup-required',projectId:created.project.id}));assert.equal((await list()).total,1);
    const read=await(await expect(`${path}/notifications/${setup.id}/read`,200,{user:users.viewer,method:'POST'})).json();assert.equal(read.item.read,true);const firstRead=read.item.readAt;
    assert.equal((await(await expect(`${path}/notifications/${setup.id}/read`,200,{user:users.viewer,method:'POST'})).json()).item.readAt,firstRead);assert.equal((await list(users.viewer)).unreadCount,0);assert.equal((await list()).unreadCount,1);
    const saved=await(await expect(`${path}/reports`,201,{user:users.owner,method:'POST',body:{draft:makeDraft()}})).json();
    const generated=await(await expect(`${path}/reports/${saved.report.id}/generate`,201,{user:users.owner,method:'POST'})).json();
    let inbox=await list();assert.equal(inbox.total,2);const ready=inbox.items.find(item=>item.type==='report-ready');assert.equal(ready.view,'Reports');assert.equal(ready.subject.snapshotId,generated.snapshot.id);
    await application.db.transaction(tx=>publishProjectNotification(tx,{type:'report-ready',projectId:created.project.id,reportId:saved.report.id,snapshotId:generated.snapshot.id}));assert.equal((await list()).total,2);
    const page=await list(users.owner,'?limit=1');assert.equal(page.total,2);assert.equal(page.items.length,1);assert.equal(page.nextOffset,1);assert.equal((await list(users.viewer,'?unread=true')).total,1);assert.equal((await list(users.viewer,'?unread=false')).total,1);
    const all=await(await expect(`${path}/notifications/read-all`,200,{user:users.viewer,method:'POST'})).json();assert.equal(all.markedCount,1);assert.equal(all.unreadCount,0);assert.equal((await(await expect(`${path}/notifications/read-all`,200,{user:users.viewer,method:'POST'})).json()).markedCount,0);assert.equal((await list()).unreadCount,2);
    for(const who of [users.viewer,users.editor])await expect(`${path}/notification-settings`,403,{user:who,method:'PATCH',body:{enabled:false}});
    await expect(`${path}/notification-settings`,200,{user:users.owner,method:'PATCH',body:{enabled:false}});assert.equal((await(await expect(`${path}/notification-settings`,200,{user:users.viewer})).json()).enabled,false);
    await expect(`${path}/reports/${saved.report.id}/generate`,201,{user:users.owner,method:'POST'});assert.equal((await list()).total,2);assert.equal((await application.db.query('SELECT count(*)::int AS total FROM report_snapshots WHERE project_id=$1',[created.project.id])).rows[0].total,2);
    await expect(`${path}/notification-settings`,200,{user:users.owner,method:'PATCH',body:{enabled:true}});await expect(`${path}/reports/${saved.report.id}/generate`,201,{user:users.owner,method:'POST'});assert.equal((await list()).total,3);
    for(const query of ['limit=51','unread=maybe','unread=true&unread=false','userId=other'])await expect(`${path}/notifications?${query}`,400,{user:users.owner});await expect(`${path}/notifications/${setup.id}/read`,400,{user:users.owner,method:'POST',body:{userId:users.viewer.id}});
    await expect(`${path}/notifications`,404,{user:users.owner,method:'POST',body:{type:'report-ready',title:'Client cannot publish'}});
    await expect(`${path}/notifications`,404,{user:users.foreign});await expect(`${path}/notifications/${setup.id}/read`,404,{user:users.foreign,method:'POST'});await expect(`${path}/notifications`,401);
    const key=await(await expect(`${path}/read-keys`,201,{user:users.owner,method:'POST',body:{name:'No inbox',scopes:['metrics:read']}})).json();await expect(`${path}/notifications`,401,{token:key.token});
    const erase=await(await expect(`${path}/erasure`,200,{user:users.owner,method:'POST',body:{confirmation:created.project.id}})).json();assert.equal(erase.receipt.counts.projectNotifications,3);assert.equal((await list()).total,0);assert.equal((await application.db.query('SELECT count(*)::int AS total FROM project_notification_reads')).rows[0].total,0);
    await assert.rejects(application.db.transaction(tx=>publishProjectNotification(tx,{type:'report-ready',projectId:created.project.id,reportId:saved.report.id,snapshotId:generated.snapshot.id})),error=>error.status===404);
    await expect(`${path}/notifications/${setup.id}/read`,404,{user:users.owner,method:'POST'});await expect(`${path}/notifications/read-all`,200,{user:users.owner,method:'POST'});assert.equal((await list()).total,0);
    for(const secret of ['event_key','apiKey','key_hash','user_id',created.apiKey,'http://','https://'])assert.equal(JSON.stringify(inbox).includes(secret),false,secret);
  }finally{await f.close();}
});

test('project and snapshot publication failures roll back their source transaction without phantom notices',async()=>{
  const f=await fixture(),{application,users,created,path,expect}=f,native=application.db.transaction.bind(application.db);
  const failPublication=()=>{application.db.transaction=work=>native(tx=>work({query:(sql,params)=>sql.startsWith('INSERT INTO project_notifications')?Promise.reject(new Error('fixture notification storage failure')):tx.query(sql,params)}));};
  try{
    const before=(await application.db.query('SELECT count(*)::int AS total FROM projects')).rows[0].total;
    failPublication();await expect('/api/projects',500,{user:users.owner,method:'POST',body:{name:'Must roll back',domain:'rollback-notice.example'}});application.db.transaction=native;
    assert.equal((await application.db.query('SELECT count(*)::int AS total FROM projects')).rows[0].total,before);
    const saved=await(await expect(`${path}/reports`,201,{user:users.owner,method:'POST',body:{draft:makeDraft()}})).json();
    failPublication();await expect(`${path}/reports/${saved.report.id}/generate`,500,{user:users.owner,method:'POST'});application.db.transaction=native;
    assert.equal((await application.db.query('SELECT count(*)::int AS total FROM report_snapshots WHERE project_id=$1',[created.project.id])).rows[0].total,0);assert.equal((await application.db.query('SELECT count(*)::int AS total FROM project_notifications WHERE project_id=$1',[created.project.id])).rows[0].total,1);
    await assert.rejects(application.db.transaction(tx=>publishProjectNotification(tx,{type:'report-ready',projectId:created.project.id,reportId:saved.report.id,snapshotId})),error=>error.status===404);
  }finally{application.db.transaction=native;await f.close();}
});

test('read markers and settings recheck current membership/actor authority under the project lock',async()=>{
  const f=await fixture(),{application,users,created,path,expect}=f,native=application.db.transaction.bind(application.db);
  try{
    const notice=(await(await expect(`${path}/notifications`,200,{user:users.viewer})).json()).items[0];
    application.db.transaction=async work=>{application.db.transaction=native;await native(async tx=>{await tx.query('SELECT id FROM projects WHERE id=$1 FOR UPDATE',[created.project.id]);await tx.query('DELETE FROM project_members WHERE project_id=$1 AND user_id=$2',[created.project.id,users.viewer.id]);});return native(work);};
    await expect(`${path}/notifications/${notice.id}/read`,404,{user:users.viewer,method:'POST'});assert.equal((await application.db.query('SELECT count(*)::int AS total FROM project_notification_reads')).rows[0].total,0);await expect(`${path}/notifications`,404,{user:users.viewer});
    await expect(`${path}/members/${users.editor.id}`,200,{user:users.owner,method:'PUT',body:{role:'admin'}});
    application.db.transaction=async work=>{application.db.transaction=native;await native(tx=>tx.query("UPDATE project_members SET role='viewer' WHERE project_id=$1 AND user_id=$2",[created.project.id,users.editor.id]));return native(work);};
    await expect(`${path}/notification-settings`,403,{user:users.editor,method:'PATCH',body:{enabled:false}});assert.equal((await application.db.query('SELECT notifications_enabled FROM projects WHERE id=$1',[created.project.id])).rows[0].notifications_enabled,true);
    await expect(`${path}/notifications/${notice.id}/read`,200,{user:users.owner,method:'POST'});
    await application.db.query("UPDATE accounts SET role='operator' WHERE id=$1",[users.owner.id]);await expect(path,200,{user:users.owner,method:'DELETE'});
    assert.equal((await application.db.query('SELECT count(*)::int AS total FROM project_notifications WHERE project_id=$1',[created.project.id])).rows[0].total,0);assert.equal((await application.db.query('SELECT count(*)::int AS total FROM project_notification_reads')).rows[0].total,0);
  }finally{application.db.transaction=native;await f.close();}
});

test('existing synthetic non-UUID project IDs generate real report-ready events without fake startup notices',async()=>{
  const application=await createApp({mode:'local-demo',seed:true}),server=application.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));const base=`http://127.0.0.1:${server.address().port}`;
  try{
    const login=await fetch(base+'/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:'tenant'})}),cookie=login.headers.get('set-cookie').split(';')[0];
    const request=(suffix,method='GET',body)=>fetch(base+'/api/projects/demo-project'+suffix,{method,headers:{Cookie:cookie,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    assert.equal((await(await request('/notifications')).json()).total,0);
    const saved=await request('/reports','POST',{draft:makeDraft()});assert.equal(saved.status,201);const{report}=await saved.json();
    const generated=await request(`/reports/${report.id}/generate`,'POST');assert.equal(generated.status,201,await generated.clone().text());
    const inbox=await(await request('/notifications')).json();assert.equal(inbox.total,1);assert.equal(inbox.items[0].type,'report-ready');assert.equal(inbox.items[0].projectId,'demo-project');
  }finally{await new Promise(resolve=>server.close(resolve));await application.close();}
});
