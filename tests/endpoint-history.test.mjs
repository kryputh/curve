import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEndpointHistory, ENDPOINT_HISTORY_LIMIT, parseEndpointHistoryQuery } from '../server/endpoint-history.mjs';
import { createApp } from '../server/app.mjs';
import { createAccount } from '../server/accounts.mjs';

const now=new Date('2026-12-03T12:15:00.000Z'),query={path:'/pay',day:'2026-12-03'};
const point=({timestamp='2026-12-03T01:05:00.000Z',count=10,status=200,service='alpha',method='GET',buckets=[{bound:100,count},{bound:null,count:0}],...rest}={})=>({type:'api',path:'/pay',timestamp,count,status,service,method,buckets,source:'server',...rest});
const build=(rows,controls=query,options={})=>buildEndpointHistory(rows,controls,{now,...options});

test('default history is exactly the preceding 24 hours; calendar bins disclose missing, observed zero, partial and future states',()=>{
  const rolling=build([],{path:'/pay'});assert.equal(rolling.period.mode,'rolling-24h');assert.equal(rolling.period.start,'2026-12-02T12:15:00.000Z');assert.equal(rolling.period.end,now.toISOString());assert.equal(rolling.slots.length,48);
  const result=build([point({count:0}),point({timestamp:'2026-12-03T12:05:00.000Z',count:2}),point({timestamp:'2026-12-03T12:20:00.000Z',count:99})]);
  assert.equal(result.period.mode,'utc-day');assert.equal(result.slots[0].state,'missing-observations');assert.equal(result.slots[0].requests,null);assert.equal(result.slots[0].health,'unknown');
  assert.equal(result.slots[2].state,'observed');assert.equal(result.slots[2].requests,0);assert.equal(result.slots[2].errorRate,null);assert.equal(result.slots[2].p95Latency,null);assert.equal(result.slots[2].health,'unknown');
  assert.equal(result.slots[24].partial,true);assert.equal(result.slots[24].requests,2);assert.equal(result.slots[24].observedThrough,now.toISOString());assert.equal(result.slots[25].state,'future');assert.equal(result.slots[25].requests,null);
  assert.equal(result.summary.observedRequests,2);assert.equal(result.summary.totalRequests,null);assert.equal(result.rawCoverage.queryWindowFullyRetained,false);
  for(let i=0;i<48;i++) {assert.equal(Date.parse(result.slots[i].end)-Date.parse(result.slots[i].start),1800000);if(i)assert.equal(result.slots[i-1].end,result.slots[i].start);}
  const edges=build([point({timestamp:'2026-12-02T12:15:00.000Z',count:1}),point({timestamp:now.toISOString(),count:99})],{path:'/pay'});
  assert.equal(edges.slots[0].requests,1);assert.equal(edges.summary.observedRequests,1);assert.equal(edges.summary.totalRequests,null);
  assert.equal(rolling.summary.observedRequests,null);assert.equal(rolling.summary.totalRequests,null);
  assert.equal(build([point({count:0})]).summary.observedRequests,0);
  assert.equal(rolling.rawCoverage.collectionCompleteness,'not-established');
});

test('interval counts and observed health use actual errors and compatible merged histograms, never averages of percentiles',()=>{
  const rows=[point({count:98}),point({count:2,status:503,buckets:[{bound:100,count:0},{bound:1000,count:2},{bound:null,count:0}]})];
  const slot=build(rows).slots[2];assert.equal(slot.requests,100);assert.equal(slot.errors,2);assert.equal(slot.successes,98);assert.equal(slot.errorRate,2);assert.equal(slot.successRate,98);assert.equal(slot.p95Latency,100);assert.equal(slot.health,'errors');
  assert.equal(build([point({buckets:[{bound:1000,count:10},{bound:null,count:0}]})]).slots[2].health,'elevated-latency');
  assert.equal(build([point()],{...query,latencyThresholdMs:'100'}).slots[2].health,'healthy');
  for(const row of [point({buckets:[]}),point({buckets:[{bound:null,count:10}]})]) {const result=build([row]).slots[2];assert.equal(result.p95Latency,null);assert.equal(result.health,'unknown');}
  assert.equal(build([point({buckets:[{bound:10,count:10}]}),point({buckets:[{bound:20,count:10}]})]).slots[2].p95Latency,null);
});

