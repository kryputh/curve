import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {buildWebTechnology,parseWebTechnologyQuery,screenWidth,unavailableWebTechnology} from '../server/web-technology.mjs';
import {fetchUmamiTechnology} from '../server/umami.mjs';
import {createApp} from '../server/app.mjs';
import {createAccount} from '../server/accounts.mjs';

const sources={os:[{x:'Windows 10',y:10},{x:'Mac OS',y:'6'},{x:'Android OS',y:{value:'4'}}],screen:[{x:'1920x1080',y:10},{x:'1366x768',y:6},{x:'390x844',y:4}]};

test('OS and screenwidth results use measured distinct-session counts and truthful screen scope',()=>{
  const result=buildWebTechnology(sources);
  assert.deepEqual(result.operatingSystems.rows.map(({name,visitors})=>({name,visitors})),[{name:'Windows 10',visitors:10},{name:'macOS',visitors:6},{name:'Android',visitors:4}]);
  assert.deepEqual(result.screenWidths.rows.map(({name,visitors})=>({name,visitors})),[{name:'1440 px and above',visitors:10},{name:'1024-1439 px',visitors:6},{name:'Below 768 px',visitors:4},{name:'768-1023 px',visitors:0}]);
  assert.equal(result.operatingSystems.knownDimensionVisitors,20);assert.equal(result.screenWidths.knownDimensionVisitors,20);assert.equal(result.measurement.viewportMeasured,false);assert.equal(result.measurement.crossDimensionTotal,null);assert.equal(result.measurement.count,'distinct-source-session-estimates');
  const boundaries=buildWebTechnology({os:[],screen:[767,768,1023,1024,1439,1440].map(width=>({x:`${width}x800`,y:1}))});
  assert.deepEqual(Object.fromEntries(boundaries.screenWidths.rows.map(row=>[row.key,row.visitors])),{'1024-1439':2,'768-1023':2,'below-768':1,'1440-and-above':1});
  assert.equal(screenWidth('99999x99999'),99999);
  assert.equal(result.measurement.sourceContract,'pinned-umami-postgresql');assert.equal(result.measurement.sourceEngineVerified,false);
});

test('immutable-session dimension merging is safe and privacy minimized; overflow or malformed rows fail',()=>{
  const result=buildWebTechnology({os:[{x:'Mac OS',y:3},{x:'macOS',y:2},{x:'private@example.com',y:1},{x:'Mozilla/5.0',y:2}],screen:[{x:'1920x1080',y:3},{x:'1920x1200',y:2}]});
  assert.deepEqual(result.operatingSystems.rows.map(row=>[row.name,row.visitors]),[['macOS',5],['Other',3]]);
  assert.equal(result.screenWidths.rows.find(row=>row.key==='1440-and-above').visitors,5);
  for(const secret of ['private@example.com','Mozilla/5.0','1920x1080','1920x1200','session_id']) assert.equal(JSON.stringify(result).includes(secret),false,secret);
  for(const screen of ['1920','1920 x 1080','1920X1080','100000x100','-1x100','001x100','1920x1080?secret','<script>']) assert.throws(()=>buildWebTechnology({os:[],screen:[{x:screen,y:1}]}));
  for(const data of [{os:null,screen:[]},{os:[{x:'Windows'}],screen:[]},{os:[{x:'Windows',y:-1}],screen:[]},{os:[{x:'Windows',y:'1.5'}],screen:[]},{os:[{x:'Windows',y:'9007199254740993'}],screen:[]},{os:[{x:'Windows',y:1},{x:'Windows',y:2}],screen:[]},{os:[{x:'Mac OS',y:Number.MAX_SAFE_INTEGER},{x:'macOS',y:1}],screen:[]},{os:[],screen:[{x:'1920x1080',y:Number.MAX_SAFE_INTEGER},{x:'1920x1200',y:1}]},{os:Array.from({length:1001},(_,i)=>({x:'OS'+i,y:1})),screen:[]}]) assert.throws(()=>buildWebTechnology(data));
});

test('measured empty and actual zero differ from missing/unavailable/synthetic sources',()=>{
  const empty=buildWebTechnology({os:[],screen:[]});assert.equal(empty.sourceStatus,'connected');assert.equal(empty.operatingSystems.total,0);assert.equal(empty.operatingSystems.knownDimensionVisitors,0);assert.equal(empty.screenWidths.knownDimensionVisitors,0);assert.equal(empty.screenWidths.rows.every(row=>row.visitors===0),true);
  assert.equal(buildWebTechnology({os:[{x:'Linux',y:0}],screen:[]}).operatingSystems.rows[0].visitors,0);
  for(const status of ['not-configured','unavailable','synthetic']) {const missing=unavailableWebTechnology(status);assert.equal(missing.operatingSystems.total,null);assert.equal(missing.screenWidths.knownDimensionVisitors,null);assert.deepEqual(missing.screenWidths.rows,[]);}
  const unknown=buildWebTechnology({os:[{x:'Windows',y:5},{x:'unknown',y:2}],screen:[{x:'0x0',y:2},{x:'390x844',y:5}]});
  assert.equal(unknown.operatingSystems.knownDimensionVisitors,7);assert.equal(unknown.screenWidths.knownDimensionVisitors,5);assert.equal(unknown.screenWidths.rows.find(row=>row.key==='below-768').visitors,5);assert.equal(unknown.screenWidths.observedUnknownScreenVisitors,2);assert.equal(unknown.screenWidths.exclusionReason,'source-reported-zero-screen-dimensions');assert.equal(JSON.stringify(unknown).includes('0x0'),false);
});

