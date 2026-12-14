import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp } from '../server/app.mjs';
import { createAccount } from '../server/accounts.mjs';
import { getProjectPermissions, projectAccessFailure, readProjectPermissions, validateMemberId, validateMembership } from '../server/project-access.mjs';

test('pure permission matrix trusts only stored ownership, supported account roles and matching membership', () => {
  const project = {id:'project',owner_id:'owner'};
  for (const [id,role,memberRole,accessRole,configure,admin,deleteProject] of [
    ['owner','tenant',undefined,'owner',true,true,false],
    ['operator','operator',undefined,'operator',true,true,true],
    ['viewer','tenant','viewer','viewer',false,false,false],
    ['editor','tenant','editor','editor',true,false,false],
    ['admin','tenant','admin','admin',true,true,false],
    ['other','tenant',undefined,null,false,false,false],
    ['other','tenant','owner',null,false,false,false],
    ['other','tenant','operator',null,false,false,false],
    ['owner','unknown','editor',null,false,false,false],
  ]) {
    assert.deepEqual(getProjectPermissions(project,{id,role},{project_id:'project',user_id:id,role:memberRole}), {
      accessRole,read:!!accessRole,configure,manageKeys:admin,manageMembers:admin,deleteProject,
    });
  }
  const editor = {project_id:'project',user_id:'editor',role:'editor'};
  assert.equal(getProjectPermissions(project,{id:'editor',role:'tenant'},{...editor,project_id:'foreign'}).read,false);
  assert.equal(getProjectPermissions(project,{id:'other',role:'tenant'},editor).read,false);
  assert.equal(getProjectPermissions(null,{id:'operator',role:'operator'}).read,false);
  assert.equal(getProjectPermissions(project,null).read,false);
  assert.equal(projectAccessFailure(getProjectPermissions(project,{id:'other',role:'tenant'}),'configure').status,404);
  assert.equal(projectAccessFailure(getProjectPermissions(project,{id:'editor',role:'tenant'},editor),'manageKeys').status,403);
});

test('membership validation rejects coercion, extra authority, malformed IDs and unsupported roles', () => {
  for (const input of [null,[],{},'editor',{role:'owner'},{role:'operator'},{role:'Editor'},{role:true},{role:'viewer',owner_id:'x'},{role:'editor',userId:'x'}]) {
    assert.throws(()=>validateMembership(input),error=>error.status === 400);
  }
  for (const id of [null,4,[],{},'', ' spaced','a/b','a.b','a'.repeat(129)]) assert.throws(()=>validateMemberId(id),error=>error.status === 400);
  assert.deepEqual(validateMembership({role:'editor'}),{role:'editor'});
  assert.equal(validateMemberId('demo-tenant'),'demo-tenant');
});

