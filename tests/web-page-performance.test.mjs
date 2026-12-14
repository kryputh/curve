import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { createServer } from 'node:http';
import { randomUUID, createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import express from 'express';
import { createApp } from '../server/app.mjs';
import { createAccount } from '../server/accounts.mjs';
import { buildWebPagePerformance } from '../server/web-page-performance.mjs';
import { createWebPagePerformanceSource, PAGE_PERFORMANCE_SQL } from '../server/web-page-performance-source.mjs';
import { createWebBehaviourSource } from '../server/web-behaviour-source.mjs';
import { buildWebBehaviour } from '../server/web-behaviour.mjs';
import { pagePerformanceHelper, pagePerformanceHelperPath, pagePerformanceHelperIntegrity } from '../server/web-page-performance-helper.mjs';
import { behaviourHelper, behaviourHelperPath } from '../server/web-behaviour-helper.mjs';
import { sanitizeWebEvent, mountWebGate } from '../server/web-gate.mjs';

const site='11111111-1111-4111-8111-111111111111',foreign='99999999-9999-4999-8999-999999999999';
const origin='https://pages.example';
const project={id:'fixture',domain:'pages.example',umami_website_id:site,is_demo:false,enrollment:'approved',web_collection_enabled:true};
const start='2026-01-02T00:00:00Z',end='2026-01-03T00:00:00Z';
const turn=()=>new Promise(resolve=>setImmediate(resolve));
async function until(check){for(let n=0;n<200;n++){if(check())return;await new Promise(resolve=>setTimeout(resolve,5));}throw new Error('Fixture condition timed out.');}
async function listen(server){await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));return `http://127.0.0.1:${server.address().port}`;}

function browser({fetchImpl,hidden=false,dnt=false,gpc=false,noClock=false}={}) {
  const requests=[],listeners=new Map(),frames=[],timers=new Map();let wall=Date.now(),mono=0,timer=0;
  const location={host:'pages.example',hostname:'pages.example',pathname:'/docs'};
  const navigator={doNotTrack:dnt?'1':'0',globalPrivacyControl:gpc,language:'en-GB'};
  const document={visibilityState:hidden?'hidden':'visible',currentScript:{dataset:{websiteId:site,hostUrl:'https://curve.example',domain:'pages.example'}},documentElement:{scrollHeight:2000},body:{scrollHeight:2000},addEventListener:(name,fn)=>listeners.set(name,fn)};
  const window={innerHeight:500,scrollY:0,addEventListener:(name,fn)=>listeners.set(name,fn)};
  const history={pushState(_state,_title,url){location.pathname=new URL(url,origin).pathname;return 42;},replaceState(_state,_title,url){location.pathname=new URL(url,origin).pathname;}};
  const context={window,document,navigator,history,location,screen:{width:1440,height:900},performance:{now:()=>noClock?NaN:mono},Date:class extends Date{static now(){return wall;}},AbortController,encodeURIComponent,ResizeObserver:class{observe(){}},requestAnimationFrame:fn=>frames.push(fn),setTimeout:fn=>{const id=++timer;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id),fetch:async(url,options)=>{requests.push({url,options});return fetchImpl?fetchImpl(url,options):{ok:true,json:async()=>({token:'fixture-'+requests.length})};}};
  runInNewContext(pagePerformanceHelper,context);
  return {window,document,navigator,location,history,requests,context,timers,frames,advance(ms){mono+=ms;wall+=ms;},wallOnly(ms){wall+=ms;},emit(name){listeners.get(name)?.();},async flush(){while(frames.length)frames.shift()();await turn();await turn();},bodies(){return requests.filter(r=>r.options.method==='POST').map(r=>JSON.parse(r.options.body));}};
}

