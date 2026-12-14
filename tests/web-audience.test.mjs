import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { buildWebAudience, parseWebAudienceQuery, unavailableWebAudience } from '../server/web-audience.mjs';
import { AUDIENCE_SQL, createUmamiAudienceSource } from '../server/umami-audience-source.mjs';
import { createApp } from '../server/app.mjs';
import { createAccount } from '../server/accounts.mjs';

const website='11111111-1111-4111-8111-111111111111';
const iso=(value)=>new Date(value).toISOString();

test('audience query accepts only scalar UTC presets and calendar windows',()=>{
  assert.equal(parseWebAudienceQuery({days:'7'}).days,7);assert.equal(parseWebAudienceQuery({from:'2026-01-01',to:'2026-01-02'}).days,2);
  for(const query of [{foo:'bar'},{days:['7']},{days:'7',foo:'bar'},{from:'2026-01-01'},{from:'2026-01-01',to:'2026-02-30'}]) assert.throws(()=>parseWebAudienceQuery(query));
});

test('audience aggregate preserves measured cohorts, visit frequency and languages without visitor fiction',()=>{
  const result=buildWebAudience([
    {cohort:'new',visits:1,language:'en',session_count:2},
    {cohort:'returning',visits:2,language:'en',session_count:1},
    {cohort:'returning',visits:6,language:'fr',session_count:1},
    {cohort:'unknown',visits:3,language:'unknown',session_count:1},
  ],{sourceContract:'umami-postgresql-v3.5.0',sourceEngineVerified:false,firstSeenEvidence:'session.created_at',historyScope:'stored-session-records-only',saltRotation:'monthly',crossRotationIdentity:false});
  assert.equal(result.visitors,5);assert.equal(result.visits,13);assert.equal(result.visitsPerVisitor,2.6);
  assert.deepEqual(result.identifierCreationCohorts,{new:2,returning:2,unknown:1,newPercent:null,returningPercent:null});
  assert.deepEqual(result.frequency.map(({key,visitors})=>({key,visitors})),[{key:'1',visitors:2},{key:'2',visitors:1},{key:'3-5',visitors:1},{key:'6+',visitors:1}]);
  assert.deepEqual(result.languages,[{name:'en',visitors:3},{name:'fr',visitors:1}]);assert.equal(result.languageUnknownVisitors,1);
  assert.equal(result.newReturning.new,null);assert.equal(result.newReturning.returning,null);assert.equal(result.newReturning.unavailableReason,'earlier-day-returning-not-measurable-with-daily-identifiers');assert.equal(result.measurement.earlierDayReturningMeasured,false);
  assert.equal(result.measurement.peopleMeasured,false);assert.equal(result.measurement.crossRotationIdentity,false);
  const zero=buildWebAudience([]);assert.equal(zero.visitors,0);assert.equal(zero.visits,0);assert.equal(zero.visitsPerVisitor,null);assert.equal(zero.identifierCreationCohorts.newPercent,null);
  for(const rows of [null,[{cohort:'new',visits:0,language:'en',session_count:1}],[{cohort:'new',visits:1,language:'private@example.com',session_count:1}],[{cohort:'new',visits:1,language:'en',session_count:1},{cohort:'new',visits:1,language:'en',session_count:2}]]) assert.throws(()=>buildWebAudience(rows));
  for(const secret of ['session_id','192.168.1.1','Mozilla/5.0','distinct_id']) assert.equal(JSON.stringify(result).includes(secret),false);
});

