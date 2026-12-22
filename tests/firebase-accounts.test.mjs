import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {PGlite} from '@electric-sql/pglite';
import {initializeAccounts} from '../server/accounts.mjs';
import {mountFirebaseAccounts,browserOrigin} from '../server/firebase-accounts.mjs';

test('provider identities have isolated, durable profiles and fixed tenant roles',async()=>{
 const db=new PGlite();
 await initializeAccounts(db);
 const app=express();
 app.use((req,res,next)=>{if(!browserOrigin(req,res,next))next()});
 app.use(express.json({limit:'512kb'}));
 mountFirebaseAccounts(app,db,async token=>{
   if(token==='bad')throw Error();
   return {uid:token,firebase:{sign_in_provider:token==='first'?'google.com':'github.com'}};
 });
 const server=app.listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/api/auth/profile';
 const headers={Origin:'https://curvein.web.app','Content-Type':'application/json'};
 const call=(token,data)=>fetch(url,{method:data?'POST':'GET',headers:{...headers,'X-Curve-Identity':token},body:JSON.stringify(data)});
 const details={username:'CurveTeam',goal:'both',referral:'skip',role:'operator'};
 try{
   const preflight=await fetch(url,{method:'OPTIONS',headers});
   assert.equal(preflight.headers.get('access-control-allow-origin'),headers.Origin);
   assert.equal((await call('bad')).status,401);
   assert.equal((await (await call('first')).json()).user,null);
   assert.equal((await call('first',{...details,goal:'unknown'})).status,400);
   const {user}=await (await call('first',details)).json();
   assert.equal(user.role,'tenant');
   assert.equal(user.name,'curveteam');
   assert.equal((await call('second',details)).status,409);
   assert.equal((await call('second',{...details,username:'another'})).status,201);
   const putPhoto=(token,photo)=>fetch(url+'/photo',{method:'PUT',headers:{...headers,'X-Curve-Identity':token},body:JSON.stringify({photo})});
   const photo='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';
   assert.equal((await putPhoto('bad',photo)).status,401);
   assert.equal((await putPhoto('first','data:image/svg+xml,<svg/>')).status,400);
   assert.equal((await putPhoto('first',photo+'A'.repeat(160000))).status,400);
   assert.equal((await putPhoto('first',photo)).status,200);
   assert.equal((await (await call('first')).json()).photo,photo);
   assert.equal((await (await call('second')).json()).photo,null);
   assert.equal((await putPhoto('first',null)).status,200);
   assert.equal((await (await call('first')).json()).photo,null);
   assert.deepEqual((await (await call('first')).json()).user,user);
   assert.deepEqual((await db.query('SELECT goal,referral FROM account_profiles WHERE account_id=$1',[user.id])).rows,[{goal:'both',referral:'skip'}]);
 }finally{server.close();await db.close()}
});
