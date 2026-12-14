import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {createAccount} from '../server/accounts.mjs';
import {storeMetrics} from '../server/ingestion.mjs';
import {expireMetrics,readDailyApi} from '../server/rollups.mjs';
import {buildEndpointHistory} from '../server/endpoint-history.mjs';
import {buildWorkspaceSettings,initializeWorkspaceSettings,rawRetentionPolicy,validateWorkspaceSettingsPatch} from '../server/workspace-settings.mjs';

const DAY=86400000,now=new Date('2026-12-04T12:00:00.000Z');
const current={id:'workspace',name:'Workspace',domain:'workspace.example',network:'testnet',workspace_settings_version:1,raw_retention_days:8,display_timezone:'UTC',notifications_enabled:true};
const point=(id,timestamp)=>({id,timestamp,type:'api',source:'server',service:'payments',method:'GET',metric:'http.server.request.count',path:'/payments/:id',status:200,count:2,buckets:[]});
const makeDraft=()=>{const day=new Date(Date.now()-DAY).toISOString().slice(0,10);return {title:'Workspace alerts fixture',type:'API reliability',from:day,to:day,web:false,api:true,sections:['API performance'],charts:false,notes:''};};

test('workspace contract preserves the real eight-day default, fixed privacy and independent display settings',()=>{
  const settings=buildWorkspaceSettings(current,now);assert.equal(settings.scope,'current-project-workspace');assert.equal(settings.retention,'8 days');assert.equal(settings.retentionPolicy.rawMetricDays,8);assert.equal(settings.retentionPolicy.rawAvailableFrom,'2026-11-26T12:00:00.000Z');assert.equal(settings.retentionPolicy.aggregateCalendarMonths,24);assert.equal(settings.retentionPolicy.aggregateWindows,'UTC');assert.equal(settings.timeZone,'UTC');assert.equal(settings.excludeBots,true);assert.equal(settings.stripQueries,true);
  const input=validateWorkspaceSettingsPatch(current,{expectedVersion:1,name:' Renamed ',timeZone:'America/New_York',retention:'90 days',alerts:false,excludeBots:true,stripQueries:true});
  assert.deepEqual(input,{expectedVersion:1,patch:{name:'Renamed',display_timezone:'America/New_York',raw_retention_days:90,notifications_enabled:false},confirmRetentionReduction:false});
  for(const [retention,days] of [['8 days',8],['30 days',30],['90 days',90],['1 year',365],['2 years',730]])assert.equal(validateWorkspaceSettingsPatch(current,{expectedVersion:1,retention}).patch.raw_retention_days,days);
});

test('workspace patches reject unknown fields, coercion, invalid zones and disabling mandatory safeguards',()=>{
  for(const patch of [null,[],{}, {expectedVersion:'1',name:'x'},{expectedVersion:0,name:'x'},{expectedVersion:1.5,name:'x'},{expectedVersion:1},{expectedVersion:1,rawMetricDays:90},{expectedVersion:1,name:''},{expectedVersion:1,name:7},{expectedVersion:1,timeZone:'Not/AZone'},{expectedVersion:1,timeZone:true},{expectedVersion:1,timeZone:' UTC '},{expectedVersion:1,retention:90},{expectedVersion:1,retention:'7 days'},{expectedVersion:1,alerts:1},{expectedVersion:1,excludeBots:false},{expectedVersion:1,stripQueries:false},{expectedVersion:1,stripQueries:'true'},{expectedVersion:1,name:'x',confirmRetentionReduction:true},{expectedVersion:1,retention:'8 days',confirmRetentionReduction:'true'}])assert.throws(()=>validateWorkspaceSettingsPatch(current,patch),error=>error.status===400);
});

test('pure retention/history policy cannot backfill an older floor when retention extends',()=>{
  const project={...current,raw_retention_days:90,raw_history_floor:'2026-11-26T12:00:00.000Z'};
  const policy=rawRetentionPolicy(project,now);assert.equal(policy.policyFloor.toISOString(),'2026-09-05T12:00:00.000Z');assert.equal(policy.availableFrom.toISOString(),'2026-11-26T12:00:00.000Z');
  const old=buildEndpointHistory([],{path:'/payments/:id',day:'2026-11-20'},{now,project});assert.equal(old.rawCoverage.retentionHours,2160);assert.equal(old.rawCoverage.retentionFloor,'2026-11-26T12:00:00.000Z');assert.equal(old.slots[0].state,'outside-raw-retention');assert.equal(old.rawCoverage.queryWindowFullyRetained,false);
  assert.equal(rawRetentionPolicy(project,new Date('2027-04-01T12:00:00Z')).availableFrom.toISOString(),'2027-01-01T12:00:00.000Z');
});

