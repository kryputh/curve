import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createApp} from '../server/app.mjs';
import {createAccount} from '../server/accounts.mjs';
import {digest} from '../server/core.mjs';
import {createProjectReadCredential,parseReadKeyListQuery,projectReadBearerContext,projectReadMetrics,validateProjectReadKey} from '../server/project-read-keys.mjs';

test('named read-key contract validates immutable scopes, bounded expiry and exact cryptographic credentials',()=>{
  const now=new Date('2026-01-01T00:00:00.000Z'),input={name:' CI reader ',scopes:['evidence:read','metrics:read']};
  assert.deepEqual(validateProjectReadKey(input,now),{name:'CI reader',scopes:['metrics:read','evidence:read'],expiresAt:'2026-04-01T00:00:00.000Z'});
  assert.equal(validateProjectReadKey({...input,expiresInDays:365},now).expiresAt,'2027-01-01T00:00:00.000Z');
  for(const value of [null,[],{}, {...input,name:''},{...input,name:'a'.repeat(81)},{...input,name:'bad\nname'},{...input,scopes:[]},{...input,scopes:['metrics:read','metrics:read']},{...input,scopes:['global:metrics:read']},{...input,scopes:'metrics:read'},{...input,expiresInDays:null},{...input,expiresInDays:'90'},{...input,expiresInDays:0},{...input,expiresInDays:366},{...input,owner_id:'foreign'},{...input,expiresAt:'2999-01-01'}])assert.throws(()=>validateProjectReadKey(value,now),error=>error.status===400);
  const fixed=createProjectReadCredential({randomBytesFn:size=>new Uint8Array(size).fill(0xab)});assert.equal(fixed.token,'cvpr_'+'ab'.repeat(32));assert.equal(fixed.hash,createHash('sha256').update(fixed.token).digest('hex'));assert.notEqual(createProjectReadCredential().token,createProjectReadCredential().token);assert.throws(()=>createProjectReadCredential({randomBytesFn:()=>new Uint8Array(31)}));
  assert.equal(projectReadBearerContext('Bearer '+fixed.token),true);assert.equal(projectReadBearerContext('Bearer cvpr_bad'),true);assert.equal(projectReadBearerContext('Bearer cv_123'),false);
  assert.deepEqual(parseReadKeyListQuery({limit:'1',offset:'100000'}),{limit:1,offset:100000});for(const query of [null,[],{limit:['1']},{limit:51},{offset:-1},{sort:'name'}])assert.throws(()=>parseReadKeyListQuery(query),error=>error.status===400);
  assert.deepEqual(projectReadMetrics({metrics:{apiRequests:5},recentEvents:[{secret:'raw'}],quality:{secret:'diagnostic'},owner_id:'secret'}),{metrics:{apiRequests:5}});
});

