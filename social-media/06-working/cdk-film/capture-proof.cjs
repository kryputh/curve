'use strict';
// Film evidence only: real HTTP requests through the existing CDK, no app/UI or persistent data changes.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {once}=require('node:events');
(async()=>{
 const batches=[];
 const receiver=http.createServer((req,res)=>{let body='';req.on('data',d=>body+=d);req.on('end',()=>{batches.push(JSON.parse(body));res.writeHead(200,{'Content-Type':'application/json'});res.end('{}')})});
 receiver.listen(0,'127.0.0.1');await once(receiver,'listening');
 process.env.CURVE_ENDPOINT=`http://127.0.0.1:${receiver.address().port}/api/otlp/v1/metrics`;
 process.env.CURVE_API_KEY='cdk-film-local-receiver-key';
 process.env.CURVE_SERVICE_NAME='payments-api';
 const cdk=require('../../../packages/cdk/src/register.cjs');
 const delays=[12,18,20,36,29,15,42,24,65,31,87,150];
 const requests=[];
 const app=http.createServer((req,res)=>{const i=requests.length;const status=req.url==='/payments/failure'?503:201;const started=performance.now();const row={method:req.method,path:req.url,status};requests.push(row);res.once('finish',()=>{row.durationMs=Math.round((performance.now()-started)*100)/100});setTimeout(()=>{res.writeHead(status);res.end('response')},delays[i]||20)});
 try{
  app.listen(0,'127.0.0.1');await once(app,'listening');
  for(let i=0;i<12;i++){
   const route=i===11?'/payments/failure':i%3===0?'/payments':'/orders/'+(100+i);
   await(await fetch(`http://127.0.0.1:${app.address().port}${route}`)).text();
  }
  const status=await cdk.flush();
  const points=batches.flatMap(b=>b.resourceMetrics??[]).flatMap(r=>r.scopeMetrics??[]).flatMap(s=>s.metrics??[]).filter(m=>m.name==='http.server.request.duration').flatMap(m=>m.histogram.dataPoints);
  const get=(p,k)=>p.attributes.find(a=>a.key===k)?.value;
  const count=points.reduce((s,p)=>s+Number(p.count),0);
  const seconds=points.reduce((s,p)=>s+Number(p.sum),0);
  const errors=points.filter(p=>Number(get(p,'http.response.status_code')?.intValue)>=500).reduce((s,p)=>s+Number(p.count),0);
  assert.equal(count,12);assert.equal(errors,1);assert.equal(status.failedBatches,0);assert.ok(status.exportedBatches>=1);
  const routes=[...new Set(points.map(p=>get(p,'http.route')?.stringValue))];
  const proof={source:'Actual local Node HTTP requests observed and exported by the existing CDK register entry point',capturedAt:new Date().toISOString(),service:'payments-api',requestCount:count,errorCount:errors,meanLatencyMs:Math.round(seconds/count*1000),routes,requests,exportedBatches:status.exportedBatches,failedBatches:status.failedBatches,metrics:batches};
  fs.writeFileSync(path.join(__dirname,'proof.json'),JSON.stringify(proof,null,2));
  console.log(JSON.stringify({...proof,metrics:undefined},null,2));
 }finally{await cdk.shutdown().catch(()=>{});await new Promise(r=>app.close(r));await new Promise(r=>receiver.close(r))}
})().catch(e=>{console.error(e.stack);process.exitCode=1});