async function fixture(){
  const application=await createApp({mode:'service',seed:false}),server=application.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,request=(path,{user,method='GET',body}={})=>fetch(base+path,{method,headers:{...(user?{Cookie:user.cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const expect=async(path,status,options)=>{const res=await request(path,options);assert.equal(res.status,status,await res.clone().text());return res;};
  const users={};for(const name of ['owner','viewer','editor','admin','foreign','operator']){await createAccount(application.db,'workspace-'+name,'Workspace-test-long-password');if(name==='operator')await application.db.query("UPDATE accounts SET role='operator' WHERE username=$1",['workspace-'+name]);const login=await expect('/api/auth/login',200,{method:'POST',body:{username:'workspace-'+name,password:'Workspace-test-long-password'}});users[name]={...(await login.json()).user,cookie:login.headers.get('set-cookie').split(';')[0]};}
  const created=await(await expect('/api/projects',201,{user:users.owner,method:'POST',body:{name:'Workspace fixture',domain:'workspace.example'}})).json(),path=`/api/projects/${created.project.id}`;
  for(const role of ['viewer','editor','admin'])await expect(`${path}/members/${users[role].id}`,200,{user:users.owner,method:'PUT',body:{role}});
  return {application,users,created,path,expect,request,close:async()=>{await new Promise(resolve=>server.close(resolve));await application.close();}};
}

test('actual workspace settings persist name/timezone, preserve UTC results and enforce read/write roles',async()=>{
  const f=await fixture(),{application,users,path,expect,created}=f;
  try{
    for(const role of ['owner','viewer','editor','admin','operator']){const res=await expect(`${path}/workspace-settings`,200,{user:users[role]});assert.equal(res.headers.get('cache-control'),'no-store');assert.equal((await res.json()).retention,'8 days');}
    await expect(`${path}/workspace-settings`,401);await expect(`${path}/workspace-settings`,404,{user:users.foreign});await expect('/api/projects/missing/workspace-settings',404,{user:users.owner});
    for(const role of ['viewer','editor'])await expect(`${path}/workspace-settings`,403,{user:users[role],method:'PATCH',body:{expectedVersion:1,name:'Denied'}});
    const before=(await application.db.query('SELECT key_hash,owner_id,network,domain,umami_website_id,enrollment FROM projects WHERE id=$1',[created.project.id])).rows[0];
    let state=await(await expect(`${path}/workspace-settings`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:1,name:' Renamed workspace ',timeZone:'Pacific/Auckland',stripQueries:true,excludeBots:true}})).json();assert.equal(state.version,2);assert.equal(state.name,'Renamed workspace');assert.equal(state.timeZone,'Pacific/Auckland');
    assert.equal((await(await expect('/api/projects',200,{user:users.owner})).json()).projects.find(item=>item.id===created.project.id).name,'Renamed workspace');
    const utc=await(await expect(`${path}/endpoint-history?path=%2Fpayments%2F%3Aid&day=2026-12-01`,200,{user:users.viewer})).json();assert.equal(utc.period.start,'2026-12-01T00:00:00.000Z');assert.equal(utc.period.end,'2026-12-02T00:00:00.000Z');
    state=await(await expect(`${path}/workspace-settings`,200,{user:users.admin,method:'PATCH',body:{expectedVersion:2,alerts:false}})).json();assert.equal(state.version,3);assert.equal(state.name,'Renamed workspace');assert.equal(state.timeZone,'Pacific/Auckland');
    state=await(await expect(`${path}/workspace-settings`,200,{user:users.operator,method:'PATCH',body:{expectedVersion:3,alerts:true}})).json();assert.equal(state.version,4);
    assert.deepEqual((await application.db.query('SELECT key_hash,owner_id,network,domain,umami_website_id,enrollment FROM projects WHERE id=$1',[created.project.id])).rows[0],before);
    for(const query of ['?userId=other','?timeZone=UTC'])await expect(`${path}/workspace-settings${query}`,400,{user:users.owner});
    for(const patch of [{expectedVersion:4,stripQueries:false},{expectedVersion:4,excludeBots:false},{expectedVersion:4,timeZone:'invalid-zone'},{expectedVersion:4,alerts:'false'}])await expect(`${path}/workspace-settings`,400,{user:users.owner,method:'PATCH',body:patch});assert.equal((await(await expect(`${path}/workspace-settings`,200,{user:users.viewer})).json()).version,4);
  }finally{await f.close();}
});

test('shared CAS detects overlapping legacy name/alert writes and simultaneous patches',async()=>{
  const f=await fixture(),{users,path,expect,request}=f;
  try{
    await expect(path,200,{user:users.editor,method:'PATCH',body:{name:'Legacy name update'}});
    let state=await(await expect(`${path}/workspace-settings`,200,{user:users.owner})).json();assert.equal(state.version,2);assert.equal(state.name,'Legacy name update');
    let stale=await(await expect(`${path}/workspace-settings`,409,{user:users.owner,method:'PATCH',body:{expectedVersion:1,name:'Stale overwrite'}})).json();assert.equal(stale.reason,'version-conflict');assert.equal(stale.currentVersion,2);
    await expect(`${path}/notification-settings`,200,{user:users.owner,method:'PATCH',body:{enabled:false}});state=await(await expect(`${path}/workspace-settings`,200,{user:users.owner})).json();assert.equal(state.version,3);assert.equal(state.alerts,false);
    stale=await(await expect(`${path}/workspace-settings`,409,{user:users.owner,method:'PATCH',body:{expectedVersion:2,alerts:true}})).json();assert.equal(stale.reason,'version-conflict');
    const writes=await Promise.all(['UTC','Europe/London'].map(timeZone=>request(`${path}/workspace-settings`,{user:users.owner,method:'PATCH',body:{expectedVersion:3,timeZone}})));assert.deepEqual(writes.map(res=>res.status).sort(),[200,409]);
    state=await(await expect(`${path}/workspace-settings`,200,{user:users.owner})).json();assert.equal(state.version,4);assert.equal(state.name,'Legacy name update');assert.equal(state.alerts,false);
  }finally{await f.close();}
});

test('alerts setting suppresses actual future report-ready source events and preserves existing inbox',async()=>{
  const f=await fixture(),{application,users,path,expect,created}=f;
  try{
    const initial=await(await expect(`${path}/notifications`,200,{user:users.owner})).json();assert.equal(initial.total,1);
    const saved=await(await expect(`${path}/reports`,201,{user:users.owner,method:'POST',body:{draft:makeDraft()}})).json();
    await expect(`${path}/workspace-settings`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:1,alerts:false}});
    await expect(`${path}/reports/${saved.report.id}/generate`,201,{user:users.owner,method:'POST'});assert.equal((await(await expect(`${path}/notifications`,200,{user:users.owner})).json()).total,1);assert.equal((await application.db.query('SELECT count(*)::int AS total FROM report_snapshots WHERE project_id=$1',[created.project.id])).rows[0].total,1);
    await expect(`${path}/workspace-settings`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:2,alerts:true}});
    await expect(`${path}/reports/${saved.report.id}/generate`,201,{user:users.owner,method:'POST'});const inbox=await(await expect(`${path}/notifications`,200,{user:users.viewer})).json();assert.equal(inbox.total,2);assert.equal(inbox.items.filter(item=>item.type==='report-ready').length,1);
  }finally{await f.close();}
});