test('existing service identities receive scoped access; revocation and downgrade are rechecked at mutation time', async () => {
  let provisions = 0;
  const upstream = createServer(async (req,res)=>{
    res.setHeader('Content-Type','application/json');
    if (req.url === '/api/auth/login') return res.end(JSON.stringify({token:'fixture'}));
    if (req.url === '/api/websites' && req.method === 'POST') {
      const chunks=[];for await (const chunk of req) chunks.push(chunk);
      provisions++;
      return res.end(Buffer.concat(chunks));
    }
    return res.end('{}');
  });
  await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
  const envNames = ['UMAMI_BASE_URL','UMAMI_USERNAME','UMAMI_PASSWORD'];
  const oldEnv = Object.fromEntries(envNames.map(name=>[name,process.env[name]]));
  process.env.UMAMI_BASE_URL = `http://127.0.0.1:${upstream.address().port}`;
  process.env.UMAMI_USERNAME = 'access-fixture';process.env.UMAMI_PASSWORD = 'access-fixture-password';
  const service = await createApp({mode:'service',seed:false});
  const server = service.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  const request = (path,who,method='GET',body)=>fetch(base+path,{method,headers:{...(who && {Cookie:who.cookie}),...(body !== undefined && {'Content-Type':'application/json'})},...(body !== undefined && {body:JSON.stringify(body)})});
  const expectStatus = async (path,who,status,method='GET',body)=>{
    const response=await request(path,who,method,body);
    assert.equal(response.status,status,`${method} ${path}: ${await response.clone().text()}`);
    return response;
  };
  const password='Access-test-long-password';
  try {
    const users={};
    for (const name of ['owner','editor','viewer','outsider','operator']) {
      await createAccount(service.db,'access-'+name,password,name==='operator'?'operator':'tenant');
      const response=await expectStatus('/api/auth/login',null,200,'POST',{username:'access-'+name,password});
      users[name]={...(await response.json()).user,cookie:response.headers.get('set-cookie').split(';')[0]};
    }
    const {owner,editor,viewer,outsider,operator}=users;
    const created=await (await expectStatus('/api/projects',owner,201,'POST',{name:'Access fixture',domain:'access.example'})).json();
    const project=created.project;
    const path=`/api/projects/${project.id}`;
    const memberPath=user=>`${path}/members/${user.id}`;
    await expectStatus(`${path}/members`,null,401);
    const before=(await service.db.query('SELECT key_hash,enrollment FROM projects WHERE id=$1',[project.id])).rows[0];
    await expectStatus(`${path}/overview`,viewer,404);
    await expectStatus(memberPath(viewer),outsider,404,'PUT',{role:'viewer'});
    await expectStatus(memberPath(owner),owner,400,'PUT',{role:'viewer'});
    await expectStatus(memberPath(owner),operator,400,'DELETE');
    await expectStatus(memberPath(operator),operator,400,'PUT',{role:'viewer'});
    await expectStatus(`${path}/members/unknown-user`,owner,404,'PUT',{role:'viewer'});
    await expectStatus(memberPath(viewer),owner,400,'PUT',{role:'owner'});
    await expectStatus(memberPath(viewer),owner,400,'PUT',{role:'editor',owner_id:viewer.id});
    await expectStatus(memberPath(viewer),owner,200,'PUT',{role:'viewer'});
    await expectStatus(memberPath(editor),operator,200,'PUT',{role:'editor'});
    for (const suffix of ['/overview','/collection-health','/web-history','/events','/evidence','/export','/privacy','/integration']) await expectStatus(path+suffix,viewer,200);
    assert.equal((await (await request(`${path}/integration`,viewer)).json()).canProvision,false);
    assert.equal((await (await request(`${path}/integration`,editor)).json()).canProvision,true);
    const projects=(await (await request('/api/projects',viewer)).json()).projects;
    assert.equal(projects.length,1);assert.equal(projects[0].id,project.id);assert.equal(projects[0].accessRole,'viewer');
    assert.equal(projects[0].permissions.manageKeys,false);
    for (const [who,method,suffix,body] of [
      [viewer,'PATCH','',{name:'Denied'}],[viewer,'PATCH','/privacy',{apiCollectionEnabled:false}],
      [viewer,'POST','/web',{}],[viewer,'POST','/keys/rotate',{}],[viewer,'DELETE','/keys'],
      [viewer,'GET','/members'],[viewer,'PUT',`/members/${outsider.id}`,{role:'editor'}],
      [viewer,'DELETE',`/members/${editor.id}`],[editor,'POST','/keys/rotate',{}],
      [editor,'DELETE','/keys'],[editor,'GET','/members'],[editor,'PUT',`/members/${outsider.id}`,{role:'viewer'}],
      [editor,'DELETE',`/members/${viewer.id}`],[editor,'POST','/approve',{}],[editor,'DELETE',''],
    ]) await expectStatus(path+suffix,who,403,method,body);
    for (const who of [viewer,editor]) {
      await expectStatus('/api/operator/read-keys',who,403);
      await expectStatus('/api/operator/read-keys',who,403,'POST',{});
      await expectStatus('/api/operator/comparison',who,403);
    }
    await expectStatus(path,editor,200,'PATCH',{name:'Editor configured'});
    await expectStatus(`${path}/privacy`,editor,200,'PATCH',{apiCollectionEnabled:false});
    await expectStatus(`${path}/privacy`,editor,200,'PATCH',{apiCollectionEnabled:true});
    const members=await (await expectStatus(`${path}/members`,owner,200)).json();
    assert.deepEqual(members.members.map(member=>member.role).sort(),['editor','owner','viewer']);
    assert.equal(members.members.find(member=>member.id===owner.id).name,'access-owner');
    for (const member of members.members) assert.deepEqual(Object.keys(member).sort(),member.role==='owner'?['id','name','role']:['createdAt','id','name','role']);
    assert.deepEqual((await service.db.query('SELECT key_hash,enrollment FROM projects WHERE id=$1',[project.id])).rows[0],before);
    assert.equal((await service.db.query('SELECT count(*) FROM records WHERE project_id=$1',[project.id])).rows[0].count,0);
    const foreign=(await (await expectStatus('/api/projects',outsider,201,'POST',{name:'Foreign',domain:'foreign.example'})).json()).project;
    await expectStatus(`/api/projects/${foreign.id}/overview`,viewer,404);
    await expectStatus(`/api/projects/${foreign.id}/members`,editor,404);
    await expectStatus(`/api/projects/${foreign.id}/keys/rotate`,editor,404,'POST',{});
    await expectStatus(memberPath(editor),owner,200,'PUT',{role:'viewer'});
    await expectStatus(path,editor,403,'PATCH',{name:'Downgraded'});
    await expectStatus(memberPath(editor),owner,200,'PUT',{role:'editor'});
    // Insert a deterministic revoke/downgrade between the middleware lookup and locked mutation.
    // This models the ordering of a committed concurrent membership change without a new DB engine.
    const transaction=service.db.transaction.bind(service.db);
    async function changedBeforeMutation(sql,params,action) {
      let intercepted=false;
      service.db.transaction=async work=>{
        service.db.transaction=transaction;intercepted=true;
        await transaction(async tx=>{
          await tx.query('SELECT id FROM projects WHERE id=$1 FOR UPDATE',[project.id]);
          await tx.query(sql,params);
        });
        return transaction(work);
      };
      try {await action();assert.equal(intercepted,true);} finally {service.db.transaction=transaction;}
    }
    await changedBeforeMutation('UPDATE project_members SET role=$3 WHERE project_id=$1 AND user_id=$2',[project.id,editor.id,'viewer'],()=>expectStatus(path,editor,403,'PATCH',{name:'Stale setting'}));
    await expectStatus(memberPath(editor),owner,200,'PUT',{role:'editor'});
    await changedBeforeMutation('DELETE FROM project_members WHERE project_id=$1 AND user_id=$2',[project.id,editor.id],()=>expectStatus(`${path}/privacy`,editor,404,'PATCH',{apiCollectionEnabled:false}));
    await expectStatus(memberPath(editor),owner,200,'PUT',{role:'editor'});
    await changedBeforeMutation('DELETE FROM project_members WHERE project_id=$1 AND user_id=$2',[project.id,editor.id],()=>expectStatus(`${path}/web`,editor,404,'POST',{}));
    assert.equal(provisions,0);
    const current=(await service.db.query('SELECT * FROM projects WHERE id=$1',[project.id])).rows[0];
    assert.equal(current.name,'Editor configured');assert.equal(current.api_collection_enabled,true);
    assert.equal((await readProjectPermissions(service.db,current,editor)).read,false);
    await expectStatus(`${path}/overview`,editor,404);
    assert.equal((await (await request('/api/projects',editor)).json()).projects.length,0);
    await expectStatus(memberPath(editor),owner,200,'PUT',{role:'editor'});
    await expectStatus(`${path}/web`,editor,200,'POST',{});assert.equal(provisions,1);
    await expectStatus(memberPath(viewer),owner,200,'DELETE');
    await expectStatus(memberPath(viewer),owner,200,'DELETE');
    await expectStatus(`${path}/overview`,viewer,404);
    await expectStatus(`${path}/privacy`,viewer,404,'PATCH',{apiCollectionEnabled:false});
    assert.equal((await (await request('/api/projects',viewer)).json()).projects.length,0);
    assert.deepEqual((await service.db.query('SELECT key_hash,enrollment FROM projects WHERE id=$1',[project.id])).rows[0],before);
    await expectStatus(`${path}/keys/rotate`,owner,200,'POST',{});
    await expectStatus(`${path}/keys`,operator,200,'DELETE');
    await expectStatus(path,owner,403,'DELETE');
    await expectStatus(path,operator,200,'DELETE');
    assert.equal((await service.db.query('SELECT count(*) FROM project_members WHERE project_id=$1',[project.id])).rows[0].count,0);
    await expectStatus(`${path}/members`,operator,404);
  } finally {
    await new Promise(resolve=>server.close(resolve));await service.close();
    await new Promise(resolve=>upstream.close(resolve));
    for (const name of envNames) {if(oldEnv[name]===undefined) delete process.env[name];else process.env[name]=oldEnv[name];}
  }
});