async function fixtureDatabase(){const db=new PGlite();await db.exec(`
  CREATE TABLE website_event(event_id uuid PRIMARY KEY,website_id uuid NOT NULL,session_id uuid NOT NULL,visit_id uuid NOT NULL,url_path text NOT NULL,created_at timestamptz,event_type integer,event_name text);
  CREATE TABLE event_data(event_data_id uuid PRIMARY KEY,website_id uuid NOT NULL,website_event_id uuid NOT NULL,data_key text,data_type integer,number_value numeric(19,4),string_value text,date_value timestamptz);`);return db;}
const identity=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
async function store(db,{path='/home',at='2026-01-02T10:00:00Z',session=1,visit=1,website=site,name,type=name?2:1,data,properties}={}) {
  const id=randomUUID();await db.query('INSERT INTO website_event VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,website,identity(session),identity(visit),path,at,type,name??null]);
  const props=properties??Object.entries(data??{}).map(([key,value])=>({key,type:typeof value==='number'?2:1,number:typeof value==='number'?value:null,string:typeof value==='string'?value:null}));
  for(const p of props)await db.query('INSERT INTO event_data VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[randomUUID(),p.site??website,id,p.key,p.type,p.number??null,p.string??null,p.date??null]);
  return id;
}
function aggregate(path='/home',values={}){return {path,views:3,visitors:2,visits:3,landing_visits:2,mature_landing_visits:2,bounces:1,reported_exposures:0,valid_duration_samples:0,duration_sum_ms:0,capped_duration_samples:0,invalid_duration_samples:0,legacy_duration_samples:0,...values};}

test('pure page calculations retain valid zero, weighted sample means, conservative unique collisions and stable controls',()=>{
  const result=buildWebPagePerformance([aggregate('/accounts/:id',{reported_exposures:1,valid_duration_samples:1,duration_sum_ms:0}),aggregate('/accounts/:id',{reported_exposures:2,valid_duration_samples:2,duration_sum_ms:6000}),aggregate('/zero',{reported_exposures:1,valid_duration_samples:1,duration_sum_ms:0}),aggregate('/unknown',{reported_exposures:1,legacy_duration_samples:1})]);
  const page=result.pages.find(p=>p.path==='/accounts/:id');assert.equal(page.views,6);assert.equal(page.visitors,null);assert.equal(page.visits,null);assert.equal(page.bounceRate,50);assert.equal(page.avgDuration,2);assert.equal(page.duration.sampleCount,3);
  assert.equal(result.pages.find(p=>p.path==='/zero').avgDuration,0);assert.equal(result.pages.find(p=>p.path==='/unknown').avgDuration,null);
  assert.equal(result.units.avgDuration,'seconds');assert.equal(result.units.activeVisibleMs,'milliseconds');
  assert.equal(buildWebPagePerformance([]).total,0);
  for(const direction of ['asc','desc']){const sorted=buildWebPagePerformance([aggregate('/z',{reported_exposures:1,valid_duration_samples:1,duration_sum_ms:1000}),aggregate('/a',{reported_exposures:1,valid_duration_samples:1,duration_sum_ms:1000}),aggregate('/unknown')],{sort:'avgDuration',direction});assert.deepEqual(sorted.pages.map(p=>p.path),['/a','/z','/unknown']);}
  assert.equal(buildWebPagePerformance([aggregate('/a'),aggregate('/b')],{search:' A ',limit:'1'}).pages[0].path,'/a');assert.deepEqual(buildWebPagePerformance([aggregate()],{offset:'100000'}).pages,[]);
  const malformed=buildWebPagePerformance([aggregate('/bad',{reported_exposures:2,valid_duration_samples:1,duration_sum_ms:1000,invalid_duration_samples:1})]).pages[0];assert.equal(malformed.avgDuration,null);assert.equal(malformed.duration.sampleCount,1);
  for(const rows of [[aggregate('/users/123')],[aggregate('/safe',{views:'9007199254740993'})],[aggregate('/safe',{visitors:4})],[aggregate('/safe',{landing_visits:4})],[aggregate('/safe',{reported_exposures:1,valid_duration_samples:1,duration_sum_ms:86400000})],[aggregate('/safe',{duration_sum_ms:1})],[aggregate('/safe',{views:Number.MAX_SAFE_INTEGER,visits:1,visitors:1,landing_visits:0,mature_landing_visits:0,bounces:0}),aggregate('/safe')],Array(1001).fill(aggregate())])assert.throws(()=>buildWebPagePerformance(rows));
});

test('SDK2 measures performance-clock visible exposure, first hidden, zero, cap, SPA and preserves SDK1 dedup',async()=>{
  const b=browser();await b.flush();b.advance(1250);b.wallOnly(999999);b.window.scrollY=1000;b.emit('scroll');b.document.visibilityState='hidden';b.emit('visibilitychange');await b.flush();
  assert.deepEqual(b.bodies().map(e=>[e.payload.name,e.payload.data]),[['curve_exposure_v2',{depth:75,activeVisibleMs:1250}]]);
  b.advance(500000);b.document.visibilityState='visible';b.emit('visibilitychange');b.emit('pagehide');await b.flush();assert.equal(b.bodies().length,1);
  assert.equal(b.history.pushState({},'','/next?secret=x'),42);await b.flush();b.emit('pagehide');await b.flush();assert.equal(b.bodies()[1].payload.data.activeVisibleMs,0);assert.equal(b.bodies()[1].payload.url,'/next');
  runInNewContext(behaviourHelper,b.context);assert.equal(b.window.curveBehaviour.version,2);assert.equal(b.bodies().length,2);
  const capped=browser();await capped.flush();capped.advance(86400123);capped.emit('pagehide');await capped.flush();assert.equal(capped.bodies()[0].payload.data.activeVisibleMs,86400000);
  const hidden=browser({hidden:true});hidden.advance(10000);await hidden.flush();assert.equal(hidden.requests.length,0);hidden.document.visibilityState='visible';hidden.emit('visibilitychange');hidden.advance(100);hidden.emit('pagehide');await hidden.flush();assert.equal(hidden.bodies()[0].payload.data.activeVisibleMs,100);
  const noClock=browser({noClock:true});await noClock.flush();noClock.emit('pagehide');await noClock.flush();assert.equal(noClock.bodies()[0].payload.name,'curve_scroll_v1');assert.deepEqual(noClock.bodies()[0].payload.data,{depth:25});
});

test('SDK2 remains anonymous and nonblocking across opt-outs, request failure and in-flight timeouts',async()=>{
  for(const options of [{dnt:true},{gpc:true}]){const b=browser(options);b.emit('pagehide');await b.flush();assert.equal(b.requests.length,0);}
  const dynamic=browser();await dynamic.flush();dynamic.navigator.globalPrivacyControl=true;dynamic.emit('pagehide');await dynamic.flush();assert.equal(dynamic.bodies().length,0);
  const failed=browser({fetchImpl:async()=>{throw new Error('offline fixture');}});await failed.flush();assert.doesNotThrow(()=>failed.emit('pagehide'));await failed.flush();assert.equal(failed.bodies().length,0);
  const blocked=browser({fetchImpl:(_url,options)=>new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('timeout fixture'))))});for(let n=0;n<8;n++)assert.equal(blocked.window.curveBehaviour.track('documentation_opened'),true);assert.equal(blocked.window.curveBehaviour.track('documentation_opened'),false);for(const fn of [...blocked.timers.values()])fn();await blocked.flush();assert.equal(blocked.timers.size,0);assert.equal(blocked.window.curveBehaviour.track('documentation_opened'),true);for(const fn of [...blocked.timers.values()])fn();await blocked.flush();
});

