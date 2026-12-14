import test from 'node:test';
import assert from 'node:assert/strict';
import { reportingPeriod } from '../server/reporting-period.mjs';
import { createApp } from '../server/app.mjs';
import { storeMetrics } from '../server/ingestion.mjs';
import { digest } from '../server/core.mjs';

test('UTC calendar ranges validate strictly and preserve existing presets', () => {
  const now=new Date('2026-12-02T13:14:00Z');
  const range=reportingPeriod({from:'2026-11-29',to:'2026-12-01'},now);
  assert.equal(range.days,3);assert.equal(range.start.toISOString(),'2026-11-29T00:00:00.000Z');assert.equal(range.end.toISOString(),'2026-12-01T23:59:59.999Z');
  assert.equal(reportingPeriod({from:'2026-12-02',to:'2026-12-02'},now).end.toISOString(),now.toISOString());
  assert.equal(reportingPeriod({days:'7'},now).start.toISOString(),'2026-11-26T00:00:00.000Z');
  for(const query of [{from:'2026-12-01'},{to:'2026-12-01'},{from:'2026-02-30',to:'2026-03-01'},{from:'2026-12-01T12:00Z',to:'2026-12-02'},{from:'2026-12-02',to:'2026-12-01'},{from:'2026-01-01',to:'2026-12-03'},{from:'2020-01-01',to:'2026-12-01'},{from:['2026-12-01'],to:'2026-12-02'},{days:'7',from:'2026-12-01',to:'2026-12-02'}]) assert.throws(()=>reportingPeriod(query,now),{status:400});
});

test('custom dates select the same retained observations in dashboards, comparisons and exports',async()=>{
  const service=await createApp({mode:'local-demo',seed:false});
  const server=service.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  const request=(path,{method='GET',body,cookie,token}={})=>fetch(base+path,{method,headers:{...(body&&{'Content-Type':'application/json'}),...(cookie&&{Cookie:cookie}),...(token&&{Authorization:`Bearer ${token}`})},...(body&&{body:JSON.stringify(body)})});
  try {
    const login=async role=>(await request('/api/auth/demo',{method:'POST',body:{role}})).headers.get('set-cookie').split(';')[0];
    const tenant=await login('tenant'),operator=await login('operator');
    const {project}=await(await request('/api/projects',{method:'POST',cookie:tenant,body:{name:'Range fixture',domain:'range.example'}})).json();
    const {project:other}=await(await request('/api/projects',{method:'POST',cookie:operator,body:{name:'Other owner',domain:'other.example'}})).json();
    const stored=(await service.db.query('SELECT * FROM projects WHERE id=$1',[project.id])).rows[0];
    const day=offset=>new Date(Date.now()-offset*86400000).toISOString().slice(0,10);
    const selected=day(19),query=`from=${selected}&to=${selected}`;
    for(const[offset,count]of[[20,10],[19,20],[18,30]]){
      await storeMetrics(service.db,stored,{rejected:0,records:[{id:`fixture-${offset}`,type:'api',metric:'http.server.request.duration',service:'range-test',path:'/payments/:id',status:200,count,errors:0,duration:50,buckets:[{bound:100,count}],timestamp:`${day(offset)}T12:00:00.000Z`,source:'otel',disposition:'accepted'}]});
    }
    // Older daily aggregates remain reportable even after raw hourly diagnostics expire.
    await service.db.query('DELETE FROM records WHERE project_id=$1',[project.id]);
    const get=async path=>{const response=await request(path,{cookie:tenant});assert.equal(response.status,200);return response.json();};
    const overview=await get(`/api/projects/${project.id}/overview?${query}`);
    assert.equal(overview.metrics.apiRequests,20);assert.deepEqual(overview.series,[{date:selected,web:null,api:20}]);
    assert.equal(overview.hourlySeries,undefined);assert.equal(overview.hourlyStatus,'outside-raw-retention');
    assert.deepEqual(overview.period,{start:`${selected}T00:00:00.000Z`,end:`${selected}T23:59:59.999Z`});
    const report=await get(`/api/projects/${project.id}/evidence?${query}`);assert.deepEqual(report.period,overview.period);assert.equal(report.metrics.apiRequests,20);
    const{digest:actual,...content}=report;assert.equal(digest(content),actual);
    const csv=await(await request(`/api/projects/${project.id}/export?${query}`,{cookie:tenant})).text();assert.equal(csv,`date,pageviews,api_requests\r\n${selected},,20\r\n`);
    const comparison=await(await request(`/api/operator/comparison?${query}`,{cookie:operator})).json();assert.deepEqual(comparison.period,overview.period);assert.equal(comparison.projects.find(row=>row.project.id===project.id).metrics.apiRequests,20);
    const{apiKey}=await(await request('/api/operator/read-keys',{method:'POST',cookie:operator})).json();
    const machine=await(await request(`/api/metrics?${query}`,{token:apiKey})).json();assert.deepEqual(machine.period,overview.period);assert.equal(machine.projects.find(row=>row.project.id===project.id).metrics.apiRequests,20);assert.equal(machine.projects.find(row=>row.project.id===project.id).web.sessions,null);
    assert.equal((await request(`/api/projects/${other.id}/overview?${query}`,{cookie:tenant})).status,404);
    for(const suffix of ['overview','evidence','export','web-history'])assert.equal((await request(`/api/projects/${project.id}/${suffix}?from=invalid&to=${selected}`,{cookie:tenant})).status,400);
    const oldest=day(30);await service.db.query('UPDATE projects SET umami_website_id=$2,web_connected_at=$3,created_at=$3 WHERE id=$1',[project.id,'ad3713e8-56fc-4b2c-9454-62bf6a62ed76',oldest]);
    await service.db.query('INSERT INTO web_daily(project_id,day,pageviews,visitors,visits,bounces,total_duration) VALUES($1,$2,15,7,8,2,80)',[project.id,selected]);
    const history=await get(`/api/projects/${project.id}/web-history?${query}`);assert.equal(history.pageviews,15);assert.equal(history.visitorDays,7);assert.equal(history.uniqueVisitors,null);assert.deepEqual(history.missingDays,[]);assert.deepEqual(history.period,overview.period);
    const today=day(0);const incomplete=await get(`/api/projects/${project.id}/web-history?from=${today}&to=${today}`);assert.equal(incomplete.status,'awaiting-completed-day');assert.deepEqual(incomplete.series,[]);
  } finally {await new Promise(resolve=>server.close(resolve));await service.close();}
});
