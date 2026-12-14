import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp } from '../server/app.mjs';
import { createAccount } from '../server/accounts.mjs';
import { apiServiceFilter, buildApiServices, filterApiServices, parseApiService, UNATTRIBUTED_SERVICE, validateApiServiceCoverage } from '../server/api-services.mjs';
import { initializeRollups, readDailyApi, expireMetrics } from '../server/rollups.mjs';
import { storeMetrics } from '../server/ingestion.mjs';
import { buildMetricGrowth, growthPeriods } from '../server/metric-growth.mjs';
import { buildEcosystemMetrics } from '../server/ecosystem-metrics.mjs';

const DAY=86400000;
function point(id,service,count,time=new Date().toISOString()) {
  return {id,service,count,type:'api',source:'server',metric:'http.server.request.duration',path:'/shared',status:200,errors:0,duration:100,timestamp:time,buckets:[{bound:100,count},{bound:null,count:0}]};
}

test('pure observed-service grouping validates selectors and merges metrics without averaging percentiles',()=>{
  for (const input of ['',null,[],{},3,['A','B'],' A','a/b','a'.repeat(81),':all']) assert.throws(()=>parseApiService(input),error=>error.status===400);
  assert.equal(parseApiService(undefined),undefined);assert.equal(parseApiService('api.v1-prod'),'api.v1-prod');assert.equal(parseApiService(UNATTRIBUTED_SERVICE),UNATTRIBUTED_SERVICE);
  const rows=[point('a','A',10),point('b','B',30),point('legacy',null,7),point('a2','A',20)];
  const catalog=buildApiServices(rows);
  assert.deepEqual(validateApiServiceCoverage({...catalog.coverage,secret:'discarded'}),catalog.coverage);
  assert.throws(()=>validateApiServiceCoverage({...catalog.coverage,unattributedRequests:100}),/Inconsistent/);
  assert.throws(()=>validateApiServiceCoverage({...catalog.coverage,totalRequests:-1}),/Invalid/);
  assert.deepEqual(catalog.services.map(row=>[row.key,row.service,row.apiRequests]),[['A','A',30],['B','B',30],[UNATTRIBUTED_SERVICE,null,7]]);
  assert.equal(catalog.services[0].p95Latency,100);assert.equal(catalog.coverage.unattributedRequests,7);assert.equal(catalog.coverage.totalRequests,67);
  assert.equal(filterApiServices(rows,'A').reduce((sum,row)=>sum+row.count,0),30);
  assert.equal(filterApiServices(rows,UNATTRIBUTED_SERVICE).length,1);assert.deepEqual(filterApiServices(rows,'unknown'),[]);
  assert.throws(()=>buildApiServices([point('bad','bad/name',1)]),/Invalid stored/);
  const periods=growthPeriods({days:1},new Date('2026-12-04T12:00:00Z'));
  assert.throws(()=>buildMetricGrowth({filter:apiServiceFilter('A')},{filter:apiServiceFilter('B')},{periods}),/same API service filter/);
  const snapshot=(count,coverage)=>({filter:apiServiceFilter('A'),apiServiceCoverage:coverage,sourceStatus:{web:'not-configured',api:'connected'},metrics:{pageviews:null,visitors:null,apiRequests:count,acceptedEvents:null,errorRate:0,successRate:100,p50Latency:100,p95Latency:100},web:{sessions:null}});
  const previousGap=buildMetricGrowth(snapshot(10,buildApiServices([point('a','A',10)]).coverage),snapshot(5,buildApiServices([point('a','A',5),point('old',null,7)]).coverage),{periods});
  assert.equal(previousGap.metrics.apiRequests.current,10);assert.equal(previousGap.metrics.apiRequests.previous,5);
  assert.equal(previousGap.metrics.apiRequests.reason,'service-attribution-incomplete');assert.equal(previousGap.metrics.apiRequests.relativeChangePercent,null);
  const period={start:'2026-01-01T00:00:00.000Z',end:'2026-01-01T23:59:59.999Z'};
  assert.throws(()=>buildEcosystemMetrics([{overview:{project:{id:'mismatch'},period,filter:apiServiceFilter('A'),sourceStatus:{web:'not-configured',api:'connected'},metrics:{pageviews:null,visitors:null,apiRequests:1}},apiRows:[point('b','B',1)]}],{period,service:'A'}),/do not match the selected service/);
});