test('selectors preserve service and method boundaries; legacy unknown dimensions remain explicitly unattributed',()=>{
  const rows=[point(),point({service:'beta',method:'POST',count:4}),point({service:null,method:null,count:3}),point({service:'unsafe value',method:'GET /unsafe',count:2})];
  assert.equal(build(rows,{...query,service:'alpha',method:'get'}).summary.observedRequests,10);
  assert.equal(build(rows,{...query,service:'beta'}).summary.observedRequests,4);
  const unknown=build(rows,{...query,service:':unattributed',method:':unattributed'});assert.equal(unknown.summary.observedRequests,5);assert.equal(unknown.rawCoverage.unattributedMethodObservations,2);assert.equal(unknown.filter.method,':unattributed');
  assert.equal(build(rows,{...query,method:'GET'}).summary.observedRequests,10);
  assert.equal(build([point({path:'/other'})]).summary.observedRequests,null);assert.equal(build([point({path:'/other'})]).slots[2].requests,null);
});

test('expired or capped intervals cannot claim full counts, percentiles, totals or healthy history',()=>{
  const outside=build([point({timestamp:'2026-11-20T01:05:00.000Z'})],{path:'/pay',day:'2026-11-20'});assert.equal(outside.slots[0].state,'outside-raw-retention');assert.equal(outside.summary.totalRequests,null);
  const mixed=build([point({timestamp:'2026-11-25T12:20:00.000Z',count:3})],{path:'/pay',day:'2026-11-25'});
  assert.equal(mixed.rawCoverage.retentionFloor,'2026-11-25T12:15:00.000Z');assert.equal(mixed.slots[24].state,'partial-raw-retention');assert.equal(mixed.slots[24].requests,null);assert.equal(mixed.slots[24].observedContribution.requests,3);
  const capped=build([point()],query,{truncated:true});assert.equal(capped.sourceStatus,'partial');assert.equal(capped.slots[2].state,'truncated');assert.equal(capped.slots[2].requests,null);assert.equal(capped.slots[2].observedContribution.requests,10);assert.equal(capped.slots[2].p95Latency,null);assert.equal(capped.slots[2].health,'unknown');assert.equal(capped.summary.totalRequests,null);
  assert.equal(build([],query,{synthetic:true}).sourceStatus,'synthetic');assert.equal(build([],query,{synthetic:true}).summary.observedRequests,null);
  assert.equal(build([],query,{unavailable:true}).slots[2].state,'unavailable');
  assert.throws(()=>build(Array.from({length:ENDPOINT_HISTORY_LIMIT+1},()=>point())));
});

test('invalid controls, malformed observations and count overflow fail rather than fabricate history',()=>{
  for(const controls of [{},{path:'/pay?token=private'},{path:'/pay/123'},{path:'https://private.example'}, {...query,day:'2026-02-30'},{...query,day:['2026-12-03']},{...query,path:['/pay']},{...query,from:'2026-12-03'},{...query,service:['alpha']},{...query,method:'GET /unsafe'},{...query,latencyThresholdMs:0},{...query,sort:'requests'}]) assert.throws(()=>parseEndpointHistoryQuery(controls,now),error=>error.status===400);
  for(const rows of [[point({timestamp:'bad'})],[point({count:-1})],[point({type:'pageview'})],[point({source:'synthetic'})],[point({id:'same'}),point({id:'same'})],[point({count:10,buckets:[{bound:100,count:9}]})],[point({count:Number.MAX_SAFE_INTEGER}),point({count:1})]]) assert.throws(()=>build(rows));
  assert.equal(parseEndpointHistoryQuery({path:'/pay',day:'2026-12-04'},now).mode,'utc-day');assert.equal(build([],{path:'/pay',day:'2026-12-04'}).slots[0].state,'future');
});

