import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { createAccount } from '../server/accounts.mjs';
import { normalizeHttpMethod, parseOtlp } from '../server/core.mjs';
import { initializeRollups, readDailyApi, expireMetrics } from '../server/rollups.mjs';
import { storeMetrics } from '../server/ingestion.mjs';
import { buildApiEndpoints, parseEndpointQuery } from '../server/api-endpoints.mjs';

const period={start:'2026-01-01T00:00:00.000Z',end:'2026-01-07T23:59:59.999Z'};
function observation({id='fixture',service='api',method='GET',path='/pay',count=10,status=200,bound=100,time='2026-01-02T12:00:00.000Z'}={}) {
  return {id,service,method,path,count,status,buckets:bound === null ? [] : [{bound,count}],timestamp:time,type:'api',source:'server',metric:'http.server.request.duration',errors:status>=400?count:0,duration:100};
}
const build=(rows,query={})=>buildApiEndpoints(rows,query,{period});

test('endpoint selectors validate strict bounded inputs and canonical method tokens',()=>{
  assert.equal(normalizeHttpMethod('get'),'GET');assert.equal(normalizeHttpMethod('M-SEARCH'),'M-SEARCH');assert.equal(normalizeHttpMethod('_OTHER'),'_OTHER');
  for (const value of [undefined,null,4,'','GET /secret',' GEt','G'.repeat(33),'GET\r\nX:secret']) assert.equal(normalizeHttpMethod(value),null);
  assert.equal(parseEndpointQuery({method:'post',status:'2xx',limit:'100',latencyThresholdMs:'.5'}).method,'POST');
  for (const query of [null,[],4,{foo:'bar'},{method:['GET','POST']},{method:'GET /'},{service:[]},{status:'600'},{status:'99'},{status:'2XX'},{status:200.5},{health:'good'},{sort:'apiKey'},{direction:'sideways'},{limit:0},{limit:101},{offset:-1},{offset:100001},{limit:'1.5'},{search:'a'.repeat(101)},{search:1},{latencyThresholdMs:'Infinity'},{latencyThresholdMs:0},{latencyThresholdMs:60001},{latencyThresholdMs:' 500 '},{from:'2026-02-30',to:'2026-03-01'},{from:'2026-01-01'},{days:'7',from:'2026-01-01',to:'2026-01-01'},{days:['7','30']}]) assert.throws(()=>parseEndpointQuery(query),error=>error.status===400);
});

test('endpoint groups preserve method/service boundaries and classify full groups before status filtering',()=>{
  const rows=[observation(),observation({status:503,count:2}),observation({method:'POST',count:30,bound:1000}),observation({method:null,count:7}),observation({service:'other',method:null,count:3})];
  const all=build(rows,{service:'api'});
  assert.equal(all.endpoints.length,3);assert.equal(new Set(all.endpoints.map(row=>row.id)).size,3);
  assert.equal(all.coverage.totalRequests,49);assert.equal(all.coverage.unattributedRequests,7);assert.equal(all.coverage.partial,true);
  assert.deepEqual(all.endpoints.map(row=>[row.method,row.requests,row.health]),[['POST',30,'elevated-latency'],['GET',12,'errors'],[null,7,'healthy']]);
  const successful=build(rows,{service:'api',method:'GET',status:'success',health:'errors'});
  assert.equal(successful.total,1);assert.equal(successful.endpoints[0].requests,10);assert.equal(successful.endpoints[0].errorRate,0);assert.equal(successful.endpoints[0].health,'errors');
  assert.equal(successful.healthScope,'all-statuses-in-selected-service/method/window');
  assert.equal(build(rows,{status:'5xx'}).endpoints[0].requests,2);assert.equal(build(rows,{status:'503'}).endpoints[0].requests,2);
  assert.equal(build(rows,{service:'api',method:':unattributed'}).endpoints[0].method,null);
  assert.equal(build(rows,{method:'POST',latencyThresholdMs:1000}).endpoints[0].health,'healthy');
  assert.equal(build(rows,{method:'POST',latencyThresholdMs:999}).endpoints[0].health,'elevated-latency');
  assert.equal(build([observation({bound:null})]).endpoints[0].health,'unknown');
  assert.equal(build([observation({count:0})]).endpoints[0].health,'unknown');
});

