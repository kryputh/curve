import {test,describe} from 'node:test';
import assert from 'node:assert/strict';
import {runtime} from './runtime.mjs';
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
function identity(){process.env.CURVE_HOME=mkdtempSync(join(tmpdir(),'cdc-settlement-'));return runtime('local')}
function check(kind,options,exercise){test(kind,async()=>{
 const a=identity(),b=identity(),c=identity();
 await b.wallet('funding');await c.wallet('funding');
 const me=await a.account(),beneficiary=await b.account(),seller=await c.account();
 const params=options({me,beneficiary,seller});const x=await a[kind](kind,params);
 const y=await b.join(kind,x.id),z=await c.join(kind,x.id);
 await exercise(x,y,z,{me,beneficiary,seller});
})}
describe('settlement lifecycles',{skip:process.env.CURVE_LOCAL!=='1',concurrency:2},()=>{
check('sponsorship',({beneficiary,seller})=>({beneficiary,seller,duration:'1 hour'}),async(x,y,z)=>{
 await assert.rejects(y.fund(5));await x.fund(5);await assert.rejects(x.authorize(1,2));await y.authorize(1,2);await assert.rejects(y.authorize(1,2));await assert.rejects(z.authorize(2,1));assert.equal(await x.payment(1),'2.0000000');assert.equal(await x.balance(),'3.0000000');
});
check('earnest',({seller})=>({seller,amount:2,goal:5,duration:'1 hour'}),async(x,y,z)=>{
 await assert.rejects(z.reserve());await x.reserve();await assert.rejects(y.complete());await assert.rejects(x.cancel());await z.cancel();assert.equal(await x.balance(),'0.0000000');assert.equal(await x.status(),3);await assert.rejects(x.complete());
});
check('inspectionpay',({seller})=>({seller,amount:3,duration:'1 hour'}),async(x,y,z)=>{
 await x.fund();await assert.rejects(z.release());await assert.rejects(y.decline());await x.decline();assert(await z.closed());assert.equal(await x.balance(),'0.0000000');await assert.rejects(x.release());
});
check('bounty',()=>({amount:4,duration:'1 hour'}),async(x,y,z,{beneficiary})=>{
 await x.fund();await y.submit('work');await assert.rejects(y.submit('other'));await assert.rejects(y.award(beneficiary));await x.award(beneficiary);assert.equal(await z.winner(),beneficiary);assert(await x.closed());assert.equal(await x.balance(),'0.0000000');await assert.rejects(x.award(beneficiary));
});
check('groupbuy',()=>({amount:2,capacity:2,duration:'1 hour'}),async(x,y,z)=>{
 await y.reserve();await assert.rejects(y.reserve());assert.equal(await x.balance(),'2.0000000');await z.reserve();assert(await x.complete());assert.equal(await x.balance(),'0.0000000');await assert.rejects(y.refund());await assert.rejects(z.reserve());
});
check('timebank',()=>({duration:'1 second'}),async(x,y,z,{beneficiary})=>{
 const id=await x.open(3);await assert.rejects(y.assign(id,beneficiary));await x.assign(id,beneficiary);await assert.rejects(x.redeem(id));await new Promise(r=>setTimeout(r,2000));await y.redeem(id);assert.equal(await z.balance(),'0.0000000');await assert.rejects(y.redeem(id));
});
});