test('local demo membership resolves only controlled existing identities and never provisions identities', async () => {
  const service=await createApp({mode:'local-demo',seed:false});
  const server=service.app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  try {
    const login=await fetch(base+'/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:'tenant'})});
    const cookie=login.headers.get('set-cookie').split(';')[0];
    const request=(path,method,body)=>fetch(base+path,{method,headers:{Cookie:cookie,'Content-Type':'application/json'},...(body && {body:JSON.stringify(body)})});
    const created=await request('/api/projects','POST',{name:'Demo access',domain:'demo.example'});
    const {project}=await created.json();
    const path=`/api/projects/${project.id}/members`;
    assert.equal((await request(path+'/another-tenant','PUT',{role:'viewer'})).status,200);
    assert.equal((await request(path+'/invented-user','PUT',{role:'editor'})).status,404);
    assert.equal((await request(path+'/local-developer','PUT',{role:'editor'})).status,404);
    assert.equal((await request(path+'/demo-tenant','DELETE')).status,400);
    const members=await (await request(path,'GET')).json();
    assert.deepEqual(members.members.map(member=>[member.id,member.role]),[['demo-tenant','owner'],['another-tenant','viewer']]);
  } finally {
    await new Promise(resolve=>server.close(resolve));await service.close();
  }
});