test('pinned source adapter uses bounded parameterized SQL and returns only grouped rows',async()=>{
  const db=new PGlite();
  await db.exec(`
    CREATE TABLE session(session_id uuid PRIMARY KEY,website_id uuid NOT NULL,language text,created_at timestamptz);
    CREATE TABLE website_event(event_id uuid PRIMARY KEY,website_id uuid NOT NULL,session_id uuid NOT NULL,visit_id uuid NOT NULL,created_at timestamptz,event_type integer NOT NULL);
  `);
  const s1='21111111-1111-4111-8111-111111111111',s2='22222222-2222-4222-8222-222222222222',s3='23333333-3333-4333-8333-333333333333',s4='24444444-4444-4444-8444-444444444444';
  await db.query(`INSERT INTO session VALUES
    ($1,$5,'en-US','2026-01-01T00:00:00Z'),($2,$5,'fil-PH','2026-01-02T12:00:00Z'),($3,$5,'pt_BR','2025-12-01T00:00:00Z'),($4,$5,'en','2026-01-07T00:00:00Z')`,[s1,s2,s3,s4,website]);
  await db.query(`INSERT INTO website_event VALUES
    ('31111111-1111-4111-8111-111111111111',$5,$1,'41111111-1111-4111-8111-111111111111','2026-01-03T01:00:00Z',1),
    ('32222222-2222-4222-8222-222222222222',$5,$1,'42222222-2222-4222-8222-222222222222','2026-01-03T02:00:00Z',1),
    ('33333333-3333-4333-8333-333333333333',$5,$2,'43333333-3333-4333-8333-333333333333','2026-01-04T01:00:00Z',1),
    ('34444444-4444-4444-8444-444444444444',$5,$3,'44444444-4444-4444-8444-444444444444','2025-12-20T01:00:00Z',1),
    ('35555555-5555-4555-8555-555555555555',$5,$3,'45555555-5555-4555-8555-555555555555','2026-01-05T01:00:00Z',2),
    ('36666666-6666-4666-8666-666666666666',$5,$4,'46666666-6666-4666-8666-666666666666','2026-01-05T01:00:00Z',1),
    ('37777777-7777-4777-8777-777777777777',$5,$3,'47777777-7777-4777-8777-777777777777','2026-01-05T02:00:00Z',1)`,[s1,s2,s3,s4,website]);
  const calls=[];const source=createUmamiAudienceSource({query:async(sql,params)=>{calls.push({sql,params});return db.query(sql,params);}});
  const result=await source.fetch(website,'2026-01-01T00:00:00Z','2026-01-06T00:00:00Z');
  assert.equal(result.status,'connected');assert.equal(result.metadata.sourceContract,'umami-postgresql-v3.5.0');assert.equal(result.metadata.sourceEngineVerified,false);assert.equal(result.metadata.crossRotationIdentity,false);assert.equal(calls.length,1);assert.deepEqual(calls[0].params,[website,'2026-01-01T00:00:00.000Z','2026-01-06T00:00:00.000Z']);assert.match(calls[0].sql,/LIMIT 2049/);assert.match(calls[0].sql,/e\.created_at >= \$2/);assert.match(calls[0].sql,/e\.created_at < \$3/);assert.match(calls[0].sql,/event_type NOT IN \(2, 5\)/);
  assert.equal(result.rows.length,4);assert.equal(JSON.stringify(result.rows).includes('session_id'),false);assert.equal(JSON.stringify(result.rows).includes(website),false);
  const aggregate=buildWebAudience(result.rows,result.metadata);assert.equal(aggregate.visitors,4);assert.equal(aggregate.visits,5);assert.deepEqual(aggregate.identifierCreationCohorts,{new:2,returning:1,unknown:1,newPercent:null,returningPercent:null});
  // A monthly rollover is two source sessions; the adapter reports the stored
  // cohorts and explicitly does not stitch them into one person.
  assert.equal(aggregate.measurement.crossRotationIdentity,false);
  await db.close();
});

test('source adapter rejects invalid windows, malformed rows and cap probes before claiming coverage',async()=>{
  let calls=0;const source=createUmamiAudienceSource({query:async()=>{calls++;return {rows:[]};}});
  const start='2026-01-01T00:00:00Z',end='2026-01-02T00:00:00Z';
  for(const args of [[null,start,end],['not-a-uuid',start,end],[website,'bad-date',end],[website,start,'2026-01-01T00:00:00.000Z'],[website,start,'2028-01-03T00:00:00.000Z']]) await assert.rejects(()=>source.fetch(...args));
  assert.equal(calls,0);
  const capped=createUmamiAudienceSource({query:async()=>({rows:Array.from({length:2049},()=>({cohort:'new',visits:1,language:'en',session_count:1}))})});
  await assert.rejects(()=>capped.fetch(website,start,end),/bounded aggregate cap/);
  for(const rows of [[{cohort:'new',visits:'9007199254740993',language:'en',session_count:1}],[{cohort:'new',visits:1,language:'fil',session_count:'9007199254740993'}]]) assert.throws(()=>buildWebAudience(rows));
});