test('legacy aggregate migration preserves every total and bucket, runs once, and separates new A/B writes',async()=>{
  const app=await createApp({seed:false});
  const {db}=app;
  try {
    // Recreate only the historical table in this isolated, empty temporary fixture.
    await db.exec(`DROP TABLE api_daily;
      CREATE TABLE api_daily(project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,day DATE NOT NULL,path TEXT NOT NULL,status INT NOT NULL,layout TEXT NOT NULL,bounds DOUBLE PRECISION[] NOT NULL,counts BIGINT[] NOT NULL,requests BIGINT NOT NULL,last_at TIMESTAMPTZ NOT NULL,PRIMARY KEY(project_id,day,path,status,layout));
      DELETE FROM data_migrations WHERE name IN ('api_daily_service_v2','api_daily_method_v3');`);
    const project={id:'legacy-service-project',key_hash:'fixture-key'},time=new Date().toISOString(),day=time.slice(0,10);
    await db.query("INSERT INTO projects(id,name,domain,network,owner_id,key_hash) VALUES($1,'Legacy','legacy.example','testnet','demo-tenant',$2)",[project.id,project.key_hash]);
    await db.query("INSERT INTO api_daily VALUES($1,$2,'/shared',200,'legacy',ARRAY[100,NULL]::float8[],ARRAY[3,4]::bigint[],7,$3)",[project.id,day,time]);
    await db.query('INSERT INTO records(id,project_id,ts,data) VALUES($1,$2,$3,$4)',['old-raw',project.id,time,JSON.stringify(point('old-raw','lost-service',7,time))]);
    const before=(await db.query('SELECT * FROM api_daily')).rows;
    await initializeRollups(db);
    const after=(await db.query('SELECT * FROM api_daily')).rows;
    assert.deepEqual(after.map(({service,method,...row})=>row),before);assert.equal(after[0].service,'');
    // Reinitialization cannot replay the retained raw row over this older aggregate.
    await initializeRollups(db);assert.deepEqual((await db.query('SELECT * FROM api_daily')).rows,after);
    assert.equal((await db.query("SELECT count(*) FROM data_migrations WHERE name='api_daily_service_v2'")).rows[0].count,1);
    assert.deepEqual(await storeMetrics(db,project,{records:[point('new-a','A',10,time),point('new-b','B',30,time)],rejected:0}),{accepted:2,duplicate:0});
    const rows=await readDailyApi(db,project.id,day,day);
    assert.deepEqual(rows.map(row=>[row.service,row.count]),[[null,7],['A',10],['B',30]]);
    assert.deepEqual(rows.find(row=>row.service===null).buckets,[{bound:100,count:3},{bound:null,count:4}]);
    assert.equal(rows.reduce((sum,row)=>sum+row.count,0),47);
    await initializeRollups(db);assert.deepEqual(await readDailyApi(db,project.id,day,day),rows);
    assert.ok((await db.query("SELECT indexname FROM pg_indexes WHERE tablename='api_daily'")).rows.some(row=>row.indexname==='api_daily_day'));
    await expireMetrics(db,new Date(Date.now()+15*DAY));assert.deepEqual(await readDailyApi(db,project.id,day,day),rows);
    assert.equal((await db.query('SELECT count(*) FROM records WHERE project_id=$1',[project.id])).rows[0].count,0);
    await db.query('DELETE FROM projects WHERE id=$1',[project.id]);
    assert.deepEqual(await readDailyApi(db,project.id,day,day),[]);
  } finally {await app.close();}
});

