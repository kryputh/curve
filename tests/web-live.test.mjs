import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {buildWebLive,parseWebLiveQuery} from '../server/web-live.mjs';
import {fetchUmamiLive} from '../server/umami.mjs';
import {createApp} from '../server/app.mjs';
import {createAccount} from '../server/accounts.mjs';

const now=new Date('2026-12-03T12:00:00.000Z'),sources={active:{visitors:'7'},countries:[{x:'NG',y:6},{x:'US',y:4}]};
const build=(data=sources,options={})=>buildWebLive(data,{now,...options});

test('recent-active estimates and country snapshots have exact declared windows without invented equality or instantaneous presence',()=>{
  const result=build();assert.equal(result.sourceStatus,'connected');assert.equal(result.active.visitors,7);assert.equal(result.countries.knownCountryVisitors,10);
  assert.equal(result.asOf,now.toISOString());assert.equal(result.window.start,'2026-12-03T11:55:00.000Z');assert.equal(result.window.end,now.toISOString());assert.equal(result.intervalSec,300);
  assert.equal(result.active.window.clock,'upstream-at-query-time');assert.equal(result.active.window.start,null);assert.equal(result.active.window.upperBoundEnforced,false);assert.equal(result.measurement.instantaneousPresence,false);assert.equal(result.measurement.countryPercentages,null);assert.equal(result.freshness.lastEventAt,null);assert.equal(result.freshness.cache,'none');
  assert.match(result.active.measurementScope,/any-website-event/);assert.match(result.countries.measurementScope,/qualifying-pageview/);
  assert.equal(build({...sources,active:{visitors:{value:'9'}}}).active.visitors,9);
});

test('safe country grouping retains measured counts, hides unknown labels and exposes capped lower bounds',()=>{
  const result=build({active:{visitors:10},countries:[{x:'ng',y:'3'},{x:'NG',y:{value:2}},{x:'ZZ',y:1},{x:'private@example.com',y:2},{x:'<script>',y:1}]});
  assert.deepEqual(result.countries.rows.map(({country,visitors})=>[country,visitors]),[['NG',5],['Other',4]]);
  for(const secret of ['private@example.com','<script>','ZZ'])assert.equal(JSON.stringify(result).includes(secret),false);
  const capped=build(sources,{countriesTruncated:true});assert.equal(capped.sourceStatus,'partial');assert.equal(capped.active.visitors,7);assert.equal(capped.countries.status,'partial');assert.equal(capped.countries.rows[0].visitors,null);assert.equal(capped.countries.rows[0].observedVisitors,6);assert.equal(capped.countries.knownCountryVisitors,null);assert.equal(capped.countries.coverage.orderingScope,'bounded-source-subset');
});

test('measured zero, source absence and independent failures remain distinct',()=>{
  const zero=build({active:{visitors:0},countries:[]});assert.equal(zero.active.visitors,0);assert.equal(zero.countries.knownCountryVisitors,0);assert.equal(zero.countries.totalCountries,0);assert.equal(zero.sourceStatus,'connected');
  for(const status of ['not-configured','synthetic','unavailable']) {const absent=build({}, {activeStatus:status,countriesStatus:status});assert.equal(absent.sourceStatus,status);assert.equal(absent.active.visitors,null);assert.equal(absent.countries.knownCountryVisitors,null);}
  const countryFailed=build({active:{visitors:4},countries:[{x:'US'}]});assert.equal(countryFailed.sourceStatus,'partial');assert.equal(countryFailed.active.visitors,4);assert.equal(countryFailed.countries.status,'unavailable');assert.equal(countryFailed.countries.knownCountryVisitors,null);
  const activeFailed=build({...sources,active:{}});assert.equal(activeFailed.sourceStatus,'partial');assert.equal(activeFailed.active.visitors,null);assert.equal(activeFailed.countries.knownCountryVisitors,10);
});