test('sorting and search precede paging, while capped distributions disclose lower-bound contributions',()=>{
  const page=buildWebTechnology(sources,{sort:'visitors',direction:'desc',limit:1,offset:1});assert.equal(page.operatingSystems.rows[0].name,'macOS');assert.equal(page.operatingSystems.total,3);assert.equal(page.operatingSystems.nextOffset,2);
  assert.equal(buildWebTechnology(sources,{search:' MAC ',sort:'name'}).operatingSystems.rows[0].name,'macOS');
  assert.equal(buildWebTechnology(sources,{offset:100000}).operatingSystems.rows.length,0);
  const capped=buildWebTechnology(sources,{}, {osTruncated:true,screenTruncated:true});
  assert.equal(capped.operatingSystems.total,null);assert.equal(capped.screenWidths.knownDimensionVisitors,null);assert.equal(capped.operatingSystems.rows[0].visitors,null);assert.equal(capped.operatingSystems.rows[0].observedVisitors,10);assert.equal(capped.screenWidths.rows.every(row=>row.visitors===null),true);assert.equal(capped.screenWidths.coverage.orderingScope,'bounded-source-subset');
});

test('technology controls strictly validate supported dates, scalar bounds and sort fields',()=>{
  assert.equal(parseWebTechnologyQuery({days:'7',limit:'50',offset:'100000',sort:'name',search:'a'.repeat(120)}).limit,50);
  for(const query of [null,[],{foo:'bar'},{days:2},{days:['7']},{days:7,from:'2026-01-01',to:'2026-01-02'},{from:'2026-02-30',to:'2026-03-01'},{from:'2026-01-01'},{to:'2999-01-02',from:'2999-01-01'},{limit:51},{offset:-1},{search:'a'.repeat(121)},{search:1},{sort:'views'},{direction:'sideways'}]) assert.throws(()=>parseWebTechnologyQuery(query),error=>error.status===400);
});

test('real Umami HTTP adapter requests supported os/screen metrics with exact dates and cap, and contains source failures',async()=>{
  let mode='valid',logins=0;const calls=[];
  const upstream=createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');res.setHeader('Content-Type','application/json');
    if(url.pathname==='/api/auth/login') {logins++;return res.end(JSON.stringify({token:'technology-token'}));}
    calls.push({path:url.pathname,query:Object.fromEntries(url.searchParams),auth:req.headers.authorization});
    if(req.headers.authorization!=='Bearer technology-token') {res.statusCode=401;return res.end('{}');}
    if(mode==='failed') {res.statusCode=503;return res.end('{"secret":"upstream-private-body"}');}
    const type=url.searchParams.get('type');
    res.end(JSON.stringify(mode==='invalid'&&type==='screen'?[{x:'oops',y:1}]:mode==='empty'?[]:mode==='cap'?Array.from({length:1001},(_,i)=>({x:type==='os'?'OS'+i:`${i+1}x100`,y:1})):sources[type]));
  });
  await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
  const saved=Object.fromEntries(['UMAMI_BASE_URL','UMAMI_USERNAME','UMAMI_PASSWORD'].map(key=>[key,process.env[key]]));
  Object.assign(process.env,{UMAMI_BASE_URL:`http://127.0.0.1:${upstream.address().port}`,UMAMI_USERNAME:'private-user',UMAMI_PASSWORD:'private-password'});
  try {
    const data=await fetchUmamiTechnology('tech-site','2026-01-01','2026-01-02');assert.equal(data.status,'connected');assert.equal(logins,1);assert.equal(calls.length,2);
    assert.deepEqual(calls.map(call=>call.query.type).sort(),['os','screen']);
    for(const call of calls) {assert.equal(call.path,'/api/websites/tech-site/metrics');assert.equal(call.query.limit,'1001');assert.equal(call.query.offset,'0');assert.equal(call.query.startAt,String(Date.parse('2026-01-01')));assert.equal(call.query.endAt,String(Date.parse('2026-01-02')));assert.equal(call.auth,'Bearer technology-token');}
    mode='cap';const capped=await fetchUmamiTechnology('tech-site','2026-01-01','2026-01-02');assert.equal(capped.data.screenWidths.coverage.truncated,true);assert.equal(capped.data.operatingSystems.coverage.sourceRows,1000);assert.equal(capped.data.screenWidths.knownDimensionVisitors,null);
    for(const next of ['invalid','failed']) {mode=next;assert.deepEqual(await fetchUmamiTechnology('tech-site','2026-01-01','2026-01-02'),{status:'unavailable',data:null});}
    mode='empty';assert.equal((await fetchUmamiTechnology('tech-site','2026-01-01','2026-01-02')).data.screenWidths.knownDimensionVisitors,0);
    delete process.env.UMAMI_PASSWORD;assert.equal((await fetchUmamiTechnology('tech-site','2026-01-01','2026-01-02')).status,'not-configured');
    for(const secret of ['technology-token','private-user','private-password','upstream-private-body']) assert.equal(JSON.stringify(data).includes(secret),false);
  } finally {for(const [key,value] of Object.entries(saved)) {if(value===undefined)delete process.env[key];else process.env[key]=value;}await new Promise(resolve=>upstream.close(resolve));}
});