test('HTTP service filters agree across project, export, growth, health and global reports while web traffic stays unfiltered',async()=>{
  const upstream=createServer((req,res)=>{
    res.setHeader('Content-Type','application/json');
    if (req.url === '/api/auth/login') return res.end(JSON.stringify({token:'fixture'}));
    const url=new URL(req.url,'http://localhost');
    if (url.pathname.endsWith('/stats')) return res.end(JSON.stringify({pageviews:15,visitors:4,visits:5,bounces:1,totaltime:100}));
    if (url.pathname.endsWith('/pageviews')) return res.end(JSON.stringify({pageviews:[{x:new Date(Number(url.searchParams.get('startAt'))).toISOString().slice(0,10)+(url.searchParams.get('unit')==='hour'?'T12':''),y:15}]}));
    return res.end('[]');
  });
  await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
  const envKeys=['UMAMI_BASE_URL','UMAMI_USERNAME','UMAMI_PASSWORD'],previousEnv=Object.fromEntries(envKeys.map(key=>[key,process.env[key]]));
  process.env.UMAMI_BASE_URL=`http://127.0.0.1:${upstream.address().port}`;process.env.UMAMI_USERNAME='services-fixture';process.env.UMAMI_PASSWORD='private-upstream-password';
  const app=await createApp({mode:'service',seed:false}),server=app.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,password='Service-fixture-long-password';
  const request=(path,user,method='GET',body,token)=>fetch(base+path,{method,headers:{...(user && {Cookie:user.cookie}),...(token && {Authorization:`Bearer ${token}`}),...(body && {'Content-Type':'application/json'})},...(body && {body:JSON.stringify(body)})});
  const json=async(path,user)=>{const response=await request(path,user);assert.equal(response.status,200,await response.clone().text());return response.json();};
  try {
    const users={};
    for (const name of ['owner','viewer','outsider','operator']) {
      await createAccount(app.db,'services-'+name,password,name==='operator'?'operator':'tenant');
      const response=await request('/api/auth/login',null,'POST',{username:'services-'+name,password});assert.equal(response.status,200);
      users[name]={...(await response.json()).user,cookie:response.headers.get('set-cookie').split(';')[0]};
    }
    const {owner,viewer,outsider,operator}=users;
    const created=await request('/api/projects',owner,'POST',{name:'Service main',domain:'services.example'});assert.equal(created.status,201);
    const {project,apiKey}=await created.json(),path=`/api/projects/${project.id}`;
    assert.equal((await request(`${path}/members/${viewer.id}`,owner,'PUT',{role:'viewer'})).status,200);
    await app.db.query('UPDATE projects SET umami_website_id=id WHERE id=$1',[project.id]);
    const today=new Date();today.setUTCHours(0,0,0,0);
    const yesterday=new Date(today.getTime()-DAY),prior=new Date(today.getTime()-2*DAY);
    async function ingest(key,name,count,date) {
      const timestamp=new Date(date.getTime()+12*3600000);
      const payload={resourceMetrics:[{resource:{attributes:[{key:'service.name',value:{stringValue:name}}]},scopeMetrics:[{metrics:[{name:'http.server.request.duration',unit:'ms',histogram:{aggregationTemporality:1,dataPoints:[{timeUnixNano:String(BigInt(timestamp.getTime())*1000000n),count:String(count),sum:count*100,explicitBounds:[100],bucketCounts:[String(count),'0'],attributes:[{key:'http.route',value:{stringValue:'/shared'}},{key:'http.response.status_code',value:{intValue:'200'}},{key:'user.email',value:{stringValue:'never-store@example.com'}}]}]}}]}]}]};
      const response=await request('/api/otlp/v1/metrics',null,'POST',payload,key);assert.equal(response.status,200,await response.clone().text());
    }
    for (const [name,count,date] of [['A',10,yesterday],['B',30,yesterday],['A',5,prior],['B',15,prior]]) await ingest(apiKey,name,count,date);
    const date=yesterday.toISOString().slice(0,10),query=`from=${date}&to=${date}`;
    const attributedHours=await json(`${path}/overview?${query}&service=A`,owner);
    assert.equal(attributedHours.hourlyStatus,'available');assert.equal(attributedHours.hourlySeries.reduce((sum,row)=>sum+row.api,0),10);
    assert.equal(attributedHours.hourlySeries.reduce((sum,row)=>sum+row.web,0),15);
    const completeGrowth=await json(`${path}/growth?days=1&service=A`,owner);
    assert.equal(completeGrowth.metrics.apiRequests.relativeChangePercent,100);
    await app.db.query("INSERT INTO api_daily(project_id,day,service,path,status,layout,bounds,counts,requests,last_at) VALUES($1,$2,'','/shared',200,'legacy',ARRAY[100,NULL]::float8[],ARRAY[7,0]::bigint[],7,$3)",[project.id,date,yesterday.toISOString()]);
    const all=await json(`${path}/overview?${query}`,owner);assert.equal(all.metrics.apiRequests,47);
    const selected=await json(`${path}/overview?${query}&service=A`,viewer);
    assert.equal(selected.metrics.apiRequests,10);assert.equal(selected.endpoints[0].requests,10);assert.equal(selected.statusCodes[0].count,10);assert.equal(selected.series[0].api,10);
    assert.equal(selected.metrics.pageviews,all.metrics.pageviews);assert.equal(selected.web.sessions,all.web.sessions);assert.equal(selected.filter.webScope,'all-project-web-traffic');
    assert.equal(selected.filter.service,'A');assert.equal(selected.hourlyStatus,'service-attribution-incomplete');
    assert.deepEqual(selected.apiServices.map(row=>[row.key,row.apiRequests]),[['B',30],['A',10],[UNATTRIBUTED_SERVICE,7]]);
    const catalog=await json(`${path}/services?${query}&service=A`,viewer);assert.equal(catalog.metrics.apiRequests,10);assert.equal(catalog.coverage.unattributedRequests,7);assert.equal(catalog.services.length,3);
    const unknown=await json(`${path}/overview?${query}&service=unknown`,owner);assert.equal(unknown.metrics.apiRequests,null);assert.equal(unknown.sourceStatus.api,'awaiting-data');assert.equal(unknown.metrics.pageviews,15);
    const legacy=await json(`${path}/overview?${query}&service=%3Aunattributed`,owner);assert.equal(legacy.metrics.apiRequests,7);
    const evidence=await json(`${path}/evidence?${query}&service=A`,owner);assert.equal(evidence.metrics.apiRequests,10);assert.equal(evidence.filter.service,'A');assert.equal(evidence.apiServiceCoverage.unattributedRequests,7);
    const exported=await request(`${path}/export?${query}&service=A`,owner);assert.equal(exported.status,200);assert.equal(exported.headers.get('x-curve-api-service'),'A');assert.match(exported.headers.get('content-disposition'),/-service-A.csv/);
    assert.equal(exported.headers.get('x-curve-api-service-attribution-complete'),'false');
    assert.equal(await exported.text(),`date,pageviews,api_requests\r\n${date},15,10\r\n`);
    const health=await json(`${path}/collection-health?${query}&service=A`,owner);assert.equal(health.counts.apiRequests,10);assert.equal(health.filter.service,'A');assert.match(health.exclusions.qualityScope,/counters cover all services/);
    assert.equal(health.apiServiceCoverage.unattributedRequests,7);assert.ok(health.warnings.some(warning=>warning.code==='service_attribution_incomplete'));
    const growth=await json(`${path}/growth?days=1&service=A`,owner);assert.equal(growth.metrics.apiRequests.current,10);assert.equal(growth.metrics.apiRequests.previous,5);assert.equal(growth.metrics.apiRequests.relativeChangePercent,null);assert.equal(growth.filter.service,'A');
    assert.equal(growth.metrics.apiRequests.reason,'service-attribution-incomplete');assert.equal(growth.metrics.apiRequests.state,'unavailable');assert.equal(growth.source.current.apiServiceCoverage.unattributedRequests,7);
    assert.equal(growth.metrics.acceptedEvents.reason,'service-attribution-incomplete');assert.equal(growth.metrics.pageviews.state,'available');
    const events=await json(`${path}/events?service=A`,viewer);assert.ok(events.events.length);assert.ok(events.events.every(row=>row.type!=='api'||row.service==='A'));
    for (const route of ['/services','/overview','/evidence','/export','/collection-health','/growth','/events']) {
      assert.equal((await request(`${path}${route}?service=A&service=B`,owner)).status,400);
      assert.equal((await request(`${path}${route}?service=A`,outsider)).status,404);
    }
    const global=await json(`/api/operator/overview?${query}&service=A`,operator);assert.equal(global.metrics.apiRequests,10);assert.equal(global.filter.service,'A');assert.equal(global.apiServices[0].projectId,project.id);
    assert.equal(global.coverage.unattributedRequests,7);assert.equal(global.partial.serviceAttribution,true);
    const comparison=await json(`/api/operator/comparison?${query}&service=A&sort=apiRequests`,operator);assert.equal(comparison.projects[0].metrics.apiRequests,10);assert.equal(comparison.filter.service,'A');
    for (const route of ['/api/operator/overview?service=A','/api/operator/comparison?service=A']) assert.equal((await request(route,viewer)).status,403);
    const issued=await request('/api/operator/read-keys',operator,'POST',{}),readKey=(await issued.json()).apiKey;
    const machineResponse=await request(`/api/metrics?${query}&service=A`,null,'GET',undefined,readKey),machine=await machineResponse.json();
    assert.equal(machineResponse.status,200);assert.equal(machine.projects[0].metrics.apiRequests,10);assert.equal(machine.filter.service,'A');
    const secondCreated=await request('/api/projects',owner,'POST',{name:'Service second',domain:'second-services.example'}),second=await secondCreated.json();
    await ingest(second.apiKey,'A',5,yesterday);
    const pair=await json(`/api/operator/overview?${query}&service=A`,operator);
    assert.equal(pair.metrics.apiRequests,15);assert.equal(pair.apiServices.length,2);assert.equal(new Set(pair.apiServices.map(row=>row.projectId)).size,2);
    for (const result of [selected,catalog,evidence,health,growth,events,global,comparison,machine]) {
      const serialized=JSON.stringify(result);
      for (const secret of ['key_hash','password_hash','owner_id',apiKey,'private-upstream-password','never-store@example.com']) assert.equal(serialized.includes(secret),false,secret);
    }
    // More than the raw diagnostic limit of newer B rows must not hide older A observations.
    const currentProject=(await app.db.query('SELECT * FROM projects WHERE id=$1',[project.id])).rows[0];
    await storeMetrics(app.db,currentProject,{records:Array.from({length:21},(_,index)=>point('newer-b-'+index,'B',1,new Date(yesterday.getTime()+(13*3600+index)*1000).toISOString())),rejected:0});
    const recents=await json(`${path}/overview?${query}&service=A`,owner);
    assert.ok(recents.recentEvents.some(row=>row.type==='api' && row.service==='A'));
    assert.ok(recents.recentEvents.every(row=>row.type!=='api'||row.service==='A'));
  } finally {
    await new Promise(resolve=>server.close(resolve));await app.close();await new Promise(resolve=>upstream.close(resolve));
    for (const key of envKeys) {if(previousEnv[key]===undefined)delete process.env[key];else process.env[key]=previousEnv[key];}
  }
});
