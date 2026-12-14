import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';

const tables = ['records','quality','instruments','api_daily','web_daily','web_quality','project_members','project_erasure_receipts'];
test('operator erasure is transactional, project-scoped, and invalidates credentials and access', async () => {
  const service = await createApp({seed:false});
  const server = service.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  const request=(path,method='GET',body,cookie,token)=>fetch(base+path,{method,headers:{
    ...(body ? {'Content-Type':'application/json'} : {}),...(cookie ? {Cookie:cookie}:{}),
    ...(token ? {Authorization:`Bearer ${token}`}:{})},...(body ? {body:JSON.stringify(body)}:{})});
  try {
    const login=async role=>(await request('/api/auth/demo','POST',{role})).headers.get('set-cookie').split(';')[0];
    const owner=await login('tenant'), operator=await login('operator');
    const create=async name=>(await (await request('/api/projects','POST',{name,domain:name+'.example'},owner)).json());
    const {project,apiKey}=await create('erase');
    const control=(await create('control')).project;
    const path=`/api/projects/${project.id}`;
    const payload={resourceMetrics:[{scopeMetrics:[{metrics:[{name:'http.server.request.count',sum:{aggregationTemporality:1,dataPoints:[{
      timeUnixNano:String(BigInt(Date.now())*1000000n),asInt:'2',attributes:[
        {key:'http.route',value:{stringValue:'/erasure'}},
        {key:'http.response.status_code',value:{intValue:'200'}},
      ],
    }]}}]}]}]};
    assert.equal((await request('/api/otlp/v1/metrics','POST',payload,undefined,apiKey)).status,200);
    await service.db.query('INSERT INTO quality(project_id,duplicates,rejected) VALUES($1,2,3)',[project.id]);
    const day=new Date().toISOString().slice(0,10);
    await service.db.query('INSERT INTO web_daily(project_id,day,pageviews,visitors,visits,bounces,total_duration) VALUES($1,$2,4,2,3,1,20)',[project.id,day]);
    await service.db.query("INSERT INTO web_quality(project_id,day,outcome,attempts) VALUES($1,$2,'forwarded',4)",[project.id,day]);
    assert.equal((await request(path+'/members/another-tenant','PUT',{role:'viewer'},owner)).status,200);
    await service.db.query("INSERT INTO project_erasure_receipts(project_id,request_id,status,completed_at,external_disposition,counts) VALUES($1,'12345678-1234-4234-8234-123456789abc','completed',now(),'not-configured',$2::jsonb)",[project.id,JSON.stringify({records:0,quality:0,instruments:0,apiDaily:0,webDaily:0,webQuality:0})]);
    const count=async table=>Number((await service.db.query(`SELECT count(*) AS n FROM ${table} WHERE project_id=$1`,[project.id])).rows[0].n);
    for(const table of tables) assert.ok(await count(table)>0,`${table} has data before deletion`);
    assert.equal((await request(path,'DELETE',undefined,owner)).status,403);

    // A failure after earlier DELETEs must not leave a partially erased project.
    const transaction=service.db.transaction.bind(service.db);
    service.db.transaction=work=>transaction(tx=>work({query:(sql,params)=>{
      if(sql.includes('DELETE FROM projects')) throw new Error('Injected erasure failure');
      return tx.query(sql,params);
    }}));
    try { assert.equal((await request(path,'DELETE',undefined,operator)).status,500); }
    finally { service.db.transaction=transaction; }
    for(const table of tables) assert.ok(await count(table)>0,`${table} preserved after rollback`);
    assert.equal((await request(path+'/overview','GET',undefined,owner)).status,200);
    assert.equal((await request(path,'DELETE',undefined,operator)).status,200);
    for(const table of tables) assert.equal(await count(table),0,`${table} erased`);
    assert.equal((await request(path+'/overview','GET',undefined,owner)).status,404);
    assert.equal((await request(path+'/members','GET',undefined,operator)).status,404);
    assert.equal((await request('/api/otlp/v1/metrics','POST',payload,undefined,apiKey)).status,401);
    assert.equal((await request(`/api/projects/${control.id}/overview`,'GET',undefined,owner)).status,200);
  } finally {
    await new Promise(resolve=>server.close(resolve));
    await service.close();
  }
});