test('actual technology route allows viewer reads and isolates projects, invalid queries and unavailable dimensions',async()=>{
  let sourceMode='valid',sourceCalls=0;
  const upstream=createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');res.setHeader('Content-Type','application/json');
    if(url.pathname==='/api/auth/login') return res.end(JSON.stringify({token:'route-tech-token'}));
    if(req.headers.authorization!=='Bearer route-tech-token') {res.statusCode=401;return res.end('{}');}
    sourceCalls++;
    if(sourceMode==='failed') {res.statusCode=503;return res.end('{}');}
    assert.equal(url.pathname,'/api/websites/tech-route-site/metrics');
    res.end(JSON.stringify(sourceMode==='empty'?[]:sources[url.searchParams.get('type')]));
  });
  await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
  const saved=Object.fromEntries(['UMAMI_BASE_URL','UMAMI_USERNAME','UMAMI_PASSWORD'].map(key=>[key,process.env[key]]));for(const key of Object.keys(saved))delete process.env[key];
  const application=await createApp({mode:'service',seed:false}),server=application.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,request=(path,user,method='GET',body)=>fetch(base+path,{method,headers:{...(user?{Cookie:user.cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  try {
    const users={};for(const name of ['owner','viewer','foreign']) {await createAccount(application.db,'technology-'+name,'Technology-test-long-password');const login=await request('/api/auth/login',null,'POST',{username:'technology-'+name,password:'Technology-test-long-password'});assert.equal(login.status,200);users[name]={...(await login.json()).user,cookie:login.headers.get('set-cookie').split(';')[0]};}
    const created=await request('/api/projects',users.owner,'POST',{name:'Technology fixture',domain:'technology.example'});assert.equal(created.status,201);const {project}=await created.json(),path=`/api/projects/${project.id}`;
    assert.equal((await request(`${path}/members/${users.viewer.id}`,users.owner,'PUT',{role:'viewer'})).status,200);
    const missing=await request(`${path}/web-technology`,users.viewer);assert.equal((await missing.json()).sourceStatus,'not-configured');
    await application.db.query('UPDATE projects SET umami_website_id=$2 WHERE id=$1',[project.id,'tech-route-site']);Object.assign(process.env,{UMAMI_BASE_URL:`http://127.0.0.1:${upstream.address().port}`,UMAMI_USERNAME:'private-user',UMAMI_PASSWORD:'private-password'});
    const response=await request(`${path}/web-technology?from=2026-01-01&to=2026-01-02&limit=1`,users.viewer);assert.equal(response.status,200);const result=await response.json();assert.equal(result.projectId,project.id);assert.equal(result.operatingSystems.rows[0].visitors,10);assert.equal(result.screenWidths.rows[0].visitors,10);assert.equal(result.period.start,'2026-01-01T00:00:00.000Z');
    const before=sourceCalls;for(const query of ['sort=secret','limit=1&limit=2','search=a&search=b','days=2','foo=bar'])assert.equal((await request(`${path}/web-technology?${query}`,users.owner)).status,400);assert.equal(sourceCalls,before);
    assert.equal((await request(`${path}/web-technology`,users.foreign)).status,404);assert.equal((await request(`${path}/web-technology`)).status,401);
    sourceMode='failed';const failed=await request(`${path}/web-technology`,users.viewer);assert.equal(failed.status,503);assert.equal((await failed.json()).screenWidths.knownDimensionVisitors,null);
    sourceMode='empty';const empty=await request(`${path}/web-technology`,users.viewer);assert.equal(empty.status,200);assert.equal((await empty.json()).screenWidths.knownDimensionVisitors,0);
    await application.db.query('UPDATE projects SET is_demo=true WHERE id=$1',[project.id]);const demo=await request(`${path}/web-technology`,users.viewer);assert.equal((await demo.json()).sourceStatus,'synthetic');
  } finally {for(const [key,value]of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}await new Promise(resolve=>server.close(resolve));await application.close();await new Promise(resolve=>upstream.close(resolve));}
});