test('actual scoped keys authorize measured OTLP reads/evidence only, enforce roles and rechecks, and revoke on erasure',async()=>{
  const application=await createApp({mode:'service',seed:false}),server=application.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,request=(path,{user,token,method='GET',body}={})=>fetch(base+path,{method,headers:{...(user?{Cookie:user.cookie}:{}),...(token?{Authorization:`Bearer ${token}`} : {}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const expect=async(path,status,options)=>{const res=await request(path,options);assert.equal(res.status,status,await res.clone().text());return res;};
  try{
    const users={};for(const name of ['owner','admin','editor','viewer','foreign','operator']){await createAccount(application.db,'read-key-'+name,'Read-key-test-long-password',name==='operator'?'operator':'tenant');const login=await expect('/api/auth/login',200,{method:'POST',body:{username:'read-key-'+name,password:'Read-key-test-long-password'}});users[name]={...(await login.json()).user,cookie:login.headers.get('set-cookie').split(';')[0]};}
    const created=await(await expect('/api/projects',201,{user:users.owner,method:'POST',body:{name:'Read-key fixture',domain:'readkeys.example'}})).json(),{project,apiKey}=created,path=`/api/projects/${project.id}`;
    const foreign=await(await expect('/api/projects',201,{user:users.foreign,method:'POST',body:{name:'Foreign fixture',domain:'foreign-readkeys.example'}})).json();
    for(const role of ['admin','editor','viewer'])await expect(`${path}/members/${users[role].id}`,200,{user:users.owner,method:'PUT',body:{role}});
    const create=async(user=users.owner,scopes=['metrics:read'],name='CI reader')=>(await(await expect(`${path}/read-keys`,201,{user,method:'POST',body:{name,scopes}})).json());
    const metrics=await create(),evidence=await create(users.owner,['evidence:read'],'Evidence reader'),both=await create(users.admin,['evidence:read','metrics:read'],'Admin reader'),operator=await create(users.operator,['metrics:read'],'Operator reader');
    for(const who of [users.editor,users.viewer]){await expect(`${path}/read-keys`,403,{user:who});await expect(`${path}/read-keys`,403,{user:who,method:'POST',body:{name:'denied',scopes:['metrics:read']}});await expect(`${path}/read-keys/${metrics.key.id}`,403,{user:who,method:'DELETE'});}
    await expect(`${path}/read-keys`,404,{user:users.foreign});await expect(`${path}/read-keys`,401);
    const stored=(await application.db.query('SELECT * FROM project_read_keys WHERE id=$1',[metrics.key.id])).rows[0];assert.equal(stored.key_hash,createHash('sha256').update(metrics.token).digest('hex'));assert.equal(JSON.stringify(stored).includes(metrics.token),false);
    const listed=await(await expect(`${path}/read-keys?limit=1`,200,{user:users.owner})).json();assert.equal(listed.total,4);assert.equal(listed.keys.length,1);assert.equal(listed.nextOffset,1);assert.equal(listed.quota,50);
    for(const secret of ['key_hash',metrics.token,evidence.token,both.token,operator.token])assert.equal(JSON.stringify(listed).includes(secret),false,secret);
    for(const query of ['limit=51','limit=1&limit=2','sort=name'])await expect(`${path}/read-keys?${query}`,400,{user:users.owner});
    const attr=(key,value)=>({key,value:{stringValue:value}}),timestamp=String(BigInt(Date.now()-1000)*1000000n);
    const payload={resourceMetrics:[['alpha',10],['beta',20]].map(([service,count])=>({resource:{attributes:[attr('service.name',service)]},scopeMetrics:[{metrics:[{name:'http.server.request.count',sum:{aggregationTemporality:1,dataPoints:[{timeUnixNano:timestamp,asInt:String(count),attributes:[attr('http.route','/read-key/123'),{key:'http.response.status_code',value:{intValue:200}},attr('user.email','private@example.com')]}]}}]}]}))};
    await expect('/api/otlp/v1/metrics',200,{token:apiKey,method:'POST',body:payload});
    const result=await(await expect(`${path}/read/metrics?days=7&service=alpha`,200,{token:metrics.token})).json();assert.equal(result.metrics.apiRequests,10);assert.equal(result.metrics.pageviews,null);assert.equal(result.sourceStatus.web,'not-configured');assert.equal(result.filter.service,'alpha');assert.equal(result.project.id,project.id);assert.equal(result.recentEvents,undefined);assert.equal(result.quality,undefined);
    const report=await(await expect(`${path}/read/evidence?days=7&service=beta`,200,{token:evidence.token})).json();assert.equal(report.metrics.apiRequests,20);assert.equal(report.filter.service,'beta');const{digest:actual,...document}=report;assert.equal(actual,digest(document));
    await expect(`${path}/read/evidence`,403,{token:metrics.token});await expect(`${path}/read/metrics`,403,{token:evidence.token});await expect(`${path}/read/metrics`,200,{token:both.token});
    await expect(`/api/projects/${foreign.project.id}/read/metrics`,404,{token:metrics.token});await expect(`${path}/read/metrics`,401,{user:users.owner});await expect(`${path}/read/metrics`,401,{token:'cvpr_bad'});await expect(`${path}/read/metrics`,401,{token:apiKey});
    const global=await(await expect('/api/operator/read-keys',201,{user:users.operator,method:'POST'})).json();await expect(`${path}/read/metrics`,401,{token:global.apiKey});await expect('/api/metrics',401,{token:metrics.token});await expect('/api/otlp/v1/metrics',401,{token:metrics.token,method:'POST',body:payload});
    for(const suffix of ['/events','/members','/reports','/overview'])await expect(path+suffix,401,{token:metrics.token});await expect(path,401,{token:metrics.token,user:users.owner,method:'PATCH',body:{name:'not allowed'}});
    for(const query of ['days=2','service=alpha&service=beta','foo=bar','from=2026-02-30&to=2026-03-01'])await expect(`${path}/read/metrics?${query}`,400,{token:metrics.token});
    const expiring=await create();await application.db.query("UPDATE project_read_keys SET created_at=now()-interval '3 days',expires_at=now()-interval '1 second' WHERE id=$1",[expiring.key.id]);await expect(`${path}/read/metrics`,401,{token:expiring.token});
    const transaction=application.db.transaction.bind(application.db);
    async function changeBeforeManager(sql,params,action){let called=false;application.db.transaction=async work=>{application.db.transaction=transaction;called=true;await transaction(async tx=>{await tx.query('SELECT id FROM projects WHERE id=$1 FOR UPDATE',[project.id]);await tx.query(sql,params);});return transaction(work);};try{await action();assert.equal(called,true);}finally{application.db.transaction=transaction;}}
    await changeBeforeManager('UPDATE project_members SET role=$3 WHERE project_id=$1 AND user_id=$2',[project.id,users.admin.id,'viewer'],()=>expect(`${path}/read-keys`,403,{user:users.admin,method:'POST',body:{name:'racing admin',scopes:['metrics:read']}}));
    await expect(`${path}/members/${users.admin.id}`,200,{user:users.owner,method:'PUT',body:{role:'admin'}});
    await changeBeforeManager("UPDATE accounts SET role='tenant' WHERE id=$1",[users.operator.id],()=>expect(`${path}/read-keys/${operator.key.id}`,404,{user:users.operator,method:'DELETE'}));await application.db.query("UPDATE accounts SET role='operator' WHERE id=$1",[users.operator.id]);
    await expect(`${path}/read-keys/${metrics.key.id}`,200,{user:users.owner,method:'DELETE'});await expect(`${path}/read-keys/${metrics.key.id}`,200,{user:users.owner,method:'DELETE'});await expect(`${path}/read/metrics`,401,{token:metrics.token});
    await expect(`/api/projects/${foreign.project.id}/read-keys/${both.key.id}`,404,{user:users.foreign,method:'DELETE'});
    const erased=await(await expect(`${path}/erasure`,200,{user:users.owner,method:'POST',body:{confirmation:project.id}})).json();assert.ok(erased.receipt.counts.projectReadKeysRevoked>=3);await expect(`${path}/read/evidence`,401,{token:evidence.token});await expect(`${path}/read/metrics`,401,{token:both.token});
    await expect(`${path}/privacy`,200,{user:users.owner,method:'PATCH',body:{apiCollectionEnabled:true}});await expect(`${path}/keys/rotate`,200,{user:users.owner,method:'POST'});await expect(`${path}/read/metrics`,401,{token:both.token});
    const restored=await create();await expect(`${path}/read/metrics`,200,{token:restored.token});await expect(path,200,{user:users.operator,method:'DELETE'});assert.equal((await application.db.query('SELECT count(*)::int AS total FROM project_read_keys WHERE project_id=$1',[project.id])).rows[0].total,0);
    for(const secret of [metrics.token,evidence.token,apiKey,'private@example.com','key_hash','password_hash','owner_id','recentEvents'])assert.equal(JSON.stringify({result,report}).includes(secret),false,secret);
  }finally{await new Promise(resolve=>server.close(resolve));await application.close();}
});

test('project read quota bounds active keys and no-login development still requires machine bearer and denies token mutations',async()=>{
  const application=await createApp({mode:'development',seed:false}),server=application.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,request=(path,{token,method='GET',body}={})=>fetch(base+path,{method,headers:{...(token?{Authorization:`Bearer ${token}`} : {}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  try{
    const created=await request('/api/projects',{method:'POST',body:{name:'Development read keys',domain:'dev-read.example'}});assert.equal(created.status,201);const{project}=await created.json(),path=`/api/projects/${project.id}`;
    assert.equal((await request(`${path}/read/metrics`)).status,401);
    const issued=[];for(let i=0;i<50;i++){const res=await request(`${path}/read-keys`,{method:'POST',body:{name:'Reader '+i,scopes:['metrics:read']}});assert.equal(res.status,201);issued.push(await res.json());}
    assert.equal((await request(`${path}/read-keys`,{method:'POST',body:{name:'Over quota',scopes:['metrics:read']}})).status,409);
    const selected=issued[0];assert.equal((await request(`${path}/read/metrics`,{token:selected.token})).status,200);assert.equal((await request(`${path}/overview`,{token:selected.token})).status,401);assert.equal((await request(path,{token:selected.token,method:'PATCH',body:{name:'escalation'}})).status,401);assert.equal((await request(`${path}/read-keys`,{token:selected.token})).status,401);
    assert.equal((await request(`${path}/read-keys/${selected.key.id}`,{method:'DELETE'})).status,200);assert.equal((await request(`${path}/read-keys`,{method:'POST',body:{name:'Replacement',scopes:['metrics:read']}})).status,201);
    const list=await(await request(`${path}/read-keys?limit=50`)).json();assert.equal(list.active,50);assert.equal(list.total,51);assert.equal(list.keys.length,50);assert.equal(list.nextOffset,50);
  }finally{await new Promise(resolve=>server.close(resolve));await application.close();}
});
