import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createApp} from '../server/app.mjs';
import {createAccount} from '../server/accounts.mjs';
import {createProviderAdapter,createProviderCredentialVault,initializeProviderIntegrations,parseProviderPage,projectDatadogResults,projectGitHubResults,validateProviderConfig,validateProviderCredentials,validateProviderPatch} from '../server/provider-integrations.mjs';

const key=Buffer.alloc(32,7).toString('base64'),token='ghp_fixture_token_abcdefghijklmnopqrstuvwxyz',apiKey='fixture_api_key_0123456789abcdef',applicationKey='fixture_application_key_0123456789abcdef';
const webhookUrl='https://hooks.slack.com/services/T12345678/B12345678/abcdefghijklmnop0123456789';
const makeDraft=()=>{const day=new Date(Date.now()-86400000).toISOString().slice(0,10);return {title:'Provider notice fixture',type:'API reliability',from:day,to:day,web:false,api:true,sections:['API performance'],charts:false,notes:''};};
const config={github:{owner:'curve-fixture',repo:'application'},slack:{},datadog:{site:'eu'}},credentials={github:{token},slack:{webhookUrl},datadog:{apiKey,applicationKey}};
const deployment=()=>({id:123,sha:'a'.repeat(40),ref:'main',environment:'production',created_at:'2026-12-04T12:00:00Z',updated_at:'2026-12-04T12:01:00Z',payload:{private:'secret'},creator:{email:'private@example.com'},description:'private description',statuses_url:'https://do-not-follow.example/'});
const release=()=>({id:456,tag_name:'v1.0',name:'Release',draft:false,prerelease:false,created_at:'2026-12-04T12:00:00Z',published_at:'2026-12-04T12:01:00Z',body:'private release body',author:{email:'private@example.com'},assets:[{url:'https://do-not-follow.example/'}]});
const monitors=()=>({monitors:[{id:789,name:'CPU monitor',type:'metric alert',status:'Alert',query:'private infrastructure query',notifications:[{handle:'private@example.com'}],tags:['private:tag'],creator:{email:'private@example.com'}}],metadata:{total_count:9000}});
const json=(res,value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};
async function upstream(handler){const requests=[],server=http.createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;requests.push({url:req.url,method:req.method,headers:req.headers,body});await handler(req,res,body);});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));return {origin:`http://127.0.0.1:${server.address().port}`,requests,close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();})};}
function normalReply(req,res){if(req.url.includes('/deployments'))return json(res,[deployment()]);if(req.url.includes('/releases'))return json(res,[release()]);if(req.url==='/api/v2/validate_keys')return json(res,{status:'ok'});if(req.url.startsWith('/api/v1/monitor/search'))return json(res,monitors());if(req.url.startsWith('/services/')){res.writeHead(200,{'Content-Type':'text/plain'});return res.end('ok');}return json(res,{},404);}

test('provider input contracts enforce fixed provider/site/webhook targets and reject preview credentials',()=>{
  assert.deepEqual(validateProviderPatch('github',{expectedVersion:0,config:config.github,credentials:credentials.github}),{expectedVersion:0,config:config.github,credentials:credentials.github});assert.deepEqual(parseProviderPage({limit:'30',page:'2'}),{limit:30,page:2});
  for(const [provider,input] of [['github',{owner:'owner',repo:'../secret'}],['github',{owner:'owner',repo:'repo',endpoint:'http://evil.example'}],['datadog',{site:'https://evil.example'}],['datadog',{site:'eu',url:'http://evil.example'}],['slack',{channel:'arbitrary'}]])assert.throws(()=>validateProviderConfig(provider,input),error=>error.status===400);
  for(const [provider,input] of [['github',{token:'crv_preview_github_only'}],['github',{token:'cv_'+'a'.repeat(64)}],['github',{token:'secret\r\nAuthorization: attack'}],['datadog',{apiKey,applicationKey:1}],['slack',{webhookUrl:webhookUrl+'?secret=bad'}],['slack',{webhookUrl:webhookUrl.replace('hooks.slack.com','hooks.slack.com.evil.example')}],['slack',{webhookUrl:webhookUrl.replace('https:','http:')}],['slack',{webhookUrl:'https://user:password@hooks.slack.com/services/T12345678/B12345678/abcdefghijklmnop'}]])assert.throws(()=>validateProviderCredentials(provider,input),error=>error.status===400);
  for(const input of [null,{}, {expectedVersion:'0',enabled:true},{expectedVersion:0,enabled:1},{expectedVersion:0,endpoint:'http://evil.example'},{expectedVersion:0,retention:'24 months'},{expectedVersion:0,sampling:'100%'}])assert.throws(()=>validateProviderPatch('github',input),error=>error.status===400);
  for(const input of [{limit:31},{page:0},{page:1.5},{limit:['2']},{limit:'01'},{endpoint:'http://evil.example'}])assert.throws(()=>parseProviderPage(input),error=>error.status===400);
});