test('actual authenticated OTLP history returns 48 measured bins with selectors, replay deduplication, viewer access and foreign isolation',async()=>{
  const application=await createApp({mode:'service',seed:false}),server=application.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,request=(path,user,method='GET',body,key)=>fetch(base+path,{method,headers:{...(user?{Cookie:user.cookie}:{}),...(key?{Authorization:`Bearer ${key}`} : {}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const read=async(path,user)=>{const res=await request(path,user);assert.equal(res.status,200,await res.clone().text());return res.json();};
  try {
    const users={};
    for(const name of ['owner','viewer','foreign']) {
      await createAccount(application.db,'history-'+name,'History-test-long-password');
      const response=await request('/api/auth/login',null,'POST',{username:'history-'+name,password:'History-test-long-password'});assert.equal(response.status,200);
      users[name]={...(await response.json()).user,cookie:response.headers.get('set-cookie').split(';')[0]};
    }
    const created=await request('/api/projects',users.owner,'POST',{name:'History fixture',domain:'history.example'});assert.equal(created.status,201);
    const {project,apiKey}=await created.json(),path=`/api/projects/${project.id}`;
    assert.equal((await request(`${path}/members/${users.viewer.id}`,users.owner,'PUT',{role:'viewer'})).status,200);
    const timestamp=Date.now()-3600000,attr=(key,value)=>({key,value:{stringValue:value}});
    const samples=[['alpha','GET',10,200,100],['alpha','GET',2,503,100],['alpha','POST',4,200,1000],['beta','GET',6,200,500],['alpha',null,1,200,100]];
    const payload={resourceMetrics:samples.map(([service,method,count,status,bound])=>({resource:{attributes:[attr('service.name',service)]},scopeMetrics:[{metrics:[{name:'http.server.request.duration',unit:'ms',histogram:{aggregationTemporality:1,dataPoints:[{timeUnixNano:String(BigInt(timestamp)*1000000n),count:String(count),sum:count*bound,explicitBounds:[bound],bucketCounts:[String(count),'0'],attributes:[attr('http.route','/orders/123'),{key:'http.response.status_code',value:{intValue:status}},...(method?[attr('http.request.method',method)]:[]),attr('user.email','private@example.com')]}]}}]}]}))};
    const intake=await request('/api/otlp/v1/metrics',null,'POST',payload,apiKey);assert.equal(intake.status,200);assert.equal((await intake.json()).accepted,5);
    const replay=await request('/api/otlp/v1/metrics',null,'POST',payload,apiKey);assert.equal(replay.status,200);assert.equal((await replay.json()).accepted,0);
    const all=await read(`${path}/endpoint-history?path=%2Forders%2F%3Aid`,users.viewer);assert.equal(all.slots.length,48);assert.equal(all.period.mode,'rolling-24h');assert.equal(all.summary.observedRequests,23);assert.equal(all.summary.totalRequests,null);
    assert.equal(all.slots.reduce((total,slot)=>total+(slot.requests??0),0),23);assert.equal(all.slots.filter(slot=>slot.state==='observed').length,1);assert.equal(all.slots.find(slot=>slot.state==='observed').errors,2);
    const get=await read(`${path}/endpoint-history?path=%2Forders%2F%3Aid&service=alpha&method=get`,users.viewer);assert.equal(get.summary.observedRequests,12);assert.equal(get.slots.find(slot=>slot.requests!==null).p95Latency,100);assert.equal(get.slots.find(slot=>slot.requests!==null).health,'errors');
    assert.equal((await read(`${path}/endpoint-history?path=%2Forders%2F%3Aid&method=POST`,users.viewer)).summary.observedRequests,4);
    assert.equal((await read(`${path}/endpoint-history?path=%2Forders%2F%3Aid&service=beta`,users.viewer)).summary.observedRequests,6);
    assert.equal((await read(`${path}/endpoint-history?path=%2Forders%2F%3Aid&method=%3Aunattributed`,users.viewer)).summary.observedRequests,1);
    const legacy=point({id:'history-legacy',path:'/orders/:id',timestamp:new Date(timestamp).toISOString(),count:7,service:null,method:null});
    await application.db.query('INSERT INTO records(id,project_id,ts,data) VALUES($1,$2,$3,$4)',[legacy.id,project.id,legacy.timestamp,JSON.stringify(legacy)]);
    const unknown=await read(`${path}/endpoint-history?path=%2Forders%2F%3Aid&service=%3Aunattributed&method=%3Aunattributed`,users.viewer);assert.equal(unknown.summary.observedRequests,7);assert.equal(unknown.rawCoverage.unattributedServiceObservations,1);
    for(const suffix of ['', '&path=/pay','&method=GET&method=POST','&foo=bar','&day=2026-02-30','&path=/orders/123']) {const target=suffix===''?`${path}/endpoint-history`:`${path}/endpoint-history?path=%2Forders%2F%3Aid${suffix}`;assert.equal((await request(target,users.owner)).status,400);}
    assert.equal((await request(`${path}/endpoint-history?path=/pay`,users.foreign)).status,404);assert.equal((await request(`${path}/endpoint-history?path=/pay`)).status,401);
    const broken=point({id:'history-broken',path:'/broken',timestamp:new Date(timestamp).toISOString(),count:-1});
    await application.db.query('INSERT INTO records(id,project_id,ts,data) VALUES($1,$2,$3,$4)',[broken.id,project.id,broken.timestamp,JSON.stringify(broken)]);
    const failed=await request(`${path}/endpoint-history?path=/broken`,users.viewer);assert.equal(failed.status,503);assert.equal((await failed.json()).sourceStatus,'unavailable');
    await application.db.query('UPDATE projects SET is_demo=true WHERE id=$1',[project.id]);assert.equal((await read(`${path}/endpoint-history?path=/pay`,users.viewer)).sourceStatus,'synthetic');
    for(const secret of ['private@example.com',apiKey,'key_hash','owner_id','attributes']) assert.equal(JSON.stringify(all).includes(secret),false);
  } finally {await new Promise(resolve=>server.close(resolve));await application.close();}
});
