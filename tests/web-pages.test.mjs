import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { buildWebPages, parseWebPageQuery, unavailableWebPages } from '../server/web-pages.mjs';
import { fetchUmamiPages } from '../server/umami.mjs';
import { createApp } from '../server/app.mjs';
import { createAccount } from '../server/accounts.mjs';

const row=(name='/home',pageviews=12,visitors=4,visits=5)=>({name,pageviews,visitors,visits,bounces:0,totaltime:0});

test('expanded page counts remain exact; source placeholder zeros never become measured rates or duration',()=>{
  const result=buildWebPages([{name:'/home',pageviews:{value:'12'},visitors:'4',visits:{value:5},bounces:'0',totaltime:{value:'0'}}]);
  assert.deepEqual(result.pages.map(({path,views,visitors,visits,bounceRate,avgDuration})=>({path,views,visitors,visits,bounceRate,avgDuration})),[{path:'/home',views:12,visitors:4,visits:5,bounceRate:null,avgDuration:null}]);
  assert.match(result.pages[0].unavailable.bounceRate,/pinned-source/);assert.match(result.pages[0].unavailable.avgDuration,/pinned-source/);
  assert.equal(result.units.bounceRate,'percent');assert.equal(result.units.avgDuration,'seconds');
  assert.equal(buildWebPages([row('/zero',0,0,0)]).pages[0].views,0);
  assert.deepEqual(buildWebPages([]).pages,[]);assert.equal(buildWebPages([]).total,0);
  for (const state of ['not-configured','unavailable','synthetic']) {
    const absent=unavailableWebPages(state);assert.equal(absent.total,null);assert.equal(absent.selectedTotal,null);assert.equal(absent.sourceStatus,state);
  }
});

test('privacy path collisions sum pageviews but never sum overlapping visitors or visits',()=>{
  const result=buildWebPages([row('/accounts/123?token=secret',8,4,5),row('/accounts/456#secret',10,5,6),row('/contact/private%40example.com',4,2,2),row('/%3Cscript%3E',1,1,1),row('https://unsafe.example/secret',1,1,1)]);
  const combined=result.pages.find(row=>row.path==='/accounts/:id');
  assert.equal(combined.views,18);assert.equal(combined.visitors,null);assert.equal(combined.visits,null);
  assert.equal(combined.unavailable.visitors,'normalized-path-collision-unique-union-unavailable');
  for (const secret of ['123','456','token','secret','example.com','script','unsafe.example']) assert.equal(JSON.stringify(result).includes(secret),false,secret);
  assert.equal(buildWebPages([row('/safe')]).pages[0].name,'/safe');
  assert.equal(buildWebPages([row('/'+ 'z'.repeat(100))]).pages[0].path,'/:redacted');
  assert.throws(()=>buildWebPages([row('/same'),row('/same')]),/repeated/);
  assert.throws(()=>buildWebPages([row('/a/1',Number.MAX_SAFE_INTEGER,1,1),row('/a/2',1,1,1)]),/safe integer/);
});

test('strict source shape rejects partial, ambiguous, unsafe and unexpected nonzero placeholder measurements',()=>{
  for (const source of [null,{},[null],[{...row(),name:7}],[{...row(),pageviews:undefined}],[{...row(),visitors:null}],[{...row(),visits:'1.5'}],[{...row(),pageviews:'9007199254740993'}],[{...row(),pageviews:-1}],[{...row(),visitors:13}],[{...row(),visits:13}],[{...row(),visitors:6,visits:5}],[{...row(),bounces:1}],[{...row(),totaltime:100}],[{...row(),name:'/a'.repeat(1025)}],Array.from({length:1001},(_,i)=>row('/'+i))]) assert.throws(()=>buildWebPages(source));
});

test('search and deterministic null-last sorting precede paging; caps disclose subset scope instead of global totals',()=>{
  const rows=[row('/z',10,5,5),row('/a',20,2,2),row('/accounts/1',5,1,1),row('/accounts/2',5,1,1)];
  const page=buildWebPages(rows,{limit:'1',offset:'1',sort:'views',direction:'desc'});
  assert.equal(page.pages[0].path,'/accounts/:id');assert.equal(page.total,3);assert.equal(page.nextOffset,2);
  assert.equal(buildWebPages(rows,{search:' A ',sort:'path',direction:'asc',limit:1}).pages[0].path,'/a');
  for (const direction of ['asc','desc']) assert.equal(buildWebPages(rows,{sort:'visitors',direction}).pages.at(-1).path,'/accounts/:id');
  assert.deepEqual(buildWebPages(rows,{offset:100000}).pages,[]);
  const capped=buildWebPages(rows,{}, {truncated:true});assert.equal(capped.total,null);assert.equal(capped.selectedTotal,3);assert.equal(capped.coverage.orderingScope,'bounded-source-subset');
  assert.deepEqual(buildWebPages([row('/z',4,2,2),row('/a',4,2,2)]).pages.map(row=>row.path),['/a','/z']);
  const omittedCollision=buildWebPages([row('/accounts/1',4,2,2)],{}, {truncated:true}).pages[0];
  assert.equal(omittedCollision.visitors,null);assert.equal(omittedCollision.visits,null);
  assert.equal(omittedCollision.unavailable.visitors,'truncated-source-unique-union-unavailable');
  assert.equal(omittedCollision.views,4);assert.equal(omittedCollision.measurementScope.views,'selected-source-contribution-lower-bound');
});

