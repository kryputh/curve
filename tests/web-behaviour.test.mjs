import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import express from 'express';
import { buildWebBehaviour, parseWebBehaviourQuery, unavailableWebBehaviour, BEHAVIOUR_ACTIONS } from '../server/web-behaviour.mjs';
import { createWebBehaviourSource, BEHAVIOUR_SQL } from '../server/web-behaviour-source.mjs';
import { behaviourHelper, behaviourHelperPath, behaviourHelperIntegrity } from '../server/web-behaviour-helper.mjs';
import { helper, helperPath, helperIntegrity } from '../server/web-helper.mjs';
import { sanitizeWebEvent, mountWebGate } from '../server/web-gate.mjs';
import { createApp } from '../server/app.mjs';
import { createAccount } from '../server/accounts.mjs';

const website='11111111-1111-4111-8111-111111111111';
const project={id:'fixture',domain:'behaviour.example',umami_website_id:website,enrollment:'approved',web_collection_enabled:true,is_demo:false};
const origin='https://behaviour.example';
const basePayload={website,hostname:'behaviour.example',url:'/users/123?secret=private',curveChallenge:'fixture-challenge'};
const nextTurn=()=>new Promise(resolve=>setImmediate(resolve));
async function until(check,message='condition') {for(let n=0;n<200;n++){if(check())return;await new Promise(resolve=>setTimeout(resolve,5));}throw new Error('Timed out: '+message);}
async function listen(server) {await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));return `http://127.0.0.1:${server.address().port}`;}

function browser({fetchImpl,hidden=false,dnt=false,gpc=false,height=2000,viewport=500}={}) {
  const handlers=new Map(),frames=[],requests=[];
  let clock=Date.now();
  const location={host:'behaviour.example',hostname:'behaviour.example',pathname:'/docs'};
  const document={visibilityState:hidden?'hidden':'visible',currentScript:{dataset:{websiteId:website,hostUrl:'https://curve.example',domain:'behaviour.example'}},documentElement:{scrollHeight:height},body:{scrollHeight:height},addEventListener:(name,fn)=>handlers.set('document:'+name,fn)};
  const window={innerHeight:viewport,scrollY:0,addEventListener:(name,fn)=>handlers.set(name,fn)};
  const navigator={doNotTrack:dnt?'1':'0',globalPrivacyControl:gpc,language:'en-GB'};
  const history={pushState(_state,_title,url){if(url!==undefined)location.pathname=new URL(url,origin).pathname;return 'native-result';},replaceState(_state,_title,url){if(url!==undefined)location.pathname=new URL(url,origin).pathname;}};
  const fetcher=async(url,options)=>{requests.push({url,options});return fetchImpl?fetchImpl(url,options):{ok:true,json:async()=>({token:'token-'+requests.length})};};
  const timers=new Map();let timerId=0;
  const context={window,document,navigator,location,history,fetch:fetcher,Date:class extends Date{static now(){return clock;}},requestAnimationFrame:fn=>frames.push(fn),encodeURIComponent,AbortController,setTimeout:(fn)=>{const id=++timerId;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id),screen:{width:1440,height:900},ResizeObserver:class{observe(){}}};
  runInNewContext(behaviourHelper,context);
  return {window,document,navigator,location,history,requests,frames,context,timers,
    emit(name){handlers.get(name)?.();},tick(ms){clock+=ms;},
    async flush(){while(frames.length)frames.shift()();await nextTurn();await nextTurn();},
    bodies(){return requests.filter(r=>r.options?.method==='POST').map(r=>JSON.parse(r.options.body));},
  };
}