test('source shape, exact counts, overflow and stale clock metadata cannot produce plausible fabricated live data',()=>{
  for(const active of [null,7,[],{}, {visitors:-1},{visitors:'1.5'},{visitors:'9007199254740993'},{visitors:null}])assert.equal(build({...sources,active}).active.status,'unavailable');
  for(const countries of [null,{},[{x:'US'}],[{x:null,y:1}],[{x:'US',y:-1}],[{x:'US',y:'1.5'}],[{x:'US',y:1},{x:'US',y:2}],[{x:'NG',y:Number.MAX_SAFE_INTEGER},{x:'US',y:1}],Array.from({length:1001},(_,i)=>({x:'unknown'+i,y:1}))])assert.equal(build({...sources,countries}).countries.status,'unavailable');
  assert.throws(()=>build(sources,{now:new Date('bad')}));assert.throws(()=>build(sources,{completedAt:new Date(now.getTime()-1)}));assert.throws(()=>build(sources,{countriesTruncated:'true'}));
  assert.deepEqual(parseWebLiveQuery({}),{});for(const query of [null,[],{days:'1'},{window:'300'},{country:['US']},{limit:'50'}])assert.throws(()=>parseWebLiveQuery(query),error=>error.status===400);
});

test('real Umami live adapter reads supported active response and bounded country metrics with independent failures',async()=>{
  let mode='valid',logins=0;const calls=[];
  const upstream=createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');res.setHeader('Content-Type','application/json');
    if(url.pathname==='/api/auth/login'){logins++;return res.end(JSON.stringify({token:'live-token'}));}
    calls.push({path:url.pathname,query:Object.fromEntries(url.searchParams),auth:req.headers.authorization});
    if(req.headers.authorization!=='Bearer live-token'){res.statusCode=401;return res.end('{}');}
    const active=url.pathname.endsWith('/active');
    if(mode==='failed' || mode==='country-failed'&&!active){res.statusCode=503;return res.end('{"secret":"private-source-body"}');}
    res.end(JSON.stringify(active ? mode==='active-invalid'?{}:mode==='zero'?{visitors:0}:sources.active : mode==='cap'?Array.from({length:1001},(_,i)=>({x:'unknown'+i,y:1})):mode==='zero'?[]:sources.countries));
  });
  await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
  const saved=Object.fromEntries(['UMAMI_BASE_URL','UMAMI_USERNAME','UMAMI_PASSWORD'].map(key=>[key,process.env[key]]));Object.assign(process.env,{UMAMI_BASE_URL:`http://127.0.0.1:${upstream.address().port}`,UMAMI_USERNAME:'private-user',UMAMI_PASSWORD:'private-password'});
  try {
    const clock=new Date('2026-01-01T12:00:00.000Z'),result=await fetchUmamiLive('live-site',{now:clock});assert.equal(result.status,'connected');assert.equal(logins,1);assert.equal(calls.length,2);
    assert.equal(calls[0].auth,'Bearer live-token');const country=calls.find(call=>call.path.endsWith('/metrics'));assert.deepEqual(country.query,{type:'country',startAt:String(clock.getTime()-300000),endAt:String(clock.getTime()),limit:'1001',offset:'0'});assert.equal(calls.some(call=>call.path==='/api/websites/live-site/active'),true);
    mode='country-failed';const partial=await fetchUmamiLive('live-site');assert.equal(partial.status,'partial');assert.equal(partial.data.active.visitors,7);assert.equal(partial.data.countries.knownCountryVisitors,null);
    mode='active-invalid';const bad=await fetchUmamiLive('live-site');assert.equal(bad.status,'partial');assert.equal(bad.data.countries.knownCountryVisitors,10);assert.equal(bad.data.active.visitors,null);
    mode='cap';const cap=await fetchUmamiLive('live-site');assert.equal(cap.status,'partial');assert.equal(cap.data.countries.coverage.sourceRows,1000);assert.equal(cap.data.countries.rows[0].observedVisitors,1000);assert.equal(cap.data.countries.rows[0].visitors,null);
    mode='failed';assert.equal((await fetchUmamiLive('live-site')).status,'unavailable');mode='zero';const zero=await fetchUmamiLive('live-site');assert.equal(zero.data.active.visitors,0);assert.equal(zero.data.countries.knownCountryVisitors,0);
    delete process.env.UMAMI_PASSWORD;assert.equal((await fetchUmamiLive('live-site')).status,'not-configured');
    for(const secret of ['private-user','private-password','live-token','private-source-body'])assert.equal(JSON.stringify(result).includes(secret),false);
  }finally{for(const[key,value]of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}await new Promise(resolve=>upstream.close(resolve));}
});

