import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import protobuf from 'protobufjs';
import { createApp } from '../server/app.mjs';
import { parseOtlp } from '../server/core.mjs';
import { ReplayConflict, storeMetrics } from '../server/ingestion.mjs';
import { readDailyApi } from '../server/rollups.mjs';

const attr = (key,value) => ({key,value:{stringValue:value}});
function payload() {
  const timestamp = String(BigInt(Date.now()-1000)*1_000_000n);
  const point = (path,method,count) => ({
    startTimeUnixNano:String(BigInt(timestamp)-1_000_000_000n),timeUnixNano:timestamp,
    count:String(count),sum:count*.1,explicitBounds:[.5],bucketCounts:[String(count),'0'],
    attributes:[attr('http.route',path),{key:'http.response.status_code',value:{intValue:200}},attr('http.request.method',method),
      attr('user.email','private@example.test'),{key:'nested',value:{kvlistValue:{values:[attr('a','one'),attr('b','two')]}}},
      {key:'enabled',value:{boolValue:true}},{key:'bytes',value:{bytesValue:'AQI='}},
      {key:'array',value:{arrayValue:{values:[{intValue:'001'},{doubleValue:1.5}]}}}],
  });
  const scope = {name:'http-sdk',version:'1',attributes:[attr('scope.kind','server'),attr('scope.mode','auto')]};
  const metrics = dataPoints => [{name:'http.server.request.duration',unit:'s',histogram:{aggregationTemporality:1,dataPoints}}];
  const first = {
    resource:{attributes:[attr('service.name','orders'),attr('host.name','private-host-one'),{key:'service.instance.id',value:{intValue:7}}]},
    scopeMetrics:[{scope,metrics:metrics([point('/orders/1','GET',4),point('/orders/2','GET',7),point('/orders/1','POST',4)])}],
  };
  const second = structuredClone(first);
  second.resource.attributes[1] = attr('host.name','private-host-two');
  second.scopeMetrics[0].metrics = metrics([point('/orders/1','GET',3)]);
  const third = structuredClone(first);
  third.scopeMetrics[0].scope.attributes[1] = attr('scope.mode','manual');
  third.scopeMetrics[0].metrics = metrics([point('/orders/1','GET',2)]);
  return {resourceMetrics:[first,second,third]};
}

function binaryRoundtrip(body) {
  const protoDir = fileURLToPath(new URL('../server/proto/',import.meta.url));
  const schema = new protobuf.Root();
  schema.resolvePath = (_,name) => resolve(protoDir,name);
  schema.loadSync('opentelemetry/proto/collector/metrics/v1/metrics_service.proto');
  const request = schema.lookupType('opentelemetry.proto.collector.metrics.v1.ExportMetricsServiceRequest');
  return request.toObject(request.decode(request.encode(request.fromObject(body)).finish()),{longs:String,arrays:true});
}

function reorder(body) {
  const copy = structuredClone(body);
  for (const resource of copy.resourceMetrics) {
    resource.resource.attributes.reverse();
    for (const scope of resource.scopeMetrics) {
      scope.scope.attributes.reverse();
      for (const metric of scope.metrics) for (const point of metric.histogram.dataPoints) {
        point.attributes.reverse();
        point.attributes.find(a=>a.key==='nested').value.kvlistValue.values.reverse();
      }
    }
  }
  return copy;
}

async function withProject(run) {
  const service = await createApp({mode:'development',seed:false});
  const project = {id:'stream-project',key_hash:'test-key'};
  try {
    await service.db.query("INSERT INTO projects(id,name,domain,network,owner_id,key_hash) VALUES($1,'Streams','streams.example','testnet','test-owner',$2)",[project.id,project.key_hash]);
    await run(service.db,project);
  } finally { await service.close(); }
}

