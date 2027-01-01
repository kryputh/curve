import test from 'node:test';
import assert from 'node:assert/strict';
import {runtime} from './runtime.mjs';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
function identity(){process.env.CURVE_HOME=mkdtempSync(join(tmpdir(),'cdc-events-'));return runtime('local')}
const a=identity(),b=identity();
const check=(name,fn)=>test(name,{skip:process.env.CURVE_LOCAL!=='1'},fn);
check('recording needs consent for the exact published version',async()=>{
 const x=await a.recording('recording',{beneficiary:await b.account()}),y=await b.join('recording',x.id);
 const v=await x.propose('ipfs:one');await assert.rejects(x.publish(v));await assert.rejects(y.approve(v,'ipfs:other'));await y.approve(v,'ipfs:one');await x.publish(v);assert(await y.released());await y.withdraw(v,true);assert.equal(await x.released(),false);
});
check('wristband rejects duplicate scans and retired entries',async()=>{
 const who=await a.account(), x=await a.wristband('bands',{beneficiary:await b.account(),capacity:2}),y=await b.join('bands',x.id);
 await x.issue(who);await assert.rejects(x.scan(who,true));await y.scan(who,true);await assert.rejects(y.scan(who,true));await y.scan(who,false);await x.retire(who);await assert.rejects(y.scan(who,true));assert.equal(await y.occupancy(),0);
});
check('seating swaps need consent and freeze prevents a later swap',async()=>{
 const me=await a.account(), other=await b.account();const x=await a.seating('seats',{capacity:2}),y=await b.join('seats',x.id);
 await x.assign(me,1);await x.assign(other,2);await assert.rejects(y.accept(me,1));await x.offer(other);await y.accept(me,1);assert.equal(await x.holder(1),other);await x.freeze();await assert.rejects(y.offer(me));
});
check('group entry conserves admission capacity',async()=>{
 const me=await a.account(),x=await a.groupentry('groups',{beneficiary:await b.account(),capacity:2}),y=await b.join('groups',x.id);
 await x.issue(me,2);await assert.rejects(x.issue(me,1));await y.admit(me,1);await assert.rejects(y.admit(me,2));await x.release(me,1);assert.equal(await x.admitted(),1);assert.equal(await x.free(),1);
});
check('milestones require contractor submission and owner approval for every payout',async()=>{
const x=await a.milestones('deliverables',{seller:await b.account(),amount:2,capacity:2,duration:'1 hour'}),y=await b.join('deliverables',x.id);
await x.fund();await assert.rejects(x.submit(1));await y.submit(1);await assert.rejects(y.review(1,true));await x.review(1,false);await y.submit(1);await x.review(1,true);await assert.rejects(y.submit(1));await y.submit(2);await x.review(2,true);assert(await y.closed());assert.equal(await y.balance(),'0.0000000');
});