test('page query validates controls and reporting ranges before source work',()=>{
  assert.equal(parseWebPageQuery({limit:'50',offset:'100000',search:'a'.repeat(120)}).limit,50);
  for (const query of [null,[],3,{unknown:'x'},{days:2},{days:['7']},{from:'2026-02-30',to:'2026-03-01'},{from:'2026-01-01'},{days:7,from:'2026-01-01',to:'2026-01-02'},{from:'2999-01-01',to:'2999-01-02'},{limit:0},{limit:51},{limit:'01'},{offset:-1},{offset:100001},{limit:'1.5'},{search:'a'.repeat(121)},{search:1},{sort:'password'},{direction:'sideways'}]) assert.throws(()=>parseWebPageQuery(query),error=>error.status===400);
});

test('real Umami adapter bounds source work, uses server auth with one 401 retry, and rejects failed/malformed sources',async()=>{
  let mode='normal',logins=0,retry=true;
  const calls=[];
  const server=createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    res.setHeader('Content-Type','application/json');
    if(url.pathname==='/api/auth/login') {logins++;return res.end(JSON.stringify({token:'fixture-'+logins}));}
    calls.push({path:url.pathname,query:Object.fromEntries(url.searchParams),auth:req.headers.authorization});
    if(retry) {retry=false;res.statusCode=401;return res.end('{}');}
    if(mode==='failed') {res.statusCode=503;return res.end('{"secret":"upstream-body-private"}');}
    const rows=mode==='invalid'?[{name:'/partial'}]:mode==='capped'?Array.from({length:1001},(_,i)=>row('/page/'+i,1,1,1)):mode==='oversized'?Array.from({length:1002},(_,i)=>row('/page/'+i,1,1,1)):[row()];
    res.end(JSON.stringify(rows));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const saved=Object.fromEntries(['UMAMI_BASE_URL','UMAMI_USERNAME','UMAMI_PASSWORD'].map(key=>[key,process.env[key]]));
  Object.assign(process.env,{UMAMI_BASE_URL:`http://127.0.0.1:${server.address().port}`,UMAMI_USERNAME:'private-user',UMAMI_PASSWORD:'private-password'});
  try {
    const result=await fetchUmamiPages('source-id','2026-01-01','2026-01-02');
    assert.equal(result.status,'connected');assert.equal(logins,2);assert.equal(calls.length,2);
    assert.equal(calls[1].path,'/api/websites/source-id/metrics/expanded');
    assert.deepEqual(calls[1].query,{type:'path',startAt:String(Date.parse('2026-01-01')),endAt:String(Date.parse('2026-01-02')),limit:'1001',offset:'0'});
    assert.equal(calls[1].auth,'Bearer fixture-2');
    mode='capped';const capped=await fetchUmamiPages('source-id','2026-01-01','2026-01-02');assert.equal(capped.data.coverage.truncated,true);assert.equal(capped.data.coverage.sourceRows,1000);assert.equal(capped.data.total,null);
    for (const next of ['invalid','failed','oversized']) {mode=next;assert.deepEqual(await fetchUmamiPages('source-id','2026-01-01','2026-01-02'),{status:'unavailable',data:null});}
    assert.deepEqual(await fetchUmamiPages(null,'2026-01-01','2026-01-02'),{status:'not-configured',data:null});
    delete process.env.UMAMI_PASSWORD;assert.equal((await fetchUmamiPages('source-id','2026-01-01','2026-01-02')).status,'not-configured');
    for(const secret of ['private-user','private-password','fixture-2','upstream-body-private']) assert.equal(JSON.stringify(result).includes(secret),false);
  } finally {
    for(const [key,value] of Object.entries(saved)) {if(value===undefined) delete process.env[key];else process.env[key]=value;}
    await new Promise(resolve=>server.close(resolve));
  }
});

