import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createApp} from '../server/app.mjs';
import {buildStellarActivityPage,createHorizonActivityAdapter,parseStellarActivityQuery} from '../server/stellar-activity.mjs';

const asOf='2026-12-04T10:00:00.000Z';
const account='GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7';
const transaction=(paging_token='18446744073709551614',overrides={})=>({hash:'a'.repeat(64),paging_token,ledger:123,created_at:'2026-12-04T09:59:00Z',successful:true,source_account:account,operation_count:3,fee_charged:'9223372036854775807',memo:'private memo',envelope_xdr:'private xdr',result_xdr:'private result',signatures:['private signature'],arbitrary:'private arbitrary',_links:{self:{href:'https://do-not-follow.example/'}},...overrides});
const ledger=(paging_token='18446744073709551614',overrides={})=>({hash:'b'.repeat(64),paging_token,sequence:123,closed_at:'2026-12-04T09:59:00Z',successful_transaction_count:4,failed_transaction_count:2,operation_count:8,tx_set_operation_count:11,transaction_count:999,header_xdr:'private xdr',...overrides});
const page=records=>({_embedded:{records},_links:{next:{href:'http://127.0.0.1:1/must-not-follow'},prev:{href:'https://private.example/'}}});
const project=(id,network,owner='demo-tenant')=>[id,id,`${id}.example`,network,owner];
async function mockHorizon(handler){
  const requests=[];
  const server=http.createServer(async(req,res)=>{requests.push({url:req.url,accept:req.headers.accept});try{await handler(req,res);}catch{res.destroy();}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {origin:`http://127.0.0.1:${server.address().port}`,requests,close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();})};
}
function json(res,value,status=200){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));}
function projectPage(kind,records,query={}){return buildStellarActivityPage({kind,network:'mainnet',payload:page(records),query,asOf});}

test('Stellar queries accept only bounded pagination and preserve cursor text',()=>{
  assert.deepEqual(parseStellarActivityQuery(),{limit:20,order:'desc',cursor:null});
  assert.deepEqual(parseStellarActivityQuery({limit:'100',order:'asc',cursor:'18446744073709551615'}),{limit:100,order:'asc',cursor:'18446744073709551615'});
  assert.equal(parseStellarActivityQuery({cursor:'000001'}).cursor,'000001');
  assert.equal(parseStellarActivityQuery({limit:1}).limit,1);
  for(const query of [null,[],{limit:0},{limit:101},{limit:1.5},{limit:true},{limit:'0'},{limit:'101'},{limit:'1.5'},{limit:'01'},{limit:['2']},{order:['asc']},{order:'ASC'},{cursor:null},{cursor:12},{cursor:'now'},{cursor:'-1'},{cursor:'1e6'},{cursor:''},{cursor:'18446744073709551616'},{cursor:'1'.repeat(21)},{stream:'true'},{network:'mainnet'},{url:'http://evil.example'},{include_failed:'false'}])assert.throws(()=>parseStellarActivityQuery(query),error=>error.status===400);
});

test('pure transaction projection preserves outcomes/precision and drops private and arbitrary fields',()=>{
  const result=projectPage('transactions',[transaction(),transaction('18446744073709551613',{successful:false,fee_charged:100,operation_count:0})]);
  assert.deepEqual(result.items[0],{hash:'a'.repeat(64),pagingToken:'18446744073709551614',ledgerSequence:123,createdAt:'2026-12-04T09:59:00.000Z',successful:true,sourceAccount:account,operationCount:3,feeChargedStroops:'9223372036854775807'});
  assert.equal(result.items[1].successful,false);assert.equal(result.items[1].feeChargedStroops,'100');assert.equal(result.items[1].operationCount,0);
  assert.deepEqual(result.pagination.next,{cursor:'18446744073709551613',order:'desc',limit:20});
  assert.deepEqual(result.pagination.previous,{cursor:'18446744073709551614',order:'asc',limit:20});
  assert.equal(JSON.stringify(result).includes('private'),false);assert.equal(JSON.stringify(result).includes('href'),false);
  assert.equal(result.scope,'network-context-not-project-usage');assert.equal(result.asOf,asOf);
});