test('actual aggregate live GET permits viewers, hides foreign projects and discloses partial/unavailable/synthetic states',async()=>{
  let mode='valid',calls=0;
  const upstream=createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');res.setHeader('Content-Type','application/json');
    if(url.pathname==='/api/auth/login')return res.end(JSON.stringify({token:'live-route-token'}));
    if(req.headers.authorization!=='Bearer live-route-token'){res.statusCode=401;return res.end('{}');}
    calls++;const active=url.pathname.endsWith('/active');
    if(mode==='failed'||mode==='country-failed'&&!active){res.statusCode=503;return res.end('{}');}
    res.end(JSON.stringify(active?sources.active:sources.countries));
  });
  await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));const saved=Object.fromEntries(['UMAMI_BASE_URL','UMAMI_USERNAME','UMAMI_PASSWORD'].map(key=>[key,process.env[key]]));for(const key of Object.keys(saved))delete process.env[key];
  const application=await createApp({mode:'service',seed:false}),server=application.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,request=(path,user,method='GET',body)=>fetch(base+path,{method,headers:{...(user?{Cookie:user.cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  try{
    const users={};for(const name of ['owner','viewer','foreign']){await createAccount(application.db,'live-'+name,'Live-test-long-password');const login=await request('/api/auth/login',null,'POST',{username:'live-'+name,password:'Live-test-long-password'});assert.equal(login.status,200);users[name]={...(await login.json()).user,cookie:login.headers.get('set-cookie').split(';')[0]};}
    const created=await request('/api/projects',users.owner,'POST',{name:'Live fixture',domain:'live.example'});assert.equal(created.status,201);const{project}=await created.json(),path=`/api/projects/${project.id}`;
    assert.equal((await request(`${path}/members/${users.viewer.id}`,users.owner,'PUT',{role:'viewer'})).status,200);
    const missing=await request(`${path}/web-live`,users.viewer);assert.equal(missing.status,200);assert.equal((await missing.json()).active.visitors,null);
    await application.db.query('UPDATE projects SET umami_website_id=$2 WHERE id=$1',[project.id,'live-route-site']);Object.assign(process.env,{UMAMI_BASE_URL:`http://127.0.0.1:${upstream.address().port}`,UMAMI_USERNAME:'private-user',UMAMI_PASSWORD:'private-password'});
    const response=await request(`${path}/web-live`,users.viewer);assert.equal(response.status,200);const result=await response.json();assert.equal(result.active.visitors,7);assert.equal(result.countries.knownCountryVisitors,10);assert.equal(Date.parse(result.window.end)-Date.parse(result.window.start),300000);
    const before=calls;for(const query of ['days=1','country=US&country=NG','window=300','foo=bar'])assert.equal((await request(`${path}/web-live?${query}`,users.owner)).status,400);assert.equal(calls,before);
    assert.equal((await request(`${path}/web-live`,users.foreign)).status,404);assert.equal((await request(`${path}/web-live`)).status,401);
    mode='country-failed';const partial=await request(`${path}/web-live`,users.viewer);assert.equal(partial.status,200);const data=await partial.json();assert.equal(data.sourceStatus,'partial');assert.equal(data.active.visitors,7);assert.equal(data.countries.knownCountryVisitors,null);
    mode='failed';const failed=await request(`${path}/web-live`,users.viewer);assert.equal(failed.status,503);assert.equal((await failed.json()).sourceStatus,'unavailable');
    await application.db.query('UPDATE projects SET is_demo=true WHERE id=$1',[project.id]);const synthetic=await request(`${path}/web-live`,users.viewer);assert.equal((await synthetic.json()).sourceStatus,'synthetic');
    for(const secret of ['live-route-token','private-user','private-password','key_hash','owner_id','latitude','longitude','session_id'])assert.equal(JSON.stringify(result).includes(secret),false);
  }finally{for(const[key,value]of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}await new Promise(resolve=>server.close(resolve));await application.close();await new Promise(resolve=>upstream.close(resolve));}
});