test('distinct OTLP methods, raw routes, resources and scopes count once after normalized aggregation',async()=>{
  await withProject(async(db,project)=>{
    const body = payload();
    const parsed = parseOtlp(body,project.id);
    assert.equal(new Set(parsed.records.map(record=>record.id)).size,5);
    assert.deepEqual(await storeMetrics(db,project,parsed),{accepted:5,duplicate:0});
    assert.deepEqual(await storeMetrics(db,project,parseOtlp(reorder(body),project.id)),{accepted:0,duplicate:5});
    assert.deepEqual(await storeMetrics(db,project,parseOtlp(binaryRoundtrip(body),project.id)),{accepted:0,duplicate:5});
    const day = parsed.records[0].timestamp.slice(0,10);
    const rows = await readDailyApi(db,project.id,day,day);
    assert.equal(rows.length,2);
    assert.equal(rows[0].path,'/orders/:id');
    assert.deepEqual(rows.map(row=>[row.method,row.count]),[['GET',16],['POST',4]]);
    const stored = JSON.stringify((await db.query('SELECT data FROM records WHERE project_id=$1',[project.id])).rows);
    for (const secret of ['private@example.test','private-host','scope.mode','/orders/1','legacyId','previousId','attributes']) assert.equal(stored.includes(secret),false,secret);
    const changed = structuredClone(body);
    const point = changed.resourceMetrics[0].scopeMetrics[0].metrics[0].histogram.dataPoints[0];
    point.count='5';point.bucketCounts=['5','0'];point.sum=.5;
    await assert.rejects(storeMetrics(db,project,parseOtlp(changed,project.id)),ReplayConflict);
    assert.equal((await readDailyApi(db,project.id,day,day)).reduce((sum,row)=>sum+row.count,0),20);
  });
});

test('separate exports with the same interval and minimized dimensions remain distinct streams',async()=>{
  await withProject(async(db,project)=>{
    const body = payload();
    const resource = body.resourceMetrics[0];
    const points = resource.scopeMetrics[0].metrics[0].histogram.dataPoints;
    for (const point of points) {
      const single = structuredClone(body);
      single.resourceMetrics = [structuredClone(resource)];
      single.resourceMetrics[0].scopeMetrics[0].metrics[0].histogram.dataPoints = [point];
      assert.deepEqual(await storeMetrics(db,project,parseOtlp(single,project.id)),{accepted:1,duplicate:0});
    }
    const day = new Date().toISOString().slice(0,10);
    assert.deepEqual((await readDailyApi(db,project.id,day,day)).map(row=>[row.method,row.count]),[['GET',11],['POST',4]]);
  });
});

for (const alias of ['previousId','legacyId']) test(`pre-stream ${alias} replay keys prevent double counting`,async()=>{
  await withProject(async(db,project)=>{
    const body = payload();
    body.resourceMetrics = [body.resourceMetrics[0]];
    body.resourceMetrics[0].scopeMetrics[0].metrics[0].histogram.dataPoints.splice(1);
    const parsed = parseOtlp(body,project.id);
    await storeMetrics(db,project,parsed);
    const record = parsed.records[0];
    await db.query("UPDATE records SET id=$2,data=jsonb_set(data,'{id}',to_jsonb($2::text)) WHERE id=$1",[record.id,record[alias]]);
    assert.deepEqual(await storeMetrics(db,project,parseOtlp(body,project.id)),{accepted:0,duplicate:1});
    const point = body.resourceMetrics[0].scopeMetrics[0].metrics[0].histogram.dataPoints[0];
    point.count='5';point.bucketCounts=['5','0'];point.sum=.5;
    // The oldest payload-derived key includes values, so it cannot identify a changed retry.
    if (alias === 'previousId') await assert.rejects(storeMetrics(db,project,parseOtlp(body,project.id)),ReplayConflict);
  });
});

test('OTLP attribute validation rejects duplicate, malformed and truncated identities',()=>{
  const mutations = [
    body=>body.resourceMetrics[0].resource.attributes.push(attr('service.name','other')),
    body=>body.resourceMetrics[0].scopeMetrics[0].scope.attributes.push(attr('scope.kind','other')),
    body=>body.resourceMetrics[0].scopeMetrics[0].metrics[0].histogram.dataPoints[0].attributes.push(attr('http.route','/other')),
    body=>body.resourceMetrics[0].resource.attributes.push({key:'invalid',value:{boolValue:'true'}}),
    body=>body.resourceMetrics[0].resource.attributes.push({key:'invalid',value:{intValue:'9223372036854775808'}}),
    body=>body.resourceMetrics[0].resource.attributes.push({key:'invalid',value:{stringValue:'one',intValue:'1'}}),
    body=>body.resourceMetrics[0].resource.attributes.push({key:'invalid',value:{kvlistValue:{values:[attr('same','a'),attr('same','b')]}}}),
    body=>{ body.resourceMetrics[0].resource.attributes = Array.from({length:81},(_,i)=>attr('key'+i,'value')); },
  ];
  for (const mutate of mutations) {
    const body = payload();mutate(body);
    assert.throws(()=>parseOtlp(body,'project'),/OTLP/);
  }
});