test('ledger counts keep their actual scope and missing historical fields are unknown',()=>{
  const result=projectPage('ledgers',[ledger(),ledger('18446744073709551613',{successful_transaction_count:undefined,failed_transaction_count:undefined,tx_set_operation_count:undefined,operation_count:null})]);
  assert.equal(result.items[0].successfulTransactionCount,4);assert.equal(result.items[0].failedTransactionCount,2);assert.equal(result.items[0].appliedOperationCount,8);assert.equal(result.items[0].transactionSetOperationCount,11);
  assert.equal(Object.hasOwn(result.items[0],'transactionCount'),false);assert.equal(JSON.stringify(result).includes('999'),false);
  assert.deepEqual(result.items[1],{hash:'b'.repeat(64),pagingToken:'18446744073709551613',sequence:123,closedAt:'2026-12-04T09:59:00.000Z',successfulTransactionCount:null,failedTransactionCount:null,appliedOperationCount:null,transactionSetOperationCount:null});
  const missing=projectPage('transactions',[transaction(undefined,{fee_charged:undefined,operation_count:undefined})]);assert.equal(missing.items[0].feeChargedStroops,null);assert.equal(missing.items[0].operationCount,null);
});

test('empty pages and reversible cursor controls do not invent availability or a total',()=>{
  const empty=projectPage('transactions',[]);assert.deepEqual(empty.items,[]);assert.equal(empty.pagination.next,null);assert.equal(empty.pagination.previous,null);assert.equal(Object.hasOwn(empty,'total'),false);
  const ascending=projectPage('transactions',[transaction('9007199254740993'),transaction('9007199254740994')],{cursor:'9007199254740992',order:'asc',limit:'2'});
  assert.deepEqual(ascending.pagination.next,{cursor:'9007199254740994',order:'asc',limit:2});assert.deepEqual(ascending.pagination.previous,{cursor:'9007199254740993',order:'desc',limit:2});
  assert.deepEqual(parseStellarActivityQuery(ascending.pagination.next),ascending.pagination.next);
  assert.equal(projectPage('transactions',[transaction(undefined,{created_at:'2026-12-04T09:59:00.1Z'})]).items[0].createdAt,'2026-12-04T09:59:00.100Z');
  assert.equal(projectPage('ledgers',[ledger(undefined,{closed_at:'2026-12-04T09:59:00.12Z'})]).items[0].closedAt,'2026-12-04T09:59:00.120Z');
});

test('malformed identity, dates, counts, precision, shape and ordering fail closed',()=>{
  for(const patch of [{hash:'invalid'},{paging_token:9007199254740992},{paging_token:'18446744073709551616'},{ledger:0},{ledger:1.5},{created_at:'2026-02-30T09:59:00Z'},{created_at:'2026-12-04'},{successful:'true'},{successful:undefined},{source_account:'<script>'},{operation_count:-1},{operation_count:Number.MAX_SAFE_INTEGER+1},{fee_charged:Number.MAX_SAFE_INTEGER+1},{fee_charged:'1.2'}])assert.throws(()=>projectPage('transactions',[transaction(undefined,patch)]),error=>error.status===503&&error.reason==='malformed-response');
  for(const patch of [{sequence:-1},{closed_at:'bad'},{failed_transaction_count:-1},{successful_transaction_count:'2'},{tx_set_operation_count:1.5}])assert.throws(()=>projectPage('ledgers',[ledger(undefined,patch)]),error=>error.status===503);
  for(const records of [[transaction('2'),transaction('3')],[transaction('2'),transaction('2')]])assert.throws(()=>projectPage('transactions',records),error=>error.reason==='malformed-response');
  assert.throws(()=>projectPage('transactions',[transaction('3')],{cursor:'2'}),error=>error.reason==='malformed-response');
  assert.throws(()=>projectPage('transactions',[transaction('3'),transaction('2')],{limit:'1'}),error=>error.reason==='malformed-response');
  for(const payload of [null,{}, {_embedded:{records:{}}}])assert.throws(()=>buildStellarActivityPage({kind:'transactions',network:'mainnet',payload,asOf}),error=>error.reason==='malformed-response');
  assert.throws(()=>buildStellarActivityPage({kind:'transactions',network:'custom',payload:page([]),asOf}),error=>error.reason==='unsupported-network');
});