test('gate strictly projects SDK2 numeric properties and keeps SDK1 plus coarse metadata compatible',()=>{
  const payload={website:site,hostname:'pages.example',url:'/users/123?private=x',name:'curve_exposure_v2',data:{depth:75,activeVisibleMs:0},language:'en-GB',screen:'1440x900'};
  const accepted=sanitizeWebEvent({type:'event',payload},project,origin).payload;assert.deepEqual(accepted.data,{depth:75,activeVisibleMs:0});assert.equal(accepted.url,'/users/:id');assert.equal(accepted.language,'en-GB');
  for(const data of [{depth:75},{depth:75,activeVisibleMs:-1},{depth:75,activeVisibleMs:1.5},{depth:75,activeVisibleMs:'1'},{depth:75,activeVisibleMs:86400001},{depth:75,activeVisibleMs:1,query:'private'},{depth:26,activeVisibleMs:1}])assert.throws(()=>sanitizeWebEvent({type:'event',payload:{...payload,data}},project,origin));
  assert.deepEqual(sanitizeWebEvent({type:'event',payload:{...payload,name:'curve_scroll_v1',data:{depth:75}}},project,origin).payload.data,{depth:75});
  assert.throws(()=>sanitizeWebEvent({type:'event',payload:{...payload,id:'private'}},project,origin));
});

