import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { createAccount } from '../server/accounts.mjs';

const meta = (patch={}) => Buffer.from(JSON.stringify({title:'Receipt',type:'Report',source:'Web + API',notes:'',filename:"O'Reilly.json",mime:'application/json',...patch})).toString('base64url');
const bytes = Buffer.from('{"schemaVersion":"other","apiRequests":999}');
async function fixture() {
  const service=await createApp({mode:'service',seed:false});
  const server=service.app.listen(0,'127.0.0.1'); await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  const request=(path,{cookie,method='GET',body,raw,metadata=meta(),contentType}={})=>fetch(base+path,{method,headers:{...(cookie&&{Cookie:cookie}),...(raw!==undefined?{'Content-Type':contentType??'application/octet-stream','X-Curve-Evidence-Metadata':metadata}:body!==undefined?{'Content-Type':'application/json'}:{})},...(raw!==undefined?{body:raw}:body!==undefined?{body:JSON.stringify(body)}:{})});
  async function user(username) {
    const created=await createAccount(service.db,username,'Evidence-test-long-password','tenant');
    const response=await request('/api/auth/login',{method:'POST',body:{username,password:'Evidence-test-long-password'}});
    assert.equal(response.status,200); return {id:created.rows[0].id,cookie:response.headers.get('set-cookie').split(';')[0]};
  }
  const owner=await user('artifact-owner');
  async function project(name) {
    const response=await request('/api/projects',{cookie:owner.cookie,method:'POST',body:{name,domain:name+'.example'}});
    assert.equal(response.status,201);return (await response.json()).project;
  }
  const p=await project('artifact-test'); const path=`/api/projects/${p.id}/evidence-items`;
  return {service,request,owner,user,project,p,path,upload:(options={})=>request(path,{cookie:owner.cookie,method:'POST',raw:bytes,...options}),close:async()=>{await new Promise(resolve=>server.close(resolve));await service.close();}};
}