test('authenticated credential encryption is randomized, project/provider-bound, tamper-resistant and never falls back',()=>{
  const vault=createProviderCredentialVault(key),sealed=vault.seal('project-a','github',credentials.github);assert.equal(vault.available,true);assert.equal(sealed.includes(token),false);assert.notEqual(vault.seal('project-a','github',credentials.github),sealed);assert.deepEqual(vault.open('project-a','github',sealed),credentials.github);
  for(const [project,provider,value] of [['project-b','github',sealed],['project-a','datadog',sealed],['project-a','github',sealed.slice(0,-8)+'AAAAAAAA']])assert.throws(()=>vault.open(project,provider,value),error=>error.status===503&&error.reason==='credential-decryption-failed');
  assert.throws(()=>createProviderCredentialVault(Buffer.alloc(32,8).toString('base64')).open('project-a','github',sealed),error=>error.reason==='credential-decryption-failed');
  for(const encoded of [undefined,'',key.slice(0,-1),'not-a-key']){const missing=createProviderCredentialVault(encoded);assert.equal(missing.available,false);assert.throws(()=>missing.seal('p','github',credentials.github),error=>error.status===503&&error.reason==='encryption-key-unavailable');}
});

test('provider projection retains genuine bounded metadata and unknown states while dropping bodies/people/queries/links',()=>{
  const github=projectGitHubResults({deployments:[deployment()],releases:[release()]});assert.equal(github.deployments[0].status,null);assert.equal(github.deployments[0].id,'123');assert.equal(github.releases[0].draft,false);assert.equal(JSON.stringify(github).includes('private'),false);assert.equal(JSON.stringify(github).includes('https://'),false);
  const datadog=projectDatadogResults(monitors());assert.deepEqual(datadog.monitors[0],{id:'789',name:'CPU monitor',type:'metric alert',status:'Alert'});assert.equal(Object.hasOwn(datadog,'total'),false);assert.equal(JSON.stringify(datadog).includes('private'),false);
  assert.deepEqual(projectDatadogResults({monitors:[]}).monitors,[]);assert.equal(projectDatadogResults({monitors:[{id:1,name:'Unknown'}]}).monitors[0].status,null);
  for(const payload of [null,{}, {monitors:[{id:1,name:'x',status:'healthy'}]},{monitors:[{id:Number.MAX_SAFE_INTEGER+1,name:'unsafe'}]}])assert.throws(()=>projectDatadogResults(payload),error=>error.reason==='malformed-response');
  for(const patch of [{id:Number.MAX_SAFE_INTEGER+1},{created_at:'2026-02-30T12:00:00Z'},{sha:'not-a-sha'}])assert.throws(()=>projectGitHubResults({deployments:[{...deployment(),...patch}],releases:[]}),error=>error.reason==='malformed-response');
});