test('real HTTP adapter selects trusted origins, requests both outcomes and never follows links',async()=>{
  const main=await mockHorizon((_req,res)=>json(res,page([transaction()]))),testnet=await mockHorizon((_req,res)=>{res.writeHead(200,{'Content-Type':'application/hal+json; charset=utf-8'});res.end(JSON.stringify(page([ledger()])));});
  try{
    const read=createHorizonActivityAdapter({origins:{mainnet:main.origin,testnet:testnet.origin}});
    const tx=await read({kind:'transactions',network:'mainnet',query:{limit:'1',cursor:'18446744073709551615'}});
    assert.equal(tx.source.origin,main.origin);assert.equal(tx.source.status,'available');assert.equal(tx.items.length,1);assert.ok(Date.parse(tx.asOf));
    const url=new URL(main.requests[0].url,main.origin);assert.equal(url.pathname,'/transactions');assert.equal(url.searchParams.get('include_failed'),'true');assert.equal(url.searchParams.get('cursor'),'18446744073709551615');assert.equal(main.requests[0].accept,'application/hal+json, application/json');
    await read({kind:'ledgers',network:'testnet'});assert.equal(testnet.requests[0].url,'/ledgers?limit=20&order=desc');assert.equal(main.requests.length,1);assert.equal(testnet.requests.length,1);
  }finally{await main.close();await testnet.close();}
});