async function fixtureDatabase() {
  const db=new PGlite();
  await db.exec(`CREATE TABLE website_event(event_id uuid PRIMARY KEY,website_id uuid NOT NULL,created_at timestamptz,event_type integer,event_name text);
    CREATE TABLE event_data(event_data_id uuid PRIMARY KEY,website_id uuid NOT NULL,website_event_id uuid NOT NULL,data_key text,data_type integer,number_value numeric(19,4),string_value text,date_value timestamptz);`);
  return db;
}
async function storeEvent(db,payload,{site=website,time='2026-01-02T12:00:00Z',type=2,properties}={}) {
  const event=randomUUID();
  await db.query('INSERT INTO website_event VALUES($1,$2,$3,$4,$5)',[event,site,time,type,payload.name]);
  const props=properties ?? Object.entries(payload.data??{}).map(([key,value])=>({key,type:typeof value==='number'?2:1,number:typeof value==='number'?value:null,string:typeof value==='string'?value:null}));
  for(const p of props)await db.query('INSERT INTO event_data VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[randomUUID(),p.site??site,event,p.key,p.type,p.number??null,p.string??null,p.date??null]);
  return event;
}

test('behaviour query and pure aggregates expose bounded observed snapshots, unknowns and safe counts',()=>{
  assert.equal(parseWebBehaviourQuery({days:'365'}).days,365);
  assert.equal(parseWebBehaviourQuery({from:'2026-01-01',to:'2026-01-02'}).days,2);
  for(const q of [{foreign:'1'},{days:['7']},{days:'8'},{days:'07'},{days:'7',from:'2026-01-01',to:'2026-01-02'},{from:'2026-02-30',to:'2026-03-02'},{from:'2099-01-01',to:'2099-01-02'}])assert.throws(()=>parseWebBehaviourQuery(q));
  const result=buildWebBehaviour([0,25,50,75].map(depth=>({kind:'scroll',bucket:String(depth),count:'1'})));
  assert.equal(result.scroll.finalizedInstrumentedExposures,4);
  assert.deepEqual(result.scroll.thresholds.map(r=>r.exposures),[3,2,1,0]);
  assert.deepEqual(result.scroll.thresholds.map(r=>r.percent),[75,50,25,0]);
  assert.equal(result.measurement.allVisitsMeasured,false);assert.equal(result.measurement.provisional,true);
  const invalid=buildWebBehaviour([{kind:'scroll',bucket:'75',count:2},{kind:'scroll',bucket:'invalid',count:1}]);
  assert.equal(invalid.scroll.finalizedInstrumentedExposures,null);assert.equal(invalid.scroll.observedValidSnapshots,2);assert.equal(invalid.scroll.invalidSnapshots,1);assert.ok(invalid.scroll.thresholds.every(r=>r.percent===null));
  const missing=buildWebBehaviour([]);assert.equal(missing.scroll.finalizedInstrumentedExposures,null);assert.ok(missing.events.every(r=>r.count===null));
  const actions=buildWebBehaviour([{kind:'action',bucket:'documentation_opened',count:2}]);assert.equal(actions.events[0].count,2);assert.equal(actions.events[1].count,null);
  for(const status of ['not-configured','unavailable','synthetic']){const unavailable=unavailableWebBehaviour(status);assert.equal(unavailable.scroll.finalizedInstrumentedExposures,null);assert.equal(unavailable.scroll.observedValidSnapshots,null);assert.equal(unavailable.scroll.invalidSnapshots,null);}
  for(const rows of [[{kind:'scroll',bucket:'26',count:1}],[{kind:'action',bucket:'private@example.com',count:1}],[{kind:'scroll',bucket:'0',count:'9007199254740993'}],[{kind:'scroll',bucket:'0',count:1},{kind:'scroll',bucket:'0',count:2}],[{kind:'scroll',bucket:'0',count:Number.MAX_SAFE_INTEGER},{kind:'scroll',bucket:'25',count:1}],Array(12).fill({kind:'scroll',bucket:'0',count:1})])assert.throws(()=>buildWebBehaviour(rows));
});

test('gate accepts only exact semantic schemas and keeps legacy pageview sanitization',()=>{
  for(const action of BEHAVIOUR_ACTIONS){const event=sanitizeWebEvent({type:'event',payload:{...basePayload,name:action}},project,origin);assert.equal(event.payload.name,action);assert.equal(event.payload.url,'/users/:id');assert.equal(event.payload.data,undefined);}
  for(const depth of [0,25,50,75,100])assert.deepEqual(sanitizeWebEvent({type:'event',payload:{...basePayload,name:'curve_scroll_v1',data:{depth}}},project,origin).payload.data,{depth});
  const firstCustom=sanitizeWebEvent({type:'event',payload:{...basePayload,name:'documentation_opened',language:'en-GB',screen:'1440x900'}},project,origin);
  assert.equal(firstCustom.payload.language,'en-GB');assert.equal(firstCustom.payload.screen,'1440x900');
  const invalidCoarse=sanitizeWebEvent({type:'event',payload:{...basePayload,name:'documentation_opened',language:'private@example.com',screen:'private'}},project,origin);assert.equal(invalidCoarse.payload.language,undefined);assert.equal(invalidCoarse.payload.screen,undefined);
  for(const extra of [{name:'private@example.com'},{name:'documentation_opened',data:{}},{name:'documentation_opened',title:'private'},{name:'documentation_opened',id:null},{name:'curve_scroll_v1',data:{depth:'25'}},{name:'curve_scroll_v1',data:{depth:26}},{name:'curve_scroll_v1',data:{depth:25,user:'private'}},{name:'curve_scroll_v1',data:{depth:NaN}},{name:'curve_scroll_v1'}])assert.throws(()=>sanitizeWebEvent({type:'event',payload:{...basePayload,...extra}},project,origin));
  assert.throws(()=>sanitizeWebEvent({type:'event',private:'x',payload:{...basePayload,name:'documentation_opened'}},project,origin));
  assert.throws(()=>sanitizeWebEvent({type:'event',payload:{...basePayload,name:'documentation_opened'}},{...project,web_collection_enabled:false},origin));
  assert.throws(()=>sanitizeWebEvent({type:'event',payload:{...basePayload,name:'documentation_opened'}},{...project,enrollment:'pending'},origin));
  assert.throws(()=>sanitizeWebEvent({type:'event',payload:{...basePayload,name:'documentation_opened'}},project,'https://foreign.example'));
  const legacy=sanitizeWebEvent({type:'event',payload:{...basePayload,title:'private',referrer:'https://search.example/private?q=secret'}},project,origin);
  assert.equal(legacy.payload.name,undefined);assert.equal(legacy.payload.referrer,'https://search.example');assert.equal(legacy.payload.title,undefined);
});

test('actual SDK deduplicates finalization, captures unflushed geometry, resets SPA and ignores query navigation',async()=>{
  const b=browser();await b.flush();
  b.window.scrollY=1000;b.emit('scroll');b.emit('scroll');assert.equal(b.frames.length,1);
  b.document.visibilityState='hidden';b.emit('document:visibilitychange');
  // Final hidden geometry must include the last scroll before its rAF runs.
  await b.flush();assert.deepEqual(b.bodies().map(e=>e.payload.data.depth),[75]);
  b.emit('pagehide');b.document.visibilityState='visible';b.emit('document:visibilitychange');b.window.scrollY=1500;b.emit('scroll');await b.flush();assert.equal(b.bodies().length,1);
  b.document.documentElement.scrollHeight=500;b.document.body.scrollHeight=500;b.window.scrollY=0;
  assert.equal(b.history.pushState({},'', '/next?private=search'),'native-result');await b.flush();
  b.history.replaceState({},'', '/next?changed=1');b.emit('pagehide');await b.flush();
  assert.deepEqual(b.bodies().map(e=>[e.payload.url,e.payload.data.depth]),[['/docs',75],['/next',100]]);
  const sameCount=b.requests.length;runInNewContext(behaviourHelper,b.context);assert.equal(b.requests.length,sameCount);
  for(const req of b.requests){assert.equal(req.options.keepalive,true);assert.equal(req.options.credentials,'omit');assert.equal(req.options.referrerPolicy,'no-referrer');}
});

test('actual SDK handles async readiness, opt-outs, initial hidden, short pages and nonblocking failures',async()=>{
  let resolveChallenge;
  const b=browser({fetchImpl:async(url)=>url.includes('web-challenge')?new Promise(resolve=>{resolveChallenge=()=>resolve({ok:true,json:async()=>({token:'ready'})});}):{ok:true}});
  b.emit('pagehide');assert.equal(b.bodies().length,0);resolveChallenge();await b.flush();assert.equal(b.bodies().length,1);assert.equal(b.bodies()[0].payload.data.depth,25);
  const ready=browser();await ready.flush();ready.emit('pagehide');assert.equal(ready.bodies().length,1,'ready ticket starts keepalive POST immediately');
  for(const options of [{dnt:true},{gpc:true}]){const opted=browser(options);opted.emit('pagehide');await opted.flush();assert.equal(opted.requests.length,0);assert.equal(opted.window.curveBehaviour.track('explorer_search'),false);}
  const hidden=browser({hidden:true,height:200});await hidden.flush();assert.equal(hidden.requests.length,0);hidden.document.visibilityState='visible';hidden.emit('document:visibilitychange');await hidden.flush();hidden.emit('pagehide');await hidden.flush();assert.equal(hidden.bodies()[0].payload.data.depth,100);
  const dynamic=browser();await dynamic.flush();dynamic.navigator.globalPrivacyControl=true;dynamic.emit('pagehide');await dynamic.flush();assert.equal(dynamic.bodies().length,0);
  const failed=browser({fetchImpl:async()=>{throw new Error('fixture offline');}});await failed.flush();assert.doesNotThrow(()=>failed.emit('pagehide'));await failed.flush();assert.equal(failed.bodies().length,0);
  const expired=browser();await expired.flush();expired.tick(26000);const count=expired.requests.length;expired.window.scrollY=500;expired.emit('scroll');await expired.flush();assert.equal(expired.requests.length,count+1);expired.emit('pagehide');await expired.flush();assert.equal(expired.bodies().length,1);
});

test('actual SDK allows explicit fixed custom calls only and does not inspect DOM content',async()=>{
  const b=browser();await b.flush();
  for(const action of BEHAVIOUR_ACTIONS)assert.equal(b.window.curveBehaviour.track(action),true);
  for(const action of ['curve_scroll_v1','click','private@example.com'])assert.equal(b.window.curveBehaviour.track(action),false);
  assert.equal(b.window.curveBehaviour.track('explorer_search',{query:'private'}),false);
  await b.flush();assert.deepEqual(b.bodies().map(e=>e.payload.name),BEHAVIOUR_ACTIONS);
  assert.ok(b.bodies().every(e=>!Object.hasOwn(e.payload,'data')));
  assert.ok(b.bodies().every(e=>e.payload.language==='en-GB' && e.payload.screen==='1440x900'));
  assert.equal(JSON.stringify(b.bodies()).includes('private'),false);
});

test('SDK request timeouts release custom slots and timers without polling or unhandled rejection',async()=>{
  const b=browser({fetchImpl:(_url,options)=>new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('fixture timeout'))))});
  for(let n=0;n<8;n++)assert.equal(b.window.curveBehaviour.track('explorer_search'),true);
  assert.equal(b.window.curveBehaviour.track('explorer_search'),false);
  for(const timeout of [...b.timers.values()])timeout();await b.flush();
  assert.equal(b.timers.size,0);assert.equal(b.window.curveBehaviour.track('explorer_search'),true);
  for(const timeout of [...b.timers.values()])timeout();await b.flush();assert.equal(b.timers.size,0);
});