test('real HTTP adapters use exact contracts, bounded pages, credentials headers and fixed Slack text',async()=>{
  const mock=await upstream((req,res)=>normalReply(req,res));
  try{const read=createProviderAdapter({origins:{github:mock.origin,slack:mock.origin,datadog:mock.origin}});
    for(const provider of ['github','datadog','slack']){const result=await read({provider,config:config[provider],credentials:credentials[provider],page:{page:2,limit:2}});assert.equal(result.status,'observed');assert.ok(Date.parse(result.checkedAt));for(const secret of [token,apiKey,applicationKey,webhookUrl])assert.equal(JSON.stringify(result).includes(secret),false);}
    assert.equal(mock.requests.length,5);assert.equal(mock.requests[0].url,'/repos/curve-fixture/application/deployments?per_page=2&page=2');assert.equal(mock.requests[1].url,'/repos/curve-fixture/application/releases?per_page=2&page=2');assert.equal(mock.requests[0].headers.authorization,'Bearer '+token);assert.equal(mock.requests[0].headers['x-github-api-version'],'2026-03-10');assert.equal(mock.requests[2].url,'/api/v2/validate_keys');assert.equal(mock.requests[2].headers['dd-api-key'],apiKey);assert.equal(mock.requests[2].headers['dd-application-key'],applicationKey);assert.equal(mock.requests[3].url,'/api/v1/monitor/search?page=1&per_page=2');assert.equal(mock.requests[4].method,'POST');assert.deepEqual(JSON.parse(mock.requests[4].body),{text:'Curve integration test notification. This message was explicitly requested by a project administrator.'});
  }finally{await mock.close();}
});

test('upstream errors, rate limits, malformed, oversized, redirects and timeouts fail safely without reflecting secrets',async()=>{
  let mode='rate';const mock=await upstream((req,res)=>{if(mode==='rate')return json(res,{private:token},429);if(mode==='auth')return json(res,{private:token},401);if(mode==='missing')return json(res,{private:token},404);if(mode==='outage')return json(res,{private:token},500);if(mode==='redirect'){res.writeHead(302,{Location:'/do-not-follow'});return res.end();}if(mode==='oversized'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(' '.repeat(1024*1024+1));}if(mode==='invalid'){res.writeHead(200,{'Content-Type':'application/json'});return res.end('{badjson');}if(mode==='hang'){res.writeHead(200,{'Content-Type':'application/json'});return res.write('{');}if(mode==='html'){res.writeHead(200,{'Content-Type':'text/html'});return res.end(token);}if(mode==='echo'){const value=deployment();value.environment=token;return req.url.includes('/deployments')?json(res,[value]):json(res,[release()]);}return json(res,{status:'not-ok'});});
  try{const read=createProviderAdapter({origins:{github:mock.origin,datadog:mock.origin},timeoutMs:150});
    for(const [value,reason] of [['rate','rate-limited'],['auth','authentication-or-permission-rejected'],['missing','not-found'],['outage','upstream-error'],['redirect','unreachable'],['oversized','source-response-too-large'],['invalid','malformed-response'],['html','malformed-response'],['hang','timeout']]){mode=value;await assert.rejects(()=>read({provider:'github',config:config.github,credentials:credentials.github}),error=>error.status===503&&error.reason===reason&&!error.message.includes(token));}
    assert.equal(mock.requests.length,9);mode='echo';assert.equal((await read({provider:'github',config:config.github,credentials:credentials.github})).deployments[0].environment,'[redacted]');mode='bad-dd';await assert.rejects(()=>read({provider:'datadog',config:config.datadog,credentials:credentials.datadog}),error=>error.reason==='malformed-response');
    for(const origins of [{github:'https://evil.example'},{slack:mock.origin+'/path'},{other:mock.origin}])assert.throws(()=>createProviderAdapter({origins}));
  }finally{await mock.close();}
});