test('actual scoped web-pages GET allows viewers, rejects foreign users, and distinguishes unknown, synthetic, failed and measured empty sources',async()=>{
  let sourceMode='valid',sourceCalls=0;
  const upstream=createServer((req,res)=>{
    res.setHeader('Content-Type','application/json');
    if(req.url==='/api/auth/login') return res.end(JSON.stringify({token:'http-fixture-token'}));
    if(req.headers.authorization!=='Bearer http-fixture-token') {res.statusCode=401;return res.end('{}');}
    sourceCalls++;
    if(sourceMode==='failed') {res.statusCode=503;return res.end('{"secret":"private-upstream-body"}');}
    if(!req.url.startsWith('/api/websites/site-fixture/metrics/expanded?')) {res.statusCode=404;return res.end('{}');}
    res.end(JSON.stringify(sourceMode==='empty'?[]:sourceMode==='invalid'?[{name:'/bad'}]:[row('/low',1,1,1),row('/high',30,10,12)]));
  });
  await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
  const saved=Object.fromEntries(['UMAMI_BASE_URL','UMAMI_USERNAME','UMAMI_PASSWORD'].map(key=>[key,process.env[key]]));
  // Configure the source only after project creation to avoid provisioning fixture data.
  for(const key of Object.keys(saved)) delete process.env[key];
  const application=await createApp({mode:'service',seed:false}),server=application.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,request=(path,user,method='GET',body)=>fetch(base+path,{method,headers:{...(user?{Cookie:user.cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  try {
    const users={};
    for(const name of ['owner','viewer','foreign']) {
      await createAccount(application.db,'page-'+name,'Page-test-long-password');
      const login=await request('/api/auth/login',null,'POST',{username:'page-'+name,password:'Page-test-long-password'});assert.equal(login.status,200);
      users[name]={...(await login.json()).user,cookie:login.headers.get('set-cookie').split(';')[0]};
    }
    const created=await request('/api/projects',users.owner,'POST',{name:'Page fixture',domain:'pages.example'});assert.equal(created.status,201);
    const {project}=await created.json(),path=`/api/projects/${project.id}`;
    assert.equal((await request(`${path}/members/${users.viewer.id}`,users.owner,'PUT',{role:'viewer'})).status,200);
    const missing=await request(`${path}/web-pages`,users.viewer);assert.equal(missing.status,200);assert.equal((await missing.json()).sourceStatus,'not-configured');
    await application.db.query('UPDATE projects SET umami_website_id=$2 WHERE id=$1',[project.id,'site-fixture']);
    Object.assign(process.env,{UMAMI_BASE_URL:`http://127.0.0.1:${upstream.address().port}`,UMAMI_USERNAME:'private-user',UMAMI_PASSWORD:'private-password'});
    const response=await request(`${path}/web-pages?from=2026-01-01&to=2026-01-02&sort=views&direction=desc&limit=1`,users.viewer);assert.equal(response.status,200);
    const result=await response.json();assert.equal(result.projectId,project.id);assert.equal(result.pages[0].path,'/high');assert.equal(result.pages[0].views,30);assert.equal(result.total,2);assert.equal(result.pages[0].avgDuration,null);assert.equal(result.period.start,'2026-01-01T00:00:00.000Z');
    const before=sourceCalls;
    for(const query of ['limit=51','limit=1&limit=2','search=a&search=b','days=2','sort=secret','foo=bar']) assert.equal((await request(`${path}/web-pages?${query}`,users.owner)).status,400);
    assert.equal(sourceCalls,before);
    assert.equal((await request(`${path}/web-pages`,users.foreign)).status,404);assert.equal((await request(`${path}/web-pages`)).status,401);
    for(const mode of ['failed','invalid']) {sourceMode=mode;const bad=await request(`${path}/web-pages`,users.viewer);assert.equal(bad.status,503);const data=await bad.json();assert.equal(data.total,null);assert.equal(data.sourceStatus,'unavailable');assert.deepEqual(data.pages,[]);}
    sourceMode='empty';const empty=await request(`${path}/web-pages`,users.viewer);assert.equal(empty.status,200);assert.equal((await empty.json()).total,0);
    await application.db.query('UPDATE projects SET is_demo=true WHERE id=$1',[project.id]);
    const synthetic=await request(`${path}/web-pages`,users.viewer);assert.equal((await synthetic.json()).sourceStatus,'synthetic');
    for(const secret of ['private-user','private-password','http-fixture-token','private-upstream-body','key_hash','owner_id']) assert.equal(JSON.stringify(result).includes(secret),false);
  } finally {
    for(const [key,value] of Object.entries(saved)) {if(value===undefined) delete process.env[key];else process.env[key]=value;}
    await new Promise(resolve=>server.close(resolve));await application.close();await new Promise(resolve=>upstream.close(resolve));
  }
});