test('retention cleanup uses project policy, preserves aggregates and legacy eight-day default, and initialization never prunes',async()=>{
  const application=await createApp({mode:'development',seed:false});
  try{
    const {db}=application;
    for(const [id,days,demo] of [['eight',8,false],['ninety',90,false],['fixture',8,true]]){
      await db.query("INSERT INTO projects(id,name,domain,network,owner_id,key_hash,raw_retention_days,is_demo) VALUES($1,$1,'retention.example','testnet','local-developer','key',$2,$3)",[id,days,demo]);
      if(!demo)for(const age of [5,20,100]){const record=point(id+'-'+age,new Date(now.getTime()-age*DAY).toISOString());assert.equal((await storeMetrics(db,{id,key_hash:'key'},{records:[record],rejected:0})).accepted,1);}
      else await db.query("INSERT INTO records(id,project_id,ts,data) VALUES('fixture','fixture',$1,$2)",[new Date(now.getTime()-100*DAY).toISOString(),JSON.stringify(point('fixture',new Date(now.getTime()-100*DAY).toISOString()))]);
    }
    await db.query("INSERT INTO records(id,project_id,ts,data) VALUES('web-raw','eight',$1,$2)",[new Date(now.getTime()-100*DAY).toISOString(),JSON.stringify({type:'pageview',path:'/keep'})]);
    const aggregateBefore=await readDailyApi(db,'eight','2026-01-01','2026-12-31');assert.equal(aggregateBefore.length,3);
    const rawBefore=(await db.query('SELECT count(*)::int AS count FROM records')).rows[0].count;await initializeWorkspaceSettings(db);assert.equal((await db.query('SELECT count(*)::int AS count FROM records')).rows[0].count,rawBefore);
    assert.deepEqual(await expireMetrics(db,now),{raw:3,daily:0});
    assert.deepEqual((await db.query('SELECT id FROM records ORDER BY id')).rows.map(row=>row.id),['eight-5','fixture','ninety-20','ninety-5','web-raw']);
    assert.deepEqual(await readDailyApi(db,'eight','2026-01-01','2026-12-31'),aggregateBefore);
    const {rows:[eight]}=await db.query("SELECT * FROM projects WHERE id='eight'");assert.equal(new Date(eight.raw_history_floor).toISOString(),'2026-11-26T12:00:00.000Z');assert.equal(eight.workspace_settings_version,1);
    assert.deepEqual(await expireMetrics(db,new Date('2029-01-01T12:00:00Z')),{raw:3,daily:6});assert.deepEqual(await readDailyApi(db,'eight','2026-01-01','2026-12-31'),[]);
  }finally{await application.close();}
});