async function fixture({encryptionKey=key,handler=normalReply,timeoutMs=5000}={}){
  const mock=await upstream(handler),application=await createApp({mode:'service',seed:false,providerEncryptionKey:encryptionKey,providerTestOrigins:{github:mock.origin,slack:mock.origin,datadog:mock.origin},providerTimeoutMs:timeoutMs}),server=application.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`,request=(path,{user,method='GET',body}={})=>fetch(base+path,{method,headers:{...(user?{Cookie:user.cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const expect=async(path,status,options)=>{const response=await request(path,options);assert.equal(response.status,status,await response.clone().text());return response;};
  const users={};for(const name of ['owner','viewer','editor','admin','foreign','operator']){await createAccount(application.db,'provider-'+name,'Provider-test-long-password');if(name==='operator')await application.db.query("UPDATE accounts SET role='operator' WHERE username=$1",['provider-'+name]);const login=await expect('/api/auth/login',200,{method:'POST',body:{username:'provider-'+name,password:'Provider-test-long-password'}});users[name]={...(await login.json()).user,cookie:login.headers.get('set-cookie').split(';')[0]};}
  const created=await(await expect('/api/projects',201,{user:users.owner,method:'POST',body:{name:'Provider fixture',domain:'provider.example'}})).json(),path=`/api/projects/${created.project.id}`;for(const role of ['viewer','editor','admin'])await expect(`${path}/members/${users[role].id}`,200,{user:users.owner,method:'PUT',body:{role}});
  const save=(provider,body={},user=users.owner,status=200)=>expect(`${path}/integrations/${provider}`,status,{user,method:'PATCH',body:{expectedVersion:0,config:config[provider],credentials:credentials[provider],...body}});
  return {application,mock,users,created,path,request,expect,save,close:async()=>{await new Promise(resolve=>server.close(resolve));await application.close();await mock.close();}};
}

test('actual scoped config/actions persist encrypted secrets, keep save unverified and enforce CAS/privacy/roles',async()=>{
  const f=await fixture(),{application,mock,users,path,created,expect,save}=f;
  try{
    const initial=await(await expect(`${path}/integrations`,200,{user:users.viewer})).json();assert.equal(initial.items.length,3);assert.equal(initial.items.every(item=>item.state==='disconnected'),true);
    await expect(`${path}/integrations`,401);await expect(`${path}/integrations`,404,{user:users.foreign});
    for(const role of ['viewer','editor'])await save('github',{},users[role],403);
    const saved=await(await save('github')).json();assert.equal(saved.version,1);assert.equal(saved.state,'configured-unverified');assert.equal(saved.observation,null);assert.equal(mock.requests.length,0);
    const stored=(await application.db.query('SELECT * FROM project_provider_integrations WHERE project_id=$1',[created.project.id])).rows[0];assert.equal(stored.encrypted_credentials.includes(token),false);assert.equal(JSON.stringify(stored).includes(token),false);assert.equal(createProviderCredentialVault(key).open(created.project.id,'github',stored.encrypted_credentials).token,token);
    await save('github',{expectedVersion:0},users.owner,409);
    await expect(`${path}/integrations/github/refresh`,403,{user:users.viewer,method:'POST',body:{expectedVersion:1}});
    let result=await(await expect(`${path}/integrations/github/refresh`,200,{user:users.admin,method:'POST',body:{expectedVersion:1,limit:2,page:1}})).json();assert.equal(result.observation.configVersion,1);assert.equal(result.observation.deployments.length,1);assert.equal(result.observation.deployments[0].status,null);assert.equal(result.state,'observed');assert.equal(mock.requests.length,2);
    assert.equal((await(await expect(`${path}/integrations/github`,200,{user:users.viewer})).json()).observation.configVersion,1);assert.equal(mock.requests.length,2);
    result=await(await expect(`${path}/integrations/github`,200,{user:users.operator,method:'PATCH',body:{expectedVersion:1,credentials:{token:token+'_rotated'}}})).json();assert.equal(result.version,2);assert.equal(result.observation,null);
    await expect(`${path}/integrations/github`,400,{user:users.owner,method:'PATCH',body:{expectedVersion:2,enabled:false,config:{...config.github,repo:token+'_rotated'}}});
    await expect(`${path}/integrations/github`,400,{user:users.owner,method:'PATCH',body:{expectedVersion:2,enabled:false,config:{...config.github,repo:token},credentials:credentials.github}});
    result=await(await expect(`${path}/integrations/github`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:2,enabled:false}})).json();assert.equal(result.state,'paused');assert.equal(result.credentialsPresent,true);assert.equal(result.observation,null);assert.ok((await application.db.query('SELECT encrypted_credentials FROM project_provider_integrations WHERE project_id=$1',[created.project.id])).rows[0].encrypted_credentials);
    await expect(`${path}/integrations/github/refresh`,409,{user:users.owner,method:'POST',body:{expectedVersion:3}});assert.equal(mock.requests.length,2);
    const resumed=await(await expect(`${path}/integrations/github`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:3,enabled:true}})).json();assert.equal(resumed.state,'configured-unverified');assert.equal(resumed.observation,null);
    result=await(await expect(`${path}/integrations/github/disconnect`,200,{user:users.owner,method:'POST',body:{expectedVersion:4}})).json();assert.equal(result.state,'disconnected');assert.equal(result.config,null);assert.equal(result.credentialsPresent,false);assert.equal(result.observation,null);
    for(const query of ['?endpoint=http://evil.example','?limit=1'])await expect(`${path}/integrations${query}`,400,{user:users.owner});
    assert.equal(JSON.stringify(await(await expect(`${path}/integrations`,200,{user:users.viewer})).json()).includes(token),false);
  }finally{await f.close();}
});

test('Slack test action requires confirmation, is never automatic, and Datadog verifies keys before monitor results',async()=>{
  const f=await fixture(),{users,path,expect,save,mock}=f;
  try{
    await save('slack');await save('datadog');assert.equal(mock.requests.length,0);
    await expect(`${path}/integrations/slack/test-notification`,400,{user:users.owner,method:'POST',body:{expectedVersion:1}});await expect(`${path}/integrations/slack/refresh`,400,{user:users.owner,method:'POST',body:{expectedVersion:1}});await expect(`${path}/integrations/slack/test-notification`,403,{user:users.viewer,method:'POST',body:{expectedVersion:1,confirmSend:true}});assert.equal(mock.requests.length,0);
    const slack=await(await expect(`${path}/integrations/slack/test-notification`,200,{user:users.owner,method:'POST',body:{expectedVersion:1,confirmSend:true}})).json();assert.equal(slack.observation.delivery,'accepted-by-slack');assert.equal(mock.requests.length,1);assert.equal(mock.requests[0].body.includes('Provider fixture'),false);assert.equal(JSON.stringify(slack).includes('hooks.slack.com'),false);
    const dd=await(await expect(`${path}/integrations/datadog/refresh`,200,{user:users.owner,method:'POST',body:{expectedVersion:1}})).json();assert.equal(dd.observation.monitors[0].status,'Alert');assert.equal(dd.config.site,'eu');assert.equal(mock.requests.length,3);assert.equal(mock.requests[1].url,'/api/v2/validate_keys');assert.equal(mock.requests[2].url,'/api/v1/monitor/search?page=0&per_page=20');
  }finally{await f.close();}
});

test('missing or invalid encryption key blocks config writes clearly without blocking the ordinary app',async()=>{
  const f=await fixture({encryptionKey:'invalid-key'}),{users,path,expect,save,mock}=f;
  try{assert.equal((await(await expect('/api/health',200)).json()).status,'ok');const response=await save('github',{},users.owner,503);assert.deepEqual(await response.json(),{error:'Provider credential encryption is not configured.',reason:'encryption-key-unavailable'});assert.equal(mock.requests.length,0);assert.equal((await(await expect(`${path}/integrations`,200,{user:users.viewer})).json()).credentialEncryptionAvailable,false);}finally{await f.close();}
});

test('provider failures persist only safe timestamped unavailable observations',async()=>{
  const f=await fixture({handler:(_req,res)=>json(res,{secret:token,webhookUrl},429)}),{users,path,expect,save}=f;
  try{await save('github');const response=await expect(`${path}/integrations/github/refresh`,503,{user:users.owner,method:'POST',body:{expectedVersion:1}}),result=await response.json();assert.equal(result.state,'unavailable');assert.equal(result.observation.reason,'rate-limited');assert.equal(result.observation.configVersion,1);assert.ok(Date.parse(result.observation.checkedAt));assert.equal(JSON.stringify(result).includes(token),false);assert.equal(JSON.stringify(result).includes(webhookUrl),false);}finally{await f.close();}
});

test('idempotent legacy feature schema upgrade preserves ciphertext and local pause/disconnect work without a key',async()=>{
  const f=await fixture({encryptionKey:'invalid-key'}),{application,users,path,expect,created,mock}=f;
  try{
    const encrypted=createProviderCredentialVault(key).seal(created.project.id,'github',credentials.github);
    await application.db.query('INSERT INTO project_provider_integrations(project_id,provider,revision,config,encrypted_credentials) VALUES($1,$2,$3,$4::jsonb,$5)',[created.project.id,'github','fixture-config-revision',JSON.stringify(config.github),encrypted]);
    await application.db.exec('ALTER TABLE project_provider_integrations DROP COLUMN attempt_revision');await initializeProviderIntegrations(application.db);await initializeProviderIntegrations(application.db);
    assert.equal((await application.db.query('SELECT encrypted_credentials FROM project_provider_integrations WHERE project_id=$1',[created.project.id])).rows[0].encrypted_credentials,encrypted);
    const paused=await(await expect(`${path}/integrations/github`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:1,enabled:false}})).json();assert.equal(paused.state,'paused');assert.equal(paused.credentialsPresent,true);assert.equal(paused.observation,null);
    await expect(`${path}/integrations/github`,503,{user:users.owner,method:'PATCH',body:{expectedVersion:2,enabled:true}});
    const disconnected=await(await expect(`${path}/integrations/github/disconnect`,200,{user:users.owner,method:'POST',body:{expectedVersion:2}})).json();assert.equal(disconnected.credentialsPresent,false);assert.equal(disconnected.state,'disconnected');assert.equal(mock.requests.length,0);
  }finally{await f.close();}
});

test('inflight rotated/paused/erased configurations cannot be resurrected by stale provider responses',async()=>{
  let releaseResponse,started;let startedPromise=new Promise(resolve=>{started=resolve;});
  const f=await fixture({handler:async(req,res)=>{if(req.url.includes('/deployments')){started();await new Promise(resolve=>{releaseResponse=resolve;});}normalReply(req,res);}}),{application,users,path,expect,save,request,created}=f;
  try{
    await save('github');
    for(const action of ['rotate','pause','erase']){
      const before=await(await expect(`${path}/integrations/github`,200,{user:users.owner})).json(),pending=request(`${path}/integrations/github/refresh`,{user:users.owner,method:'POST',body:{expectedVersion:before.version}});await startedPromise;
      if(action==='rotate')await expect(`${path}/integrations/github`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:before.version,credentials:{token:token+'_rotated'}}});
      if(action==='pause'){await expect(`${path}/integrations/github`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:before.version,enabled:false}});}
      if(action==='erase'){
        const erased=await(await expect(`${path}/erasure`,200,{user:users.owner,method:'POST',body:{confirmation:created.project.id}})).json();assert.equal(erased.receipt.counts.providerIntegrations,1);
        await save('github'); // Recreated version 1 must not match the erased revision.
      }
      releaseResponse();const response=await pending;assert.equal(response.status,409);const safe=await(await expect(`${path}/integrations/github`,200,{user:users.viewer})).json();assert.equal(safe.observation,null);
      if(action==='pause')await expect(`${path}/integrations/github`,200,{user:users.owner,method:'PATCH',body:{expectedVersion:safe.version,enabled:true,credentials:credentials.github}});
      startedPromise=new Promise(resolve=>{started=resolve;});
    }
    assert.equal((await application.db.query('SELECT count(*)::int AS count FROM project_provider_integrations WHERE project_id=$1',[created.project.id])).rows[0].count,1);
  }finally{releaseResponse?.();await f.close();}
});

test('current actor/membership is rechecked before dispatch and project deletion cascades encrypted config',async()=>{
  const f=await fixture(),{application,users,path,expect,save,mock,created}=f,native=application.db.transaction.bind(application.db);
  try{
    await save('github');application.db.transaction=async work=>{application.db.transaction=native;await native(tx=>tx.query("UPDATE project_members SET role='viewer' WHERE project_id=$1 AND user_id=$2",[created.project.id,users.admin.id]));return native(work);};
    await expect(`${path}/integrations/github/refresh`,403,{user:users.admin,method:'POST',body:{expectedVersion:1}});assert.equal(mock.requests.length,0);
    await expect(path,200,{user:users.operator,method:'DELETE'});assert.equal((await application.db.query('SELECT count(*)::int AS count FROM project_provider_integrations WHERE project_id=$1',[created.project.id])).rows[0].count,0);await expect(`${path}/integrations/github`,404,{user:users.owner});
  }finally{application.db.transaction=native;await f.close();}
});

test('newer concurrent attempts win and current permissions are rechecked again before saving observations',async()=>{
  let unblock,started,hold=true;const startedPromise=new Promise(resolve=>{started=resolve;});
  const f=await fixture({handler:async(req,res)=>{if(hold&&req.url.includes('/deployments')){hold=false;started();await new Promise(resolve=>{unblock=resolve;});}normalReply(req,res);}}),{application,users,path,expect,save,request,created}=f;
  try{
    await save('github');const old=request(`${path}/integrations/github/refresh`,{user:users.owner,method:'POST',body:{expectedVersion:1}});await startedPromise;
    const latest=await(await expect(`${path}/integrations/github/refresh`,200,{user:users.owner,method:'POST',body:{expectedVersion:1}})).json();unblock();const stale=await old;assert.equal(stale.status,409);assert.equal((await stale.json()).reason,'newer-provider-attempt');
    assert.deepEqual((await(await expect(`${path}/integrations/github`,200,{user:users.viewer})).json()).observation,latest.observation);
    let reached;const reachedPromise=new Promise(resolve=>{reached=resolve;});hold=true;
    // The same fixture handler calls started before its body wait; replace the signal.
    started=reached;
    const pending=request(`${path}/integrations/github/refresh`,{user:users.admin,method:'POST',body:{expectedVersion:1}});await reachedPromise;
    await application.db.query("UPDATE project_members SET role='viewer' WHERE project_id=$1 AND user_id=$2",[created.project.id,users.admin.id]);unblock();assert.equal((await pending).status,403);
    assert.deepEqual((await(await expect(`${path}/integrations/github`,200,{user:users.viewer})).json()).observation,latest.observation);
  }finally{unblock?.();await f.close();}
});

test('layout ignores inherited provider key and development keeps ordinary no-login behavior',async()=>{
  for(const mode of ['layout','development']){
    const application=await createApp({mode,seed:false,providerEncryptionKey:key}),server=application.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));const base=`http://127.0.0.1:${server.address().port}`;
    try{
      const created=await fetch(base+'/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Provider isolation',domain:'provider-isolation.example'})});assert.equal(created.status,201);const {project}=await created.json();
      const initial=await(await fetch(base+`/api/projects/${project.id}/integrations`)).json();assert.equal(initial.credentialEncryptionAvailable,mode!=='layout');assert.equal(initial.items.every(row=>row.state==='disconnected'),true);
      if(mode==='layout'){const saved=await fetch(base+`/api/projects/${project.id}/integrations/github`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedVersion:0,config:config.github,credentials:credentials.github})});assert.equal(saved.status,503);}
    }finally{await new Promise(resolve=>server.close(resolve));await application.close();}
  }
});