test('scoped audience route keeps UTC window, read roles and generic source errors',async()=>{
  let mode='connected',seen;
  const source={fetch:async(...args)=>{seen=args; if(mode==='error') throw new Error('private source failure'); return {status:'connected',metadata:{sourceContract:'umami-postgresql-v3.5.0',sourceEngineVerified:false,firstSeenEvidence:'session.created_at',historyScope:'stored-session-records-only',saltRotation:'monthly',crossRotationIdentity:false},rows:[{cohort:'new',visits:1,language:'en',session_count:4},{cohort:'returning',visits:2,language:'en',session_count:2}]};}};
  const application=await createApp({mode:'service',seed:false,umamiAudienceSource:source});const server=application.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,request=(path,user)=>fetch(base+path,{headers:user?{Cookie:user.cookie}:{}});
  const users={};
  try {
    for(const name of ['owner','viewer','foreign']) {await createAccount(application.db,`aud-${name}`,'Audience-test-long-password');const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:`aud-${name}`,password:'Audience-test-long-password'})});assert.equal(login.status,200);users[name]={...(await login.json()).user,cookie:login.headers.get('set-cookie').split(';')[0]};}
    const created=await fetch(base+'/api/projects',{method:'POST',headers:{Cookie:users.owner.cookie,'content-type':'application/json'},body:JSON.stringify({name:'Audience fixture',domain:'audience.example'})});assert.equal(created.status,201);const {project}=await created.json(),path=`/api/projects/${project.id}`;await application.db.query('UPDATE projects SET umami_website_id=$2 WHERE id=$1',[project.id,website]);
    assert.equal((await fetch(base+`${path}/members/${users.viewer.id}`,{method:'PUT',headers:{Cookie:users.owner.cookie,'content-type':'application/json'},body:JSON.stringify({role:'viewer'})})).status,200);
    assert.equal((await request(`${path}/web-audience`,users.viewer)).status,200);const measured=await (await request(`${path}/web-audience?from=2026-01-01&to=2026-01-02`,users.viewer)).json();assert.equal(measured.visitors,6);assert.equal(measured.period.start,'2026-01-01T00:00:00.000Z');assert.equal(measured.period.endExclusive,'2026-01-03T00:00:00.000Z');assert.equal(seen[0],website);assert.equal(iso(seen[1]),'2026-01-01T00:00:00.000Z');assert.equal(iso(seen[2]),'2026-01-03T00:00:00.000Z');
    assert.equal((await request(`${path}/web-audience`,users.foreign)).status,404);assert.equal((await request(`${path}/web-audience`)).status,401);
    mode='error';const failed=await request(`${path}/web-audience`,users.viewer);assert.equal(failed.status,503);assert.equal((await failed.json()).sourceStatus,'unavailable');
    await application.db.query('UPDATE projects SET is_demo=true WHERE id=$1',[project.id]);const synthetic=await request(`${path}/web-audience`,users.viewer);assert.equal((await synthetic.json()).sourceStatus,'synthetic');
    for(const secret of ['private source failure','session_id','owner_id']) assert.equal(JSON.stringify(measured).includes(secret),false);
  } finally {await new Promise(resolve=>server.close(resolve));await application.close();}
});

test('unconfigured and synthetic audience states remain unavailable rather than zero',()=>{
  for(const status of ['not-configured','unavailable','synthetic']) {const data=unavailableWebAudience(status);assert.equal(data.visitors,null);assert.equal(data.visits,null);assert.equal(data.visitsPerVisitor,null);assert.deepEqual(data.languages,[]);}
});