test('retention reduction presents concrete scoped impact, requires confirmation and preserves other stores',async()=>{
  const f=await fixture(),{application,users,path,expect,created}=f;
  try{
    const {db}=application;await expect(`${path}/workspace-settings`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:1,retention:'90 days'}});
    const other=await(await expect('/api/projects',201,{user:users.owner,method:'POST',body:{name:'Other retention',domain:'other-retention.example'}})).json();
    await db.query('UPDATE projects SET raw_retention_days=90 WHERE id=$1',[other.project.id]);
    const time=new Date(Date.now()-20*DAY).toISOString(),day=time.slice(0,10);for(const id of [created.project.id,other.project.id]){const {rows:[stored]}=await db.query('SELECT key_hash FROM projects WHERE id=$1',[id]);await storeMetrics(db,{id,key_hash:stored.key_hash},{records:[point('old-'+id,time)],rejected:0});}
    const before=(await db.query('SELECT owner_id,key_hash,domain,network,umami_website_id,enrollment FROM projects WHERE id=$1',[created.project.id])).rows[0],aggregateBefore=await readDailyApi(db,created.project.id,day,day),membersBefore=(await db.query('SELECT * FROM project_members WHERE project_id=$1 ORDER BY user_id',[created.project.id])).rows;assert.equal(aggregateBefore.length,1);
    const response=await expect(`${path}/workspace-settings`,409,{user:users.owner,method:'PATCH',body:{expectedVersion:2,retention:'8 days'}}),conflict=await response.json();assert.equal(conflict.reason,'retention-reduction-confirmation-required');assert.equal(conflict.impact.recordsToDelete,1);assert.equal(conflict.impact.projectId,created.project.id);assert.equal(conflict.impact.oldestRecord,time);assert.equal(conflict.impact.newestRecord,time);assert.equal(conflict.impact.aggregateRecordsDeleted,0);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM records WHERE project_id=$1',[created.project.id])).rows[0].count,1);assert.equal((await(await expect(`${path}/workspace-settings`,200,{user:users.owner})).json()).version,2);
    const native=db.transaction.bind(db);db.transaction=work=>native(tx=>work({query:(sql,params)=>sql.startsWith('DELETE FROM records')?Promise.reject(new Error('fixture raw prune failure')):tx.query(sql,params)}));
    try{await expect(`${path}/workspace-settings`,500,{user:users.owner,method:'PATCH',body:{expectedVersion:2,retention:'8 days',confirmRetentionReduction:true}});}finally{db.transaction=native;}
    assert.equal((await(await expect(`${path}/workspace-settings`,200,{user:users.owner})).json()).version,2);assert.equal((await db.query('SELECT count(*)::int AS count FROM records WHERE project_id=$1',[created.project.id])).rows[0].count,1);
    const accepted=await(await expect(`${path}/workspace-settings`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:2,retention:'8 days',confirmRetentionReduction:true}})).json();assert.equal(accepted.version,3);assert.equal(accepted.retentionChange.deletedRecords,1);assert.equal(accepted.retentionPolicy.rawMetricDays,8);
    assert.deepEqual(await readDailyApi(db,created.project.id,day,day),aggregateBefore);assert.deepEqual((await db.query('SELECT owner_id,key_hash,domain,network,umami_website_id,enrollment FROM projects WHERE id=$1',[created.project.id])).rows[0],before);assert.deepEqual((await db.query('SELECT * FROM project_members WHERE project_id=$1 ORDER BY user_id',[created.project.id])).rows,membersBefore);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM records WHERE project_id=$1',[other.project.id])).rows[0].count,1);assert.equal((await(await expect(`/api/projects/${other.project.id}/workspace-settings`,200,{user:users.owner})).json()).retention,'90 days');
    const floor=accepted.retentionPolicy.knownHistoryFloor;const extended=await(await expect(`${path}/workspace-settings`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:3,retention:'90 days'}})).json();assert.ok(Date.parse(extended.retentionPolicy.rawAvailableFrom)>=Date.parse(floor));assert.equal(extended.retentionPolicy.rawMetricDays,90);assert.equal((await db.query('SELECT count(*)::int AS count FROM records WHERE project_id=$1',[created.project.id])).rows[0].count,0);
    const history=await(await expect(`${path}/endpoint-history?path=%2Fpayments%2F%3Aid&day=${time.slice(0,10)}`,200,{user:users.viewer})).json();assert.equal(history.rawCoverage.retentionHours,2160);assert.equal(history.slots[0].state,'outside-raw-retention');assert.equal(history.rawCoverage.queryWindowFullyRetained,false);
  }finally{await f.close();}
});