test('pinned SQL measures DISTINCT counts and full website landing cohorts with censoring, weighted duration and no raw path leaks',async()=>{
  const db=await fixtureDatabase();
  try{
    await store(db);await store(db,{visit:2});await store(db,{path:'/next',visit:2,at:'2026-01-02T11:00:00Z'});
    await store(db,{path:'/late',session:3,visit:3,at:'2026-01-02T23:50:00Z'});
    await store(db,{path:'/entry',session:4,visit:4,at:'2026-01-01T23:50:00Z'});await store(db,{session:4,visit:4,at:'2026-01-02T01:00:00Z'});
    for(const path of ['/amb-a','/amb-b'])await store(db,{path,session:5,visit:5,at:'2026-01-02T09:00:00Z'});
    await store(db,{path:'/accounts/123?secret=x',session:6,visit:6,at:'2026-01-02T12:00:00Z'});await store(db,{path:'/accounts/456#secret',session:6,visit:6,at:'2026-01-02T13:00:00Z'});
    await store(db,{path:'/foreign',website:foreign});await store(db,{path:'/boundary',visit:8,at:end});
    for(const ms of [0,2000])await store(db,{name:'curve_exposure_v2',data:{depth:75,activeVisibleMs:ms}});
    await store(db,{name:'curve_scroll_v1',data:{depth:25}});
    for(const [path,ms]of [['/accounts/123?secret=x',1000],['/accounts/456#secret',3000],['/accounts/456#secret',1000]])await store(db,{path,name:'curve_exposure_v2',data:{depth:50,activeVisibleMs:ms}});
    await store(db,{path:'/cap',name:'curve_exposure_v2',data:{depth:100,activeVisibleMs:86400000}});
    await store(db,{path:'/bad',name:'curve_exposure_v2',data:{depth:25,activeVisibleMs:1000}});
    for(const properties of [[],[{key:'depth',type:2,number:25}],[{key:'depth',type:2,number:25},{key:'activeVisibleMs',type:1,string:'100'}],[{key:'depth',type:2,number:25},{key:'activeVisibleMs',type:2,number:1.5}],[{key:'depth',type:2,number:25},{key:'activeVisibleMs',type:2,number:100},{key:'activeVisibleMs',type:2,number:100}],[{key:'depth',type:2,number:25},{key:'activeVisibleMs',type:2,number:100,string:'private'}]])await store(db,{path:'/bad',name:'curve_exposure_v2',properties});
    const source=createWebPagePerformanceSource({query:(sql,params)=>db.query(sql,params),now:()=>new Date('2026-01-04T00:00:00Z')});const raw=await source.fetch(site,start,end);const result=buildWebPagePerformance(raw.rows,{},raw.metadata,raw.diagnostics),home=result.pages.find(p=>p.path==='/home');
    assert.equal(home.views,3);assert.equal(home.visitors,2);assert.equal(home.visits,3);assert.equal(home.bounce.landingVisits,2);assert.equal(home.bounce.matureLandingVisits,2);assert.equal(home.bounceRate,50);assert.equal(home.avgDuration,1);assert.equal(home.duration.sampleCount,2);assert.equal(home.duration.excludedLegacy,1);
    assert.equal(result.coverage.leftCensoredVisits,1);assert.equal(result.coverage.ambiguousLandingVisits,1);
    const late=result.pages.find(p=>p.path==='/late');assert.equal(late.bounceRate,null);assert.equal(late.bounce.rightCensoredVisits,1);
    const collision=result.pages.find(p=>p.path==='/accounts/:id');assert.equal(collision.views,2);assert.equal(collision.visitors,null);assert.equal(collision.visits,null);assert.equal(collision.avgDuration,5/3);assert.equal(collision.duration.sampleCount,3);assert.equal(collision.bounce.landingVisits,1);
    const cap=result.pages.find(p=>p.path==='/cap');assert.equal(cap.views,0);assert.equal(cap.avgDuration,null);assert.equal(cap.duration.excludedCapped,1);
    const bad=result.pages.find(p=>p.path==='/bad');assert.equal(bad.avgDuration,null);assert.equal(bad.duration.sampleCount,1);assert.equal(bad.duration.excludedInvalid,6);
    assert.ok(result.pages.every(p=>!['/foreign','/boundary','/entry'].includes(p.path)));
    for(const privateValue of ['?secret','123','456','#secret','session_id','visit_id',site,foreign,'private'])assert.equal(JSON.stringify(raw).includes(privateValue),false,privateValue);
    // SDK1 and valid SDK2 both remain behaviour evidence, with no duplicate emits.
    const behaviourSource=createWebBehaviourSource({query:(sql,params)=>db.query(sql,params)});const behaviourRaw=await behaviourSource.fetch(site,start,end);const behaviour=buildWebBehaviour(behaviourRaw.rows);assert.equal(behaviour.scroll.observedValidSnapshots,8);assert.equal(behaviour.scroll.invalidSnapshots,6);
  }finally{await db.close();}
});