test('pinned-schema SQL classifies malformed properties and enforces website/event-time boundaries',async()=>{
  const db=await fixtureDatabase();
  try {
    for(const depth of [0,25,50,75,100])await storeEvent(db,{name:'curve_scroll_v1',data:{depth}});
    await storeEvent(db,{name:'documentation_opened'});await storeEvent(db,{name:'documentation_opened'});
    for(const properties of [[],[{key:'depth',type:1,string:'75'}],[{key:'depth',type:2,number:26}],[{key:'depth',type:2,number:75},{key:'depth',type:2,number:75}],[{key:'depth',type:2,number:75},{key:'extra',type:1,string:'private'}],[{key:'depth',type:2,number:75,string:'private'}]])await storeEvent(db,{name:'curve_scroll_v1'},{properties});
    await storeEvent(db,{name:'integration_started'},{properties:[{key:'private',type:1,string:'secret'}]});
    for(const options of [{site:'99999999-9999-4999-8999-999999999999'},{time:'2026-01-03T00:00:00Z'},{time:'2025-12-31T23:59:59Z'},{type:1}])await storeEvent(db,{name:'curve_scroll_v1',data:{depth:100}},options);
    await storeEvent(db,{name:'arbitrary_private_name'});
    const seen=[];const source=createWebBehaviourSource({query:async(sql,params)=>{seen.push({sql,params});return db.query(sql,params);}});
    const sourceResult=await source.fetch(website,'2026-01-01T00:00:00Z','2026-01-03T00:00:00Z');
    assert.equal(seen.length,1);assert.equal(seen[0].sql,BEHAVIOUR_SQL);assert.deepEqual(seen[0].params,[website,'2026-01-01T00:00:00.000Z','2026-01-03T00:00:00.000Z']);
    const result=buildWebBehaviour(sourceResult.rows,sourceResult.metadata);
    assert.equal(result.scroll.observedValidSnapshots,5);assert.equal(result.scroll.invalidSnapshots,6);assert.equal(result.scroll.finalizedInstrumentedExposures,null);assert.equal(result.events[0].count,2);assert.equal(result.events[2].count,null);assert.equal(result.measurement.invalidCustomEvents,1);
    for(const secret of [website,'event_id','session_id','private','secret'])assert.equal(JSON.stringify(sourceResult.rows).includes(secret),false);
    assert.equal(result.measurement.sourceEngineVerified,false);
  } finally {await db.close();}
});

