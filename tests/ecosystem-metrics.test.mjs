import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp } from '../server/app.mjs';
import { createAccount } from '../server/accounts.mjs';
import { buildApiMetrics } from '../server/api-metrics.mjs';
import { assertEcosystemProjectLimit, buildEcosystemMetrics, compareProjectMetrics } from '../server/ecosystem-metrics.mjs';
import { comparisonSql, ecosystemQuery } from '../server/comparison-query.mjs';

const period={start:'2026-01-01T00:00:00.000Z',end:'2026-01-07T23:59:59.999Z'};
const row=(count,buckets=[],status=200)=>({count,buckets,status,path:'/shared'});
function fixture(id,{web='connected',api='connected',apiRows=[],pageviews=10,visitors=3,sessions=5,bounces=2,totalDuration=60,countries=[],pages=[]}={}) {
  const calculated=buildApiMetrics(apiRows);
  return {overview:{project:{id},period,sourceStatus:{web,api},metrics:{pageviews,visitors,...calculated,bounceRate:sessions?bounces/sessions*100:0,avgDuration:sessions?totalDuration/sessions:0},web:{sessions:web === 'synthetic' ? null : sessions},countries,pages},apiRows,webTotals:web === 'connected' ? {sessions,bounces,totalDuration} : null};
}

test('ecosystem uses exact weighted session totals and merged histograms, with deterministic breakdowns',()=>{
  const a=fixture('a',{apiRows:[row(1,[{bound:100,count:1},{bound:1000,count:0}])],countries:[{name:'NG',events:3},{name:'US',events:2}],pages:[{path:'/a',views:4}]}),
    b=fixture('b',{apiRows:[row(99,[{bound:100,count:0},{bound:1000,count:99}],503)],pageviews:30,visitors:7,sessions:15,bounces:3,totalDuration:300,countries:[{name:'KE',events:3},{name:'US',events:1}],pages:[{path:'/b',views:4},{path:'/a',views:1}]});
  const result=buildEcosystemMetrics([a,b],{period});
  assert.equal(result.metrics.pageviews,40);assert.equal(result.metrics.visitorEstimateSum,10);
  assert.equal(result.metrics.sessions,20);assert.equal(result.metrics.bounceRate,25);assert.equal(result.metrics.avgDuration,18);
  assert.equal(result.metrics.apiRequests,100);assert.equal(result.metrics.errorRate,99);assert.equal(result.metrics.successRate,1);
  assert.equal(result.metrics.p95Latency,1000);assert.notEqual(result.metrics.p95Latency,(a.overview.metrics.p95Latency+b.overview.metrics.p95Latency)/2);
  assert.deepEqual(result.statusCodes,[{status:200,count:1},{status:503,count:99}]);
  assert.deepEqual(result.countries,[{name:'KE',events:3},{name:'NG',events:3},{name:'US',events:3}]);
  assert.deepEqual(result.pages,[{path:'/a',views:5},{path:'/b',views:4}]);
  assert.equal(result.scope,'reported-projects-only');assert.equal(result.coverage.sessionMetricsReported,2);
  assert.equal(Object.hasOwn(result.metrics,'visitors'),false);assert.equal(Object.hasOwn(result,'endpoints'),false);
});

test('unknown sources are excluded, reported zero remains zero and synthetic sessions never receive invented weights',()=>{
  const unknown=fixture('unknown',{web:'unavailable',api:'awaiting-data',pageviews:777,visitors:999});
  const empty=buildEcosystemMetrics([unknown],{period});
  assert.equal(empty.metrics.pageviews,null);assert.equal(empty.metrics.apiRequests,null);assert.equal(empty.metrics.avgDuration,null);
  const zero=fixture('zero',{pageviews:0,visitors:0,sessions:0,bounces:0,totalDuration:0});
  const result=buildEcosystemMetrics([zero,unknown,fixture('synthetic',{web:'synthetic',api:'synthetic',apiRows:[row(2)],pageviews:5})],{period});
  assert.equal(result.metrics.pageviews,5);assert.equal(result.metrics.apiRequests,2);assert.equal(result.metrics.p95Latency,null);
  assert.equal(result.metrics.sessions,0);assert.equal(result.metrics.avgDuration,0);assert.equal(result.metrics.bounceRate,0);
  assert.equal(result.coverage.webUnknown,1);assert.equal(result.coverage.apiUnknown,1);assert.equal(result.coverage.syntheticProjects,1);assert.equal(result.coverage.sessionsReported,1);
  assert.equal(result.partial.sessionMetrics,true);
  const synthetic=buildEcosystemMetrics([fixture('synthetic',{web:'synthetic',api:'synthetic'})],{period});
  assert.equal(synthetic.metrics.sessions,null);assert.equal(synthetic.metrics.bounceRate,null);
  const noTotals=fixture('partial');noTotals.webTotals=null;
  assert.equal(buildEcosystemMetrics([noTotals],{period}).metrics.avgDuration,null);
});