test('source captures asOf once for SQL and maturity; invalid windows, caps and malformed rows fail closed',async()=>{
  const db=await fixtureDatabase();
  try{
    await store(db,{path:'/mature',visit:1,at:'2026-01-02T11:40:00Z'});await store(db,{path:'/recent',visit:2,at:'2026-01-02T11:55:00Z'});await store(db,{path:'/future',visit:3,at:'2026-01-02T13:00:00Z'});
    let clocks=0,params;const source=createWebPagePerformanceSource({query:async(sql,args)=>{params=args;assert.equal(sql,PAGE_PERFORMANCE_SQL);return db.query(sql,args);},now:()=>{clocks++;return new Date('2026-01-02T12:15:00Z');}});
    const raw=await source.fetch(site,start,end),result=buildWebPagePerformance(raw.rows,{},raw.metadata,raw.diagnostics);assert.equal(clocks,1);assert.deepEqual(params,[site,'2026-01-02T00:00:00.000Z','2026-01-02T12:15:00.000Z']);assert.equal(result.pages.find(p=>p.path==='/mature').bounceRate,100);assert.equal(result.pages.find(p=>p.path==='/recent').bounceRate,null);assert.equal(result.pages.some(p=>p.path==='/future'),false);assert.equal(raw.metadata.observedThrough,'2026-01-02T12:15:00.000Z');
    await assert.rejects(()=>source.fetch(site,'2026-01-03T00:00:00Z','2026-01-04T00:00:00Z'),/no observed window/);
    let queries=0;const empty=createWebPagePerformanceSource({query:async()=>{queries++;return {rows:[]};}});for(const args of [['bad',start,end],[site,'2026-02-30T00:00:00Z',end],[site,end,start]])await assert.rejects(()=>empty.fetch(...args));assert.equal(queries,0);
    const diagnostics={kind:'diagnostics',left_censored_visits:0,ambiguous_landing_visits:0};
    for(const rows of [[],Array(1002).fill({}),[diagnostics,{kind:'page',...aggregate('/home',{views:'9007199254740993'})}],[diagnostics,{kind:'page',...aggregate()},{kind:'page',...aggregate()}]])await assert.rejects(()=>createWebPagePerformanceSource({query:async()=>({rows}),now:()=>new Date('2026-01-04T00:00:00Z')}).fetch(site,start,end));
  }finally{await db.close();}
});