test('search, null-last ordering, tuple ties and paging apply to all matching endpoint groups',()=>{
  const rows=[observation({path:'/slow',bound:1000}),observation({path:'/fast',bound:100}),observation({path:'/counter',bound:null,time:null}),observation({service:'other',path:'/fast',bound:100})];
  for (const direction of ['asc','desc']) assert.equal(build(rows,{sort:'p95Latency',direction}).endpoints.at(-1).path,'/counter');
  for (const direction of ['asc','desc']) assert.equal(build(rows,{sort:'lastSeenAt',direction}).endpoints.at(-1).path,'/counter');
  const page=build(rows,{sort:'p95Latency',direction:'desc',limit:1});assert.equal(page.total,4);assert.equal(page.endpoints[0].path,'/slow');assert.equal(page.nextOffset,1);
  assert.deepEqual(build(rows,{search:' FaSt ',sort:'path',direction:'asc'}).endpoints.map(row=>row.service),['api','other']);
  assert.equal(build(rows,{search:'OTHER'}).total,1);assert.equal(build(rows,{search:'GET'}).total,4);assert.equal(build(rows,{search:'%'}).total,0);
  const beyond=build(rows,{offset:10});assert.equal(beyond.total,4);assert.deepEqual(beyond.endpoints,[]);assert.equal(beyond.nextOffset,null);
  for (const row of [observation({count:-1}),observation({time:'bad'}),observation({method:'GET /bad'})]) assert.throws(()=>build([row]));
  assert.throws(()=>build([observation({count:Number.MAX_SAFE_INTEGER}),observation({count:1,method:'POST'})]),/safe integer range/);
});

test('method migration preserves old service aggregates exactly and separates new GET/POST writes without recounting',async()=>{
  const app=await createApp({seed:false}),{db}=app;
  try {
    // Only the empty temporary test table is replaced to model the pre-method service-v2 schema.
    await db.exec(`DROP TABLE api_daily;
      CREATE TABLE api_daily(project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,day DATE NOT NULL,service TEXT NOT NULL DEFAULT '',path TEXT NOT NULL,status INT NOT NULL,layout TEXT NOT NULL,bounds DOUBLE PRECISION[] NOT NULL,counts BIGINT[] NOT NULL,requests BIGINT NOT NULL,last_at TIMESTAMPTZ NOT NULL,PRIMARY KEY(project_id,day,service,path,status,layout));
      DELETE FROM data_migrations WHERE name='api_daily_method_v3';`);
    const project={id:'method-migration',key_hash:'fixture-key'},time=new Date().toISOString(),day=time.slice(0,10);
    await db.query("INSERT INTO projects(id,name,domain,network,owner_id,key_hash) VALUES($1,'Method migration','methods.example','testnet','demo-tenant',$2)",[project.id,project.key_hash]);
    await db.query("INSERT INTO api_daily VALUES($1,$2,'api','/pay',200,'legacy',ARRAY[100,NULL]::float8[],ARRAY[3,4]::bigint[],7,$3)",[project.id,day,time]);
    await db.query('INSERT INTO records(id,project_id,ts,data) VALUES($1,$2,$3,$4)',['old-known-get',project.id,time,JSON.stringify(observation({id:'old-known-get',method:'GET',count:7,time}))]);
    const before=(await db.query('SELECT * FROM api_daily')).rows;
    await initializeRollups(db);const after=(await db.query('SELECT * FROM api_daily')).rows;
    assert.deepEqual(after.map(({method,...rest})=>rest),before);assert.equal(after[0].method,'');
    await initializeRollups(db);assert.deepEqual((await db.query('SELECT * FROM api_daily')).rows,after);
    await storeMetrics(db,project,{records:[observation({id:'new-get',method:'GET',count:10,time}),observation({id:'new-post',method:'POST',count:30,time})],rejected:0});
    const rows=await readDailyApi(db,project.id,day,day);
    assert.deepEqual(rows.map(row=>[row.service,row.method,row.count]),[['api',null,7],['api','GET',10],['api','POST',30]]);
    assert.deepEqual(rows[0].buckets,[{bound:100,count:3},{bound:null,count:4}]);
    await initializeRollups(db);assert.deepEqual(await readDailyApi(db,project.id,day,day),rows);
    await expireMetrics(db,new Date(Date.now()+15*86400000));assert.deepEqual(await readDailyApi(db,project.id,day,day),rows);
    await db.query('DELETE FROM projects WHERE id=$1',[project.id]);assert.deepEqual(await readDailyApi(db,project.id,day,day),[]);
  } finally {await app.close();}
});