test('private evidence API preserves bytes and telemetry, scoped permissions, strict lists, CAS and expiring/revocable shares', {timeout:40000}, async()=>{
  const f=await fixture();const {request,owner,path,p}=f;
  try {
    assert.equal((await request(path)).status,401);
    const before=Number((await f.service.db.query('SELECT count(*)::int n FROM records WHERE project_id=$1',[p.id])).rows[0].n);
    const response=await f.upload();assert.equal(response.status,201);const item=(await response.json()).item;
    assert.equal(item.trust,'user-supplied');assert.equal(item.confidence,null);assert.equal(Object.hasOwn(item,'content'),false);
    assert.equal(Number((await f.service.db.query('SELECT count(*)::int n FROM records WHERE project_id=$1',[p.id])).rows[0].n),before);
    const ip=`${path}/${item.id}`;
    const downloaded=await request(ip+'/content',{cookie:owner.cookie});assert.equal(downloaded.status,200);assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),bytes);assert.equal(downloaded.headers.get('content-type'),'application/octet-stream');assert.match(downloaded.headers.get('content-disposition'),/%27/);
    const inspection=await (await request(ip+'/verify',{cookie:owner.cookie,method:'POST',body:{}})).json();assert.equal(inspection.inspection.storageIntegrity,'match');assert.equal(inspection.inspection.confidence,null);
    for(const q of ['limit=0','limit=51','limit=1&limit=2','offset=-1','offset=100001','unknown=x','from=garbage','sort=wrong']) assert.equal((await request(path+'?'+q,{cookie:owner.cookie})).status,400,q);
    const filtered=await (await request(path+'?search=Receipt&type=Report&source=Web%20%2B%20API&limit=1&offset=0',{cookie:owner.cookie})).json();assert.equal(filtered.total,1);assert.equal(filtered.offset,0);assert.equal(filtered.items[0].id,item.id);
    assert.equal((await (await request(path+'?search=%25',{cookie:owner.cookie})).json()).total,0);
    const viewer=await f.user('artifact-viewer');
    assert.equal((await request(`/api/projects/${p.id}/members/${viewer.id}`,{cookie:owner.cookie,method:'PUT',body:{role:'viewer'}})).status,200);
    assert.equal((await request(ip,{cookie:viewer.cookie})).status,200);
    for(const [url,method,body] of [[ip,'PATCH',{expectedVersion:1,title:'denied'}],[ip,'DELETE',{expectedVersion:1}],[ip+'/shares','POST',{expiresInHours:1}]]) assert.equal((await request(url,{cookie:viewer.cookie,method,body})).status,403);
    assert.equal((await f.upload({cookie:viewer.cookie})).status,403);
    const other=await f.project('artifact-other');
    assert.equal((await request(`/api/projects/${other.id}/evidence-items/${item.id}`,{cookie:owner.cookie})).status,404);
    assert.equal((await request(`/api/projects/${other.id}/evidence-items`,{cookie:viewer.cookie})).status,404);
    for(const body of [{},{expectedVersion:'1'},{expectedVersion:0},{expectedVersion:1,extra:true}]) assert.equal((await request(ip,{cookie:owner.cookie,method:'DELETE',body})).status,400);
    const patched=await request(ip,{cookie:owner.cookie,method:'PATCH',body:{expectedVersion:1,title:'  Updated  '}});assert.equal(patched.status,200);assert.equal((await patched.json()).item.title,'Updated');
    assert.equal((await request(ip,{cookie:owner.cookie,method:'PATCH',body:{expectedVersion:1,title:'stale'}})).status,409);
    async function share(){const response=await request(ip+'/shares',{cookie:owner.cookie,method:'POST',body:{expiresInHours:1}});assert.equal(response.status,201);const value=await response.json();assert.equal(Object.hasOwn(value.share,'token_hash'),false);assert.equal(Object.hasOwn(value.share,'token'),false);return value;}
    const active=await share(),expired=await share(),revoked=await share();
    assert.equal((await request('/api/shared-evidence/'+active.token)).status,200);
    await f.service.db.query("UPDATE evidence_item_shares SET expires_at=now()-interval '1 hour' WHERE id=$1",[expired.share.id]);
    assert.equal((await request('/api/shared-evidence/'+expired.token)).status,404);
    assert.equal((await request(ip+'/shares/'+revoked.share.id,{cookie:owner.cookie,method:'DELETE'})).status,200);
    assert.equal((await request('/api/shared-evidence/'+revoked.token)).status,404);assert.equal((await request('/api/shared-evidence/bad')).status,404);
    const listed=await (await request(ip+'/shares?limit=2&offset=0',{cookie:owner.cookie})).json();assert.equal(listed.total,3);assert.equal(listed.shares.length,2);assert.equal(Object.hasOwn(listed.shares[0],'token_hash'),false);
    assert.equal((await request(path+'/missing/shares',{cookie:owner.cookie})).status,404);
    await f.service.db.query('UPDATE evidence_items SET content=$1 WHERE id=$2',[Buffer.from('tampered'),item.id]);
    assert.equal((await request(ip+'/content',{cookie:owner.cookie})).status,409);assert.equal((await request('/api/shared-evidence/'+active.token)).status,409);
    const erasure=await request(`/api/projects/${p.id}/erasure`,{cookie:owner.cookie,method:'POST',body:{confirmation:p.id,requestId:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'}});assert.equal(erasure.status,200);assert.equal((await erasure.json()).receipt.counts.evidenceArtifacts,1);
    assert.equal((await request('/api/shared-evidence/'+active.token)).status,404);
    const next=(await (await f.upload()).json()).item;
    assert.equal((await request(`${path}/${next.id}`,{cookie:owner.cookie,method:'DELETE',body:{expectedVersion:next.version}})).status,200);
    assert.equal((await request(`${path}/${next.id}`,{cookie:owner.cookie})).status,404);
  }finally{await f.close();}
});

test('evidence upload rejects wrong media, malformed metadata and real oversized bytes', {timeout:30000},async()=>{
  const f=await fixture();try{
    assert.equal((await f.upload({contentType:'text/plain'})).status,415);
    assert.equal((await f.upload({metadata:'bad%encoding'})).status,400);
    assert.equal((await f.upload({raw:Buffer.alloc(10*1024*1024+1)})).status,413);
    assert.equal((await f.upload({raw:Buffer.from('{bad')})).status,400);
    assert.equal((await (await f.request(f.path,{cookie:f.owner.cookie})).json()).total,0);
  }finally{await f.close();}
});

test('an upload begun before tenant erasure cannot restore an artifact after erasure commits', {timeout:30000},async()=>{
  const f=await fixture();const native=f.service.db.transaction.bind(f.service.db);let calls=0;
  try{
    f.service.db.transaction=async work=>{
      if(++calls===2){
        const r=await f.request(`/api/projects/${f.p.id}/erasure`,{cookie:f.owner.cookie,method:'POST',body:{confirmation:f.p.id,requestId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}});assert.equal(r.status,200);
      }
      return native(work);
    };
    const result=await f.upload();assert.equal(result.status,409);
    assert.equal((await (await f.request(f.path,{cookie:f.owner.cookie})).json()).total,0);
  }finally{f.service.db.transaction=native;await f.close();}
});