test('actual SDK2 -> real privacy gate -> pinned-schema fixture -> preferred scoped web-pages API',async()=>{
  const db=await fixtureDatabase(),forwarded=[];
  const collector=createServer(async(req,res)=>{const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=JSON.parse(Buffer.concat(chunks).toString());await store(db,{path:body.payload.url,name:body.payload.name,data:body.payload.data});forwarded.push(body);res.writeHead(200,{'content-type':'application/json'});res.end('{}');});
  const upstream=await listen(collector),gate=express();let paused=false;
  mountWebGate(gate,{secret:'page-performance-test-secret-at-least-32-chars',upstream,findWebsite:async id=>id===site?{...project,web_collection_enabled:!paused}:null});const gateServer=createServer(gate),gateBase=await listen(gateServer);
  const headers={Origin:origin,'Sec-Fetch-Mode':'cors','Sec-Fetch-Dest':'empty','Sec-Fetch-Site':'cross-site','User-Agent':'Page performance fixture'};
  const sdkFetch=(url,options)=>fetch(gateBase+new URL(url).pathname+new URL(url).search,{...options,headers:{...headers,...options.headers}});
  const source=createWebPagePerformanceSource({query:(sql,params)=>db.query(sql,params),now:()=>new Date('2026-01-04T00:00:00Z')});let sourceMode='valid';
  const application=await createApp({mode:'service',seed:false,umamiAudienceSource:null,webBehaviourSource:null,webPagePerformanceSource:{fetch:async(...args)=>{if(sourceMode==='error')throw new Error('private database path failure');if(sourceMode==='no-observed-window')return createWebPagePerformanceSource({query:(sql,params)=>db.query(sql,params),now:()=>new Date('2026-01-01T00:00:00Z')}).fetch(...args);return source.fetch(...args);}}});const appServer=createServer(application.app),base=await listen(appServer);
  const users={};const call=(path,user)=>fetch(base+path,{headers:user?{Cookie:user.cookie}:{}});
  try{
    const token=(await(await fetch(gateBase+'/api/web-challenge?website='+site,{headers})).json()).token;
    const pageview={type:'event',payload:{website:site,hostname:'pages.example',url:'/docs?private=x',curveChallenge:token}};
    assert.equal((await fetch(gateBase+'/api/send',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(pageview)})).status,200);
    const b=browser({fetchImpl:sdkFetch});b.advance(1500);b.emit('pagehide');await until(()=>forwarded.length===2);assert.equal(forwarded[1].payload.name,'curve_exposure_v2');assert.deepEqual(forwarded[1].payload.data,{depth:25,activeVisibleMs:1500});assert.equal(forwarded[1].payload.ip,'127.0.0.0');assert.match(forwarded[1].payload.salt,/^[a-f0-9]{64}$/);assert.equal(forwarded[1].payload.curveChallenge,undefined);assert.equal(JSON.stringify(forwarded).includes('private'),false);
    for(const option of [{DNT:'1'},{'Sec-GPC':'1'}])assert.equal((await fetch(gateBase+'/api/web-challenge?website='+site,{headers:{...headers,...option}})).status,403);
    paused=true;assert.equal((await fetch(gateBase+'/api/web-challenge?website='+site,{headers})).status,403);paused=false;
    for(const name of ['owner','viewer','editor','admin','foreign']){await createAccount(application.db,'performance-'+name,'Page-performance-long-password');const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'performance-'+name,password:'Page-performance-long-password'})});assert.equal(login.status,200);users[name]={...(await login.json()).user,cookie:login.headers.get('set-cookie').split(';')[0]};}
    const created=await fetch(base+'/api/projects',{method:'POST',headers:{Cookie:users.owner.cookie,'content-type':'application/json'},body:JSON.stringify({name:'Page performance fixture',domain:'pages.example'})});assert.equal(created.status,201);const {project:createdProject}=await created.json(),path=`/api/projects/${createdProject.id}/web-pages`;
    await application.db.query('UPDATE projects SET umami_website_id=$2 WHERE id=$1',[createdProject.id,site]);
    for(const role of ['viewer','editor','admin']){await application.db.query('INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,$3)',[createdProject.id,users[role].id,role]);const response=await call(path+'?from=2026-01-02&to=2026-01-02',users[role]);assert.equal(response.status,200);const data=await response.json();assert.equal(data.pages[0].views,1);assert.equal(data.pages[0].visitors,1);assert.equal(data.pages[0].bounceRate,100);assert.equal(data.pages[0].avgDuration,1.5);assert.equal(data.pages[0].duration.sampleCount,1);assert.equal(data.coverage.sourceEngineVerified,false);assert.equal(data.period.endExclusive,'2026-01-03T00:00:00.000Z');}
    assert.equal((await call(path,users.foreign)).status,404);assert.equal((await call(path)).status,401);for(const query of ['days=2','limit=51','limit=1&limit=2','sort=password','foo=bar'])assert.equal((await call(path+'?'+query,users.owner)).status,400);
    for(const mode of ['error','no-observed-window']){sourceMode=mode;const response=await call(path+'?from=2026-01-02&to=2026-01-02',users.owner);assert.equal(response.status,503);const data=await response.json();assert.equal(data.total,null);assert.deepEqual(data.pages,[]);assert.equal(JSON.stringify(data).includes('private'),false);}sourceMode='valid';
    for(const [path,bytes]of [[behaviourHelperPath,behaviourHelper],[pagePerformanceHelperPath,pagePerformanceHelper]]){const response=await fetch(base+path);assert.equal(response.status,200);assert.equal(await response.text(),bytes);assert.match(response.headers.get('cache-control'),/immutable/);}
    assert.equal(pagePerformanceHelperIntegrity,'sha384-'+createHash('sha384').update(pagePerformanceHelper).digest('base64'));
  }finally{await new Promise(resolve=>appServer.close(resolve));await application.close();await new Promise(resolve=>gateServer.close(resolve));await new Promise(resolve=>collector.close(resolve));await db.close();}
});

test('layout and no-login development never inherit the configured production page source',async()=>{
  const saved=Object.fromEntries(['UMAMI_DATABASE_URL','UMAMI_BASE_URL','UMAMI_PASSWORD'].map(key=>[key,process.env[key]]));process.env.UMAMI_DATABASE_URL='postgresql://fixture-invalid-never-connect:1/no-db';delete process.env.UMAMI_BASE_URL;delete process.env.UMAMI_PASSWORD;
  try{
    for(const mode of ['layout','development']){const application=await createApp({mode,seed:false,umamiAudienceSource:null,webBehaviourSource:null}),server=createServer(application.app),base=await listen(server);try{const created=await fetch(base+'/api/projects',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Isolated page source fixture',domain:'pages.example'})});assert.equal(created.status,201);const {project}=await created.json();await application.db.query('UPDATE projects SET umami_website_id=$2 WHERE id=$1',[project.id,site]);const response=await fetch(base+`/api/projects/${project.id}/web-pages`);assert.equal(response.status,200);assert.equal((await response.json()).sourceStatus,'not-configured');}finally{await new Promise(resolve=>server.close(resolve));await application.close();}}
  }finally{for(const[key,value]of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