test('actual source isolates websites and excludes end-boundary events without stitching month-rotated identifiers',async()=>{
  const db=new PGlite(),foreign='99999999-9999-4999-8999-999999999999';
  try{
    await db.exec(`CREATE TABLE session(session_id uuid PRIMARY KEY,website_id uuid NOT NULL,language text,created_at timestamptz);
      CREATE TABLE website_event(event_id uuid PRIMARY KEY,website_id uuid NOT NULL,session_id uuid NOT NULL,visit_id uuid NOT NULL,created_at timestamptz,event_type integer NOT NULL);`);
    const fixtures=[
      [1,website,'2026-01-31T00:00:00Z','2026-01-31T00:00:00Z'],
      [2,website,'2026-02-01T00:00:00Z','2026-02-01T00:00:00Z'],
      [3,website,'2026-02-01T12:00:00Z','2026-02-01T11:00:00Z'],
      [4,website,'2026-02-02T00:00:00Z','2026-02-02T00:00:00Z'],
      [5,foreign,'2026-01-31T00:00:00Z','2026-01-31T01:00:00Z'],
    ];
    for(const [n,site,created,eventAt] of fixtures){
      const id=`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
      await db.query('INSERT INTO session VALUES($1,$2,$3,$4)',[id,site,'fil-PH',created]);
      await db.query('INSERT INTO website_event VALUES($1,$2,$3,$1,$4,1)',[id,site,id,eventAt]);
    }
    const source=createUmamiAudienceSource({query:(sql,params)=>db.query(sql,params)});
    const raw=await source.fetch(website,'2026-01-31T00:00:00Z','2026-02-02T00:00:00Z'),result=buildWebAudience(raw.rows,raw.metadata);
    assert.equal(result.visitors,3);assert.equal(result.visits,3);
    assert.deepEqual(result.identifierCreationCohorts,{new:3,returning:0,unknown:0,newPercent:100,returningPercent:0});
    assert.equal(result.frequency[0].visitors,3);assert.deepEqual(result.languages,[{name:'fil',visitors:3}]);
    assert.equal(result.measurement.crossRotationIdentity,false);
    // The separately retained January/February IDs remain two source IDs;
    // matching language and timing are never used to link a person across salts.
    const next=await source.fetch(website,'2026-02-02T00:00:00Z','2026-02-03T00:00:00Z');
    assert.equal(buildWebAudience(next.rows,next.metadata).visitors,1);
    assert.equal(buildWebAudience((await source.fetch(foreign,'2026-01-31T00:00:00Z','2026-02-02T00:00:00Z')).rows).visitors,1);
  }finally{await db.close();}
});

test('ordinary development works without a source and layout ignores even an injected real connection',async()=>{
  let calls=0,closes=0;
  const injected={fetch:async()=>{calls++;throw new Error('Layout must not query this source');},close:async()=>{closes++;}};
  for(const mode of ['development','layout']){
    const application=await createApp({mode,seed:false,umamiAudienceSource:mode==='layout'?injected:null}),server=application.app.listen(0,'127.0.0.1');
    await new Promise(resolve=>server.once('listening',resolve));const base=`http://127.0.0.1:${server.address().port}`;
    try{
      const response=await fetch(base+'/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Audience isolation',domain:'audience-isolation.example'})});
      assert.equal(response.status,201);const {project}=await response.json();
      await application.db.query('UPDATE projects SET umami_website_id=$2 WHERE id=$1',[project.id,website]);
      const result=await fetch(base+`/api/projects/${project.id}/web-audience`);assert.equal(result.status,200);
      const data=await result.json();assert.equal(data.sourceStatus,'not-configured');assert.equal(data.visitors,null);
      assert.equal((await fetch(base+`/api/projects/${project.id}/web-audience?foreign=1`)).status,400);
    }finally{await new Promise(resolve=>server.close(resolve));await application.close();}
  }
  assert.equal(calls,0);assert.equal(closes,0);
});