test('aggregate inputs reject mismatched periods, duplicate projects, invalid counts/totals and overflow',()=>{
  const a=fixture('a');
  assert.throws(()=>buildEcosystemMetrics([a,a],{period}),/distinct ID/);
  const changed=fixture('changed');changed.overview.period={...period,end:'2026-01-06T23:59:59.999Z'};
  assert.throws(()=>buildEcosystemMetrics([changed],{period}),/same reporting period/);
  for (const change of [entry=>entry.overview.metrics.pageviews=-1,entry=>entry.webTotals.bounces=6,entry=>entry.webTotals.sessions=4,entry=>entry.webTotals.totalDuration=Infinity,entry=>entry.apiRows=[row(1)]]) {
    const entry=fixture('invalid');change(entry);assert.throws(()=>buildEcosystemMetrics([entry],{period}));
  }
  assert.throws(()=>buildEcosystemMetrics([fixture('max',{pageviews:Number.MAX_SAFE_INTEGER}),fixture('overflow')],{period}),/safe numeric range/);
  assert.throws(()=>buildEcosystemMetrics([fixture('max',{countries:[{name:'US',events:Number.MAX_SAFE_INTEGER}]}),fixture('overflow',{countries:[{name:'US',events:1}]})],{period}),/safe numeric range/);
  assert.throws(()=>buildEcosystemMetrics([a],{period:{start:'bad',end:'bad'}}),/invalid period/);
  assert.throws(()=>assertEcosystemProjectLimit(1001),error=>error.status===422);
});

test('metric ordering puts unknown last in either direction and uses project IDs for ties',()=>{
  const rows=[fixture('unknown',{web:'unavailable',api:'awaiting-data'}).overview,fixture('z',{pageviews:10}).overview,fixture('a',{pageviews:10}).overview,fixture('high',{pageviews:100}).overview];
  assert.deepEqual([...rows].sort((a,b)=>compareProjectMetrics(a,b,'pageviews','desc')).map(row=>row.project.id),['high','a','z','unknown']);
  assert.deepEqual([...rows].sort((a,b)=>compareProjectMetrics(a,b,'pageviews','asc')).map(row=>row.project.id),['a','z','high','unknown']);
  for (const field of ['pageviews','visitors','sessions','apiRequests','errorRate','successRate','p50Latency','p95Latency','bounceRate','avgDuration']) assert.equal(comparisonSql({sort:field}).metricSort,true);
  assert.equal(comparisonSql({sort:'apiRequests'}).orderBy,null);
  for (const key of ['limit','offset','sort','direction']) assert.throws(()=>ecosystemQuery({[key]:'1'}),error=>error.status===400);
  for (const input of [null,[],4,'network=mainnet']) assert.throws(()=>ecosystemQuery(input),error=>error.status===400);
});