test('extension captures the old availability boundary and zero-impact reductions need no confirmation',async()=>{
  const f=await fixture(),{users,path,expect}=f;
  try{
    const before=await(await expect(`${path}/workspace-settings`,200,{user:users.owner})).json();const extended=await(await expect(`${path}/workspace-settings`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:1,retention:'2 years'}})).json();assert.equal(extended.retentionPolicy.rawMetricDays,730);assert.ok(Date.parse(extended.retentionPolicy.rawAvailableFrom)>=Date.parse(before.retentionPolicy.rawAvailableFrom));assert.ok(Date.parse(extended.retentionPolicy.rawAvailableFrom)-Date.parse(before.retentionPolicy.rawAvailableFrom)<10000);
    const reduced=await(await expect(`${path}/workspace-settings`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:2,retention:'30 days'}})).json();assert.equal(reduced.retentionChange.recordsToDelete,0);assert.equal(reduced.retentionChange.deletedRecords,0);assert.equal(reduced.version,3);
  }finally{await f.close();}
});

test('workspace writes recheck current membership after access middleware and roll back source failures',async()=>{
  const f=await fixture(),{application,users,path,expect,created}=f,native=application.db.transaction.bind(application.db);
  try{
    application.db.transaction=async work=>{application.db.transaction=native;await native(tx=>tx.query("UPDATE project_members SET role='viewer' WHERE project_id=$1 AND user_id=$2",[created.project.id,users.admin.id]));return native(work);};
    await expect(`${path}/workspace-settings`,403,{user:users.admin,method:'PATCH',body:{expectedVersion:1,name:'Stale authority'}});assert.equal((await(await expect(`${path}/workspace-settings`,200,{user:users.owner})).json()).name,'Workspace fixture');
    application.db.transaction=work=>native(tx=>work({query:(sql,params)=>sql.startsWith('UPDATE projects SET')?Promise.reject(new Error('fixture settings write failure')):tx.query(sql,params)}));
    await expect(`${path}/workspace-settings`,500,{user:users.owner,method:'PATCH',body:{expectedVersion:1,name:'Must roll back'}});application.db.transaction=native;
    assert.equal((await(await expect(`${path}/workspace-settings`,200,{user:users.owner})).json()).version,1);
  }finally{application.db.transaction=native;await f.close();}
});