test('upstream rate limit, outages, redirects, malformed and oversized content are explicit safe failures',async()=>{
  let mode='rate';const mock=await mockHorizon((_req,res)=>{
    if(mode==='rate')return json(res,{secret:'must not return'},429);
    if(mode==='outage')return json(res,{secret:'must not return'},500);
    if(mode==='redirect'){res.writeHead(302,{Location:'/must-not-follow'});return res.end();}
    if(mode==='json'){res.writeHead(200,{'Content-Type':'application/json'});return res.end('{secret invalid');}
    if(mode==='html'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<secret>');}
    if(mode==='oversized'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(' '.repeat(2*1024*1024+1));}
    return json(res,page([transaction(undefined,{operation_count:-1})]));
  });
  try{const read=createHorizonActivityAdapter({origins:{testnet:mock.origin}});
    for(const [value,reason] of [['rate','rate-limited'],['outage','upstream-error'],['redirect','unreachable'],['json','malformed-response'],['html','malformed-response'],['oversized','source-response-too-large'],['shape','malformed-response']]){mode=value;await assert.rejects(()=>read({kind:'transactions',network:'testnet'}),error=>error.status===503&&error.reason===reason&&error.message==='Stellar activity is unavailable.');}
    assert.equal(mock.requests.length,7);
  }finally{await mock.close();}
});

test('adapter timeout bounds response-body reads and connection failures',async()=>{
  const mock=await mockHorizon((_req,res)=>{res.writeHead(200,{'Content-Type':'application/json'});res.write('{');});
  try{const read=createHorizonActivityAdapter({origins:{testnet:mock.origin},timeoutMs:30});await assert.rejects(()=>read({kind:'ledgers',network:'testnet'}),error=>error.status===503&&error.reason==='timeout');}
  finally{await mock.close();}
  const read=createHorizonActivityAdapter({origins:{testnet:mock.origin}});await assert.rejects(()=>read({kind:'ledgers',network:'testnet'}),error=>error.reason==='unreachable');
  for(const config of [{origins:{mainnet:'http://public.example'}},{origins:{mainnet:'https://user:secret@host.example'}},{origins:{mainnet:'https://host.example/path'}},{origins:{other:'https://host.example'}},{timeoutMs:10001},{timeoutMs:0}])assert.throws(()=>createHorizonActivityAdapter(config));
});

test('actual app routes enforce read scope, persisted network selection, strict queries and safe errors',async()=>{
  let unavailable=false;const main=await mockHorizon((_req,res)=>unavailable?json(res,{detail:'upstream private error'},429):json(res,page([transaction(),transaction('18446744073709551613',{successful:false})]))),testnet=await mockHorizon((_req,res)=>json(res,page([ledger()])));
  const service=await createApp({seed:false,stellarHorizonOrigins:{mainnet:main.origin,testnet:testnet.origin}}),server=service.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  const request=(path,cookie)=>fetch(base+path,{headers:cookie?{Cookie:cookie}:{}});
  try{
    const login=await fetch(base+'/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:'tenant'})}),cookie=login.headers.get('set-cookie').split(';')[0];
    for(const values of [project('stellar-main','mainnet'),project('stellar-test','testnet'),project('stellar-view','mainnet','somebody-else'),project('stellar-foreign','testnet','somebody-else')])await service.db.query('INSERT INTO projects(id,name,domain,network,owner_id) VALUES($1,$2,$3,$4,$5)',values);
    await service.db.query("INSERT INTO project_members(project_id,user_id,role) VALUES('stellar-view','demo-tenant','viewer')");
    const path='/api/projects/stellar-main/stellar/transactions';
    assert.equal((await request(path)).status,401);
    const response=await request(path,cookie),body=await response.json();assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(body.projectId,'stellar-main');assert.equal(body.network,'mainnet');assert.equal(body.items[1].successful,false);
    assert.equal((await request('/api/projects/stellar-view/stellar/transactions',cookie)).status,200);
    assert.equal((await request('/api/projects/stellar-foreign/stellar/ledgers',cookie)).status,404);assert.equal((await request('/api/projects/missing/stellar/transactions',cookie)).status,404);assert.equal(testnet.requests.length,0);
    const ledgers=await request('/api/projects/stellar-test/stellar/ledgers',cookie);assert.equal(ledgers.status,200);assert.equal((await ledgers.json()).network,'testnet');assert.equal(testnet.requests.length,1);
    const before=main.requests.length;for(const query of ['?limit=101','?cursor=now','?limit=1&limit=2','?network=testnet','?include_failed=false','?stream=true','?url=http://127.0.0.1:1'])assert.equal((await request(path+query,cookie)).status,400);assert.equal(main.requests.length,before);
    unavailable=true;const failure=await request(path,cookie);assert.equal(failure.status,503);assert.deepEqual(await failure.json(),{error:'Stellar activity is unavailable.',reason:'rate-limited',network:'mainnet',scope:'network-context-not-project-usage',source:{provider:'stellar-horizon',status:'unavailable'}});
  }finally{await new Promise(resolve=>server.close(resolve));await service.close();await main.close();await testnet.close();}
});

test('development mode keeps working without a login and reads current saved project network',async()=>{
  const main=await mockHorizon((_req,res)=>json(res,page([]))),testnet=await mockHorizon((_req,res)=>json(res,page([])));
  const service=await createApp({mode:'development',seed:false,stellarHorizonOrigins:{mainnet:main.origin,testnet:testnet.origin}}),server=service.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  try{
    const created=await fetch(base+'/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Stellar development',domain:'stellar-dev.example',network:'testnet'})});assert.equal(created.status,201);const {project}=await created.json();
    const path=base+`/api/projects/${project.id}/stellar/transactions`;assert.equal((await fetch(path)).status,200);assert.equal(testnet.requests.length,1);assert.equal(main.requests.length,0);
    const update=await fetch(base+`/api/projects/${project.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({network:'mainnet'})});assert.equal(update.status,200);
    const result=await fetch(path);assert.equal(result.status,200);assert.deepEqual((await result.json()).items,[]);assert.equal(main.requests.length,1);assert.equal(testnet.requests.length,1);
  }finally{await new Promise(resolve=>server.close(resolve));await service.close();await main.close();await testnet.close();}
});