test('HTTP intake retains safe methods only and endpoint results support viewer filters with tenant isolation',async()=>{
  const app=await createApp({mode:'service',seed:false}),server=app.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,password='Endpoint-test-long-password';
  const request=(path,user,method='GET',body,key)=>fetch(base+path,{method,headers:{...(user && {Cookie:user.cookie}),...(key && {Authorization:`Bearer ${key}`}),...(body && {'Content-Type':'application/json'})},...(body && {body:JSON.stringify(body)})});
  const json=async(path,user)=>{const response=await request(path,user);assert.equal(response.status,200,await response.clone().text());return response.json();};
  try {
    const users={};
    for (const name of ['owner','viewer','outsider']) {
      await createAccount(app.db,'endpoint-'+name,password);
      const response=await request('/api/auth/login',null,'POST',{username:'endpoint-'+name,password});assert.equal(response.status,200);
      users[name]={...(await response.json()).user,cookie:response.headers.get('set-cookie').split(';')[0]};
    }
    const {owner,viewer,outsider}=users;
    const created=await request('/api/projects',owner,'POST',{name:'Endpoint fixture',domain:'endpoints.example'});assert.equal(created.status,201);
    const {project,apiKey}=await created.json(),path=`/api/projects/${project.id}`;
    assert.equal((await request(`${path}/members/${viewer.id}`,owner,'PUT',{role:'viewer'})).status,200);
    const time=String(BigInt(Date.now()-1000)*1000000n);
    const attribute=(key,value)=>({key,value:{stringValue:value}});
    const dataPoints=[['get',10,200,'http.request.method'],['POST',30,200,'http.request.method'],['GET',2,503,'http.request.method'],['PATCH',4,200,'http.method'],['GET /secret',3,200,'http.request.method'],[null,1,200,'http.request.method']].map(([method,count,status,key])=>({timeUnixNano:time,count:String(count),sum:count*100,explicitBounds:[100],bucketCounts:[String(count),'0'],attributes:[attribute('http.route','/orders/123'),{key:'http.response.status_code',value:{intValue:status}},...(method === null ? [] : [attribute(key,method)]),attribute('user.email','private@example.com')]}));
    const payload={resourceMetrics:[{resource:{attributes:[attribute('service.name','api')]},scopeMetrics:[{metrics:[{name:'http.server.request.duration',unit:'ms',histogram:{aggregationTemporality:1,dataPoints}}]}]}]};
    const parsed=parseOtlp(payload,project.id);assert.deepEqual(parsed.records.map(row=>row.method),['GET','POST','GET','PATCH',null,null]);
    const ingested=await request('/api/otlp/v1/metrics',null,'POST',payload,apiKey);assert.equal(ingested.status,200);assert.equal((await ingested.json()).accepted,6);
    const all=await json(`${path}/endpoints?days=7`,viewer);assert.equal(all.sourceStatus,'connected');assert.equal(all.total,4);assert.equal(all.coverage.totalRequests,50);assert.equal(all.coverage.unattributedRequests,4);
    const get=await json(`${path}/endpoints?method=GET&status=2xx&health=errors&search=ORDERS&limit=1`,viewer);
    assert.equal(get.total,1);assert.equal(get.endpoints[0].path,'/orders/:id');assert.equal(get.endpoints[0].requests,10);assert.equal(get.endpoints[0].health,'errors');assert.equal(get.endpoints[0].errorRate,0);
    const post=await json(`${path}/endpoints?method=POST&service=api`,viewer);assert.equal(post.endpoints[0].requests,30);
    const unknown=await json(`${path}/endpoints?method=%3Aunattributed`,viewer);assert.equal(unknown.endpoints[0].requests,4);assert.equal(unknown.endpoints[0].method,null);
    const page=await json(`${path}/endpoints?sort=requests&direction=desc&limit=1&offset=1`,owner);assert.equal(page.total,4);assert.equal(page.endpoints[0].method,'GET');assert.equal(page.nextOffset,2);
    for (const query of ['foo=bar','method=GET&method=POST','status=600','health=perfect','limit=101','latencyThresholdMs=0']) assert.equal((await request(`${path}/endpoints?${query}`,owner)).status,400);
    assert.equal((await request(`${path}/endpoints`,outsider)).status,404);assert.equal((await request(`${path}/endpoints`)).status,401);
    const baseline=await json(`${path}/overview?days=7`,owner);assert.equal(baseline.metrics.apiRequests,50);assert.equal(baseline.endpoints.length,1);
    const stored=(await app.db.query('SELECT data FROM records WHERE project_id=$1',[project.id])).rows;
    assert.deepEqual([...new Set(stored.map(row=>row.data.method))].sort(),['GET','PATCH','POST',null].sort());
    for (const result of [all,get,post,unknown,page,stored]) {
      const serialized=JSON.stringify(result);
      for (const secret of ['private@example.com','GET /secret','key_hash','password_hash','owner_id',apiKey,'http.request.method','attributes']) assert.equal(serialized.includes(secret),false,secret);
    }
  } finally {await new Promise(resolve=>server.close(resolve));await app.close();}
});