test('explicit genuine project notifications deliver fixed Slack notices with source scope, confirmation, safe failures and erasure guards',async()=>{
  let mode='ok',started,releaseResponse;let startedPromise=new Promise(resolve=>{started=resolve;});
  const f=await fixture({handler:async(req,res)=>{if(req.url.startsWith('/services/')){if(mode==='fail')return json(res,{secret:webhookUrl},429);if(mode==='hold'){started();await new Promise(resolve=>{releaseResponse=resolve;});}}normalReply(req,res);}}),{application,users,path,expect,request,save,mock,created}=f;
  try{
    await save('slack');const initial=await(await expect(`${path}/notifications`,200,{user:users.owner})).json(),setup=initial.items[0];assert.equal(setup.type,'setup-required');
    const saved=await(await expect(`${path}/reports`,201,{user:users.owner,method:'POST',body:{draft:makeDraft()}})).json();await expect(`${path}/reports/${saved.report.id}/generate`,201,{user:users.owner,method:'POST'});
    const notice=(await(await expect(`${path}/notifications`,200,{user:users.owner})).json()).items.find(item=>item.type==='report-ready');assert.ok(notice);
    const other=await(await expect('/api/projects',201,{user:users.owner,method:'POST',body:{name:'Foreign fixture',domain:'foreign-notice.example'}})).json(),foreignNotice=(await(await expect(`/api/projects/${other.project.id}/notifications`,200,{user:users.owner})).json()).items[0];
    const send=id=>`${path}/integrations/slack/notifications/${id}/send`;
    await expect(send(notice.id),400,{user:users.owner,method:'POST',body:{expectedVersion:1}});await expect(send(notice.id),403,{user:users.viewer,method:'POST',body:{expectedVersion:1,confirmSend:true}});await expect(send(foreignNotice.id),404,{user:users.owner,method:'POST',body:{expectedVersion:1,confirmSend:true}});await expect(send('invalid'),404,{user:users.owner,method:'POST',body:{expectedVersion:1,confirmSend:true}});await expect(send(notice.id),400,{user:users.owner,method:'POST',body:{expectedVersion:1,confirmSend:true,text:'arbitrary client message'}});assert.equal(mock.requests.length,0);
    const setupResult=await(await expect(send(setup.id),200,{user:users.owner,method:'POST',body:{expectedVersion:1,confirmSend:true}})).json();assert.equal(setupResult.observation.notificationType,'setup-required');assert.equal(JSON.parse(mock.requests[0].body).text,'Curve: collection setup needs review. Open Curve to review it.');
    const sent=await(await expect(send(notice.id),200,{user:users.admin,method:'POST',body:{expectedVersion:1,confirmSend:true}})).json();assert.equal(sent.observation.scope,'explicit-project-notification');assert.equal(sent.observation.notificationId,notice.id);assert.equal(sent.observation.notificationType,'report-ready');assert.equal(sent.observation.configVersion,1);assert.equal(sent.observation.delivery,'accepted-by-slack');assert.deepEqual(JSON.parse(mock.requests[1].body),{text:'Curve: a report is ready. Open Curve to review it.'});
    for(const secret of [webhookUrl,created.project.name,notice.subject.snapshotId,saved.report.id,users.owner.id,'http://','https://'])assert.equal(mock.requests[1].body.includes(secret),false);assert.equal(mock.requests.length,2);
    // The inbox row alone cannot authorize delivery after its real source is removed.
    await application.db.query('DELETE FROM report_snapshots WHERE project_id=$1 AND id=$2',[created.project.id,notice.subject.snapshotId]);await expect(send(notice.id),404,{user:users.owner,method:'POST',body:{expectedVersion:1,confirmSend:true}});assert.equal(mock.requests.length,2);
    mode='fail';const failed=await(await expect(send(setup.id),503,{user:users.owner,method:'POST',body:{expectedVersion:1,confirmSend:true}})).json();assert.equal(failed.observation.delivery,'unknown-no-automatic-retry');assert.equal(failed.observation.reason,'rate-limited');assert.equal(JSON.stringify(failed).includes(webhookUrl),false);assert.equal(mock.requests.length,3);
    mode='hold';const pending=request(send(setup.id),{user:users.owner,method:'POST',body:{expectedVersion:1,confirmSend:true}});await startedPromise;
    const erased=await(await expect(`${path}/erasure`,200,{user:users.owner,method:'POST',body:{confirmation:created.project.id}})).json();assert.equal(erased.receipt.counts.providerIntegrations,1);releaseResponse();assert.equal((await pending).status,404);assert.equal((await application.db.query('SELECT count(*)::int AS count FROM project_provider_integrations WHERE project_id=$1',[created.project.id])).rows[0].count,0);
    await expect(send(setup.id),404,{user:users.owner,method:'POST',body:{expectedVersion:1,confirmSend:true}});assert.equal(mock.requests.length,4);
  }finally{releaseResponse?.();await f.close();}
});