test('source bounds inputs and caps; legacy helper bytes and both immutable assets remain served',async()=>{
  let calls=0;const source=createWebBehaviourSource({query:async()=>{calls++;return {rows:[]};}});
  for(const args of [['bad','2026-01-01T00:00:00Z','2026-01-02T00:00:00Z'],[website,'2026-02-30T00:00:00Z','2026-03-03T00:00:00Z'],[website,'2026-01-02T00:00:00Z','2026-01-01T00:00:00Z'],[website,'2026-01-01T00:00:00Z','2029-01-02T00:00:00Z']])await assert.rejects(()=>source.fetch(...args));
  assert.equal(calls,0);
  await assert.rejects(()=>createWebBehaviourSource({query:async()=>({rows:Array(12).fill({})})}).fetch(website,'2026-01-01T00:00:00Z','2026-01-02T00:00:00Z'),/cap/);
  const originalHelper=`window.curveBeforeSend = async function (type, payload) {
  if (type !== 'event' || payload?.name || navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return null;
  try {
    const script = document.querySelector('script[data-before-send="curveBeforeSend"]');
    const response = await fetch(script.dataset.hostUrl + '/api/web-challenge?website='
      + encodeURIComponent(payload.website), {credentials:'omit', cache:'no-store'});
    if (!response.ok) return null;
    const {token} = await response.json();
    return {...payload, curveChallenge:token};
  } catch {
    return null;
  }
};`;
  assert.equal(helper,originalHelper);assert.equal(helperIntegrity,'sha384-'+createHash('sha384').update(originalHelper).digest('base64'));
  // This exact old URL is already installed; it must remain stable.
  assert.equal(helperPath,'/vendor/curve-gate-'+createHash('sha256').update(helper).digest('hex').slice(0,16)+'.js');
  const app=await createApp({mode:'development',seed:false,umamiAudienceSource:null,webBehaviourSource:null});const server=createServer(app.app);const base=await listen(server);
  try {
    for(const [path,bytes,sri]of [[helperPath,helper,helperIntegrity],[behaviourHelperPath,behaviourHelper,behaviourHelperIntegrity]]){const r=await fetch(base+path);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/immutable/);assert.equal(r.headers.get('access-control-allow-origin'),'*');const body=await r.text();assert.equal(body,bytes);assert.equal('sha384-'+createHash('sha384').update(body).digest('base64'),sri);}
  } finally {await new Promise(resolve=>server.close(resolve));await app.close();}
});

