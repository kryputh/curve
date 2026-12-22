import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {isActivityOwner,mountFirebaseAccounts} from '../server/firebase-accounts.mjs'

test('activity requires the signed-in provider ID, not a matching display name',()=>{
 const ids=new Set([createHash('sha256').update('google.com:123').digest('hex')])
 const firebase={sign_in_provider:'google.com',identities:{'google.com':['123']}}
 assert.equal(isActivityOwner({firebase},ids),true)
 assert.equal(isActivityOwner({firebase:{...firebase,sign_in_provider:'github.com'}},ids),false)
 assert.equal(isActivityOwner({name:'Kryputh',role:'operator'}),false)
})
test('activity refuses nonowners before reading data and never caches results',async()=>{
 let handler,reads=0
 const app={use(){},get(path,fn){if(path==='/api/owner/activity')handler=fn},put(){},post(){}}
 const data={signups:2,usernames:['alice','bob'],projects:[{name:'Orbit'}]}
 mountFirebaseAccounts(app,{query:async()=>({rows:++reads===1?data.usernames.map(username=>({username})):data.projects})})
 const res={set(k,v){assert.match(v,/no-store/)},sendStatus(code){this.status=code},json(body){this.body=body}}
 await handler({},res);assert.equal(res.status,401)
 await handler({firebaseUid:'x',user:{role:'operator'}},res);assert.equal(res.status,403)
 assert.equal(reads,0)
 await handler({firebaseUid:'x',activityOwner:true},res);assert.deepEqual(res.body,data)
})