test('operator aggregate and metric sort evaluate the filtered ecosystem before paging and keep internal inputs private',async()=>{
  const properties=new Map(),statsCalls=new Map(),upstreamPeriods=[];
  const upstream=createServer((req,res)=>{
    res.setHeader('Content-Type','application/json');
    if (req.url === '/api/auth/login') return res.end(JSON.stringify({token:'fixture'}));
    const url=new URL(req.url,'http://localhost'),parts=url.pathname.split('/'),id=parts[3],kind=parts[4];
    const stats=properties.get(id);
    if (!stats) {res.statusCode=404;return res.end('{}');}
    upstreamPeriods.push([url.searchParams.get('startAt'),url.searchParams.get('endAt')]);
    if (kind === 'stats') {statsCalls.set(id,(statsCalls.get(id) ?? 0)+1);return res.end(JSON.stringify(stats));}
    if (kind === 'pageviews') return res.end(JSON.stringify({pageviews:[{x:new Date().toISOString().slice(0,10),y:stats.pageviews}]}));
    const type=url.searchParams.get('type');
    res.end(JSON.stringify([{x:type==='country'?'ng':type==='path'?'/home':type==='referrer'?'https://stellar.org/':'Chrome',y:stats.pageviews}]));
  });
  await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
  const envKeys=['UMAMI_BASE_URL','UMAMI_USERNAME','UMAMI_PASSWORD'],oldEnv=Object.fromEntries(envKeys.map(key=>[key,process.env[key]]));
  process.env.UMAMI_BASE_URL=`http://127.0.0.1:${upstream.address().port}`;process.env.UMAMI_USERNAME='ecosystem-fixture';process.env.UMAMI_PASSWORD='fixture-private-password';
  const service=await createApp({mode:'service',seed:false}),server=service.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,password='Ecosystem-test-long-password';
  const request=(path,user,method='GET',body,token)=>fetch(base+path,{method,headers:{...(user && {Cookie:user.cookie}),...(token && {Authorization:`Bearer ${token}`}),...(body && {'Content-Type':'application/json'})},...(body && {body:JSON.stringify(body)})});
  const json=async(path,user)=>{const response=await request(path,user);assert.equal(response.status,200,await response.clone().text());return response.json();};
  try {
    const users={};
    for (const name of ['operator','viewer','tenant']) {
      await createAccount(service.db,'ecosystem-'+name,password,name==='operator'?'operator':'tenant');
      const response=await request('/api/auth/login',null,'POST',{username:'ecosystem-'+name,password});
      assert.equal(response.status,200);users[name]={...(await response.json()).user,cookie:response.headers.get('set-cookie').split(';')[0]};
    }
    const {operator,viewer,tenant}=users,created=[];
    for (const [name,network] of [['Low','mainnet'],['High','mainnet'],['Unknown','testnet']]) {
      const response=await request('/api/projects',operator,'POST',{name:'Metric '+name,domain:name.toLowerCase()+'.example',network});
      assert.equal(response.status,201);created.push(await response.json());
    }
    const [low,high,unknown]=created;
    for (const [entry,stats,count] of [
      [low,{pageviews:10,visitors:3,visits:5,bounces:2,totaltime:60},7],
      [high,{pageviews:100,visitors:12,visits:15,bounces:3,totaltime:300},70],
    ]) {
      properties.set(entry.project.id,stats);
      await service.db.query('UPDATE projects SET umami_website_id=$1 WHERE id=$1',[entry.project.id]);
      const payload={resourceMetrics:[{scopeMetrics:[{metrics:[{name:'http.server.request.count',sum:{aggregationTemporality:1,dataPoints:[{timeUnixNano:String(BigInt(Date.now())*1000000n),asInt:String(count),attributes:[{key:'http.route',value:{stringValue:'/requests'}},{key:'http.response.status_code',value:{intValue:'200'}}]}]}}]}]}]};
      const ingested=await request('/api/otlp/v1/metrics',null,'POST',payload,entry.apiKey);assert.equal(ingested.status,200);
    }
    await request(`/api/projects/${low.project.id}/members/${viewer.id}`,operator,'PUT',{role:'viewer'});
    for (const who of [viewer,tenant]) for (const route of ['/api/operator/overview','/api/operator/comparison?sort=apiRequests']) assert.equal((await request(route,who)).status,403);
    assert.equal((await request('/api/operator/overview')).status,401);
    const aggregate=await json('/api/operator/overview?network=mainnet&days=7',operator);
    assert.equal(aggregate.metrics.pageviews,110);assert.equal(aggregate.metrics.visitorEstimateSum,15);
    assert.equal(aggregate.metrics.sessions,20);assert.equal(aggregate.metrics.bounceRate,25);assert.equal(aggregate.metrics.avgDuration,18);
    assert.equal(aggregate.metrics.apiRequests,77);assert.equal(aggregate.metrics.p95Latency,null);
    assert.equal(aggregate.coverage.selectedProjects,2);assert.equal(aggregate.coverage.webReported,2);
    assert.equal(statsCalls.get(low.project.id),1);assert.equal(statsCalls.get(high.project.id),1);
    assert.equal(new Set(upstreamPeriods.map(value=>JSON.stringify(value))).size,1);
    const global=await json('/api/operator/overview?days=7',operator);
    assert.equal(global.coverage.selectedProjects,3);assert.equal(global.coverage.webUnknown,1);assert.equal(global.coverage.apiUnknown,1);assert.equal(global.partial.api,true);
    for (const sort of ['pageviews','apiRequests','sessions']) {
      const first=await json(`/api/operator/comparison?sort=${sort}&direction=desc&limit=1&days=7`,operator);
      assert.equal(first.projects[0].project.id,high.project.id);assert.equal(first.total,3);assert.equal(first.nextOffset,1);
    }
    for (const direction of ['asc','desc']) {
      const sorted=await json(`/api/operator/comparison?sort=pageviews&direction=${direction}&days=7`,operator);
      assert.equal(sorted.projects.at(-1).project.id,unknown.project.id);
    }
    const filtered=await json('/api/operator/comparison?sort=pageviews&direction=desc&search=Low&limit=1',operator);
    assert.equal(filtered.projects[0].project.id,low.project.id);assert.equal(filtered.total,1);
    await service.db.query("UPDATE projects SET enrollment='pending' WHERE id=$1",[high.project.id]);
    const approved=await json('/api/operator/overview?enrollment=approved&network=mainnet',operator);
    assert.equal(approved.coverage.selectedProjects,1);assert.equal(approved.metrics.pageviews,10);
    const pending=await json('/api/operator/comparison?enrollment=pending&sort=apiRequests',operator);
    assert.equal(pending.total,1);assert.equal(pending.projects[0].project.id,high.project.id);
    const missing=await json('/api/operator/overview?network=testnet',operator);assert.equal(missing.metrics.pageviews,null);
    const empty=await json('/api/operator/overview?search=does-not-exist',operator);assert.equal(empty.coverage.selectedProjects,0);assert.equal(empty.metrics.apiRequests,null);
    for (const query of ['limit=1','offset=0','sort=pageviews','direction=asc','foo=bar','network=mainnet&network=testnet']) assert.equal((await request('/api/operator/overview?'+query,operator)).status,400);
    const projectReport=await json(`/api/projects/${low.project.id}/overview`,operator);
    const comparison=await json('/api/operator/comparison?sort=pageviews',operator);
    const evidence=await json(`/api/projects/${low.project.id}/evidence`,operator);
    const issued=await request('/api/operator/read-keys',operator,'POST',{}),readKey=(await issued.json()).apiKey;
    const machine=await request('/api/metrics',null,'GET',undefined,readKey);
    for (const result of [aggregate,projectReport,comparison,evidence,await machine.json()]) {
      const serialized=JSON.stringify(result);
      for (const secret of ['apiRows','webTotals','key_hash','owner_id','password_hash','fixture-private-password',low.apiKey,high.apiKey]) assert.equal(serialized.includes(secret),false,secret);
    }
    await service.db.query("INSERT INTO projects(id,name,domain,network,owner_id) SELECT 'cap-'||n,'Cap fixture '||n,'cap.example','testnet',$1 FROM generate_series(1,1001) n",[operator.id]);
    for (const route of ['/api/operator/overview?search=Cap%20fixture','/api/operator/comparison?search=Cap%20fixture&sort=pageviews']) {
      const response=await request(route,operator);assert.equal(response.status,422);assert.match((await response.json()).error,/Narrow the filters/);
    }
    const metadata=await json('/api/operator/comparison?search=Cap%20fixture&limit=1',operator);assert.equal(metadata.total,1001);assert.equal(metadata.projects.length,1);
  } finally {
    await new Promise(resolve=>server.close(resolve));await service.close();await new Promise(resolve=>upstream.close(resolve));
    for (const key of envKeys) {if (oldEnv[key]===undefined) delete process.env[key];else process.env[key]=oldEnv[key];}
  }
});