test('actual SDK -> challenge/privacy gate -> pinned-schema fixture -> SQL -> scoped API stays anonymous',async()=>{
  const db=await fixtureDatabase(),forwarded=[];
  const collector=createServer(async(req,res)=>{
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const body=JSON.parse(Buffer.concat(chunks).toString());forwarded.push({body,headers:req.headers});
    await storeEvent(db,body.payload);
    res.writeHead(200,{'content-type':'application/json'});res.end('{}');
  });
  const upstream=await listen(collector);
  const gate=express();let paused=false,clock=Date.now();
  mountWebGate(gate,{secret:'fixture-only-secret-that-is-at-least-32-chars',upstream,findWebsite:async id=>id===website?{...project,web_collection_enabled:!paused}:null,now:()=>clock});
  const gateServer=createServer(gate),gateBase=await listen(gateServer);
  const browserHeaders={'Origin':origin,'Sec-Fetch-Mode':'cors','Sec-Fetch-Dest':'empty','Sec-Fetch-Site':'cross-site','User-Agent':'Behaviour fixture browser'};
  const fetchImpl=(url,options)=>fetch(gateBase+new URL(url).pathname+new URL(url).search,{...options,headers:{...browserHeaders,...options.headers}});
  const source=createWebBehaviourSource({query:(sql,params)=>db.query(sql,params)});
  let mode='connected';const wrappedSource={fetch:async(...args)=>{if(mode==='error')throw new Error('private SQL source error');return source.fetch(...args);}};
  const application=await createApp({mode:'service',seed:false,umamiAudienceSource:null,webBehaviourSource:wrappedSource});const appServer=createServer(application.app),base=await listen(appServer);
  const users={};
  const request=(path,user)=>fetch(base+path,{headers:user?{Cookie:user.cookie}:{}});
  try {
    const b=browser({fetchImpl});
    b.window.scrollY=1000;b.emit('scroll');b.document.visibilityState='hidden';b.emit('document:visibilitychange');
    await until(()=>forwarded.length===1,'snapshot reaches isolated collector');b.emit('pagehide');await b.flush();assert.equal(forwarded.length,1);
    b.document.visibilityState='visible';assert.equal(b.window.curveBehaviour.track('documentation_opened'),true);await until(()=>forwarded.length===2,'explicit custom reaches isolated collector');
    assert.equal(forwarded[0].body.payload.data.depth,75);assert.equal(forwarded[0].body.payload.name,'curve_scroll_v1');assert.equal(forwarded[0].body.payload.url,'/docs');assert.equal(forwarded[0].body.payload.language,'en-GB');assert.equal(forwarded[0].body.payload.screen,'1440x900');assert.equal(forwarded[0].body.payload.ip,'127.0.0.0');assert.match(forwarded[0].body.payload.salt,/^[a-f0-9]{64}$/);assert.equal(forwarded[0].body.payload.curveChallenge,undefined);assert.equal(forwarded[0].headers.cookie,undefined);
    const challenge=async(extra={})=>fetch(gateBase+'/api/web-challenge?website='+website,{headers:{...browserHeaders,...extra}});
    for(const headers of [{DNT:'1'},{'Sec-GPC':'1'},{Origin:'https://foreign.example'},{'Sec-Fetch-Dest':'document'}])assert.equal((await challenge(headers)).status,403);
    let token=(await(await challenge()).json()).token;
    const raw={type:'event',payload:{...basePayload,name:'report_downloaded',curveChallenge:token}};
    const send=body=>fetch(gateBase+'/api/send',{method:'POST',headers:{...browserHeaders,'content-type':'application/json'},body:JSON.stringify(body)});
    assert.equal((await send(raw)).status,200);assert.equal((await send(raw)).status,403);
    token=(await(await challenge()).json()).token;paused=true;assert.equal((await send({...raw,payload:{...raw.payload,curveChallenge:token}})).status,403);paused=false;
    token=(await(await challenge()).json()).token;clock+=31000;assert.equal((await send({...raw,payload:{...raw.payload,curveChallenge:token}})).status,403);
    for(const name of ['owner','viewer','editor','admin','foreign']){await createAccount(application.db,'behaviour-'+name,'Behaviour-fixture-long-password');const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'behaviour-'+name,password:'Behaviour-fixture-long-password'})});assert.equal(login.status,200);users[name]={...(await login.json()).user,cookie:login.headers.get('set-cookie').split(';')[0]};}
    const created=await fetch(base+'/api/projects',{method:'POST',headers:{Cookie:users.owner.cookie,'content-type':'application/json'},body:JSON.stringify({name:'Behaviour fixture',domain:'behaviour.example'})});assert.equal(created.status,201);const {project:createdProject}=await created.json(),path=`/api/projects/${createdProject.id}/web-behaviour`;
    await application.db.query('UPDATE projects SET umami_website_id=$2 WHERE id=$1',[createdProject.id,website]);
    for(const role of ['viewer','editor','admin']){await application.db.query('INSERT INTO project_members(project_id,user_id,role) VALUES($1,$2,$3)',[createdProject.id,users[role].id,role]);const response=await request(path+'?from=2026-01-01&to=2026-01-02',users[role]);assert.equal(response.status,200);const body=await response.json();assert.equal(body.scroll.finalizedInstrumentedExposures,1);assert.deepEqual(body.scroll.thresholds.map(r=>r.exposures),[1,1,1,0]);assert.equal(body.events[0].count,1);assert.equal(body.events[3].count,1);assert.equal(body.events[1].count,null);assert.equal(body.period.endExclusive,'2026-01-03T00:00:00.000Z');}
    assert.equal((await request(path,users.foreign)).status,404);assert.equal((await request(path)).status,401);assert.equal((await request(path+'?days=3',users.owner)).status,400);assert.equal((await request(path+'?days=7&days=30',users.owner)).status,400);
    mode='error';const error=await request(path,users.owner);assert.equal(error.status,503);assert.equal(JSON.stringify(await error.json()).includes('private SQL'),false);mode='connected';
    await application.db.query('UPDATE projects SET umami_website_id=NULL WHERE id=$1',[createdProject.id]);assert.equal((await(await request(path,users.owner)).json()).sourceStatus,'not-configured');
    await application.db.query('UPDATE projects SET is_demo=true WHERE id=$1',[createdProject.id]);assert.equal((await(await request(path,users.owner)).json()).sourceStatus,'synthetic');
  } finally {await new Promise(resolve=>appServer.close(resolve));await application.close();await new Promise(resolve=>gateServer.close(resolve));await new Promise(resolve=>collector.close(resolve));await db.close();}
});
