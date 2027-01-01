import test from 'node:test';
import assert from 'node:assert/strict';
import {runtime} from './runtime.mjs';
import {direct} from './direct.mjs';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import recovered from './products/recovered.json' with {type:'json'};
import settlements from './products/settlements.json' with {type:'json'};
function identity(){process.env.CURVE_HOME=mkdtempSync(join(tmpdir(),'cdc-recovered-'));return runtime('local')}
const a=identity(),b=identity(),c=identity();
for(const kind of [...Object.keys(recovered),...Object.keys(settlements)]){
 test('deploy and reconnect '+kind,{skip:process.env.CURVE_LOCAL!=='1'},async()=>{
  const beneficiary=await b.account(),seller=await c.account();
  const values={beneficiary,seller,amount:'2',goal:'4',duration:'1 hour',capacity:2};
  const options=Object.fromEntries(direct[kind].fields.map(k=>[k,values[k]]));
  const first=await a[kind](kind,options);
  const second=await a[kind](kind,options);
  assert.equal(first.id,second.id);
  const guest=await b.join(kind,first.id);
  assert.equal(guest.id,first.id);
  assert.equal(guest.kind,kind);
 });
}
test('reimbursement rejects employee self approval and replay',{skip:process.env.CURVE_LOCAL!=='1'},async()=>{
const x=await a.reimbursement('claims',{beneficiary:await b.account(),amount:5});
const y=await b.join('claims',x.id);
await assert.rejects(x.file(1,2));await y.file(1,2);await assert.rejects(y.approve(1));await x.approve(1);await assert.rejects(x.approve(1));await assert.rejects(y.file(1,2));assert.equal(await x.balance(),'0.0000000');
});
test('bookkeeping reversals are balanced and single use',{skip:process.env.CURVE_LOCAL!=='1'},async()=>{
const x=await a.bookkeeping('books',{capacity:2});const y=await b.join('books',x.id);
await assert.rejects(y.post('entry',1,2,5));await x.post('entry',1,2,5);await assert.rejects(x.post('entry',1,2,5));await x.reverse('entry');await assert.rejects(x.reverse('entry'));assert.equal(await x.debits(1),await x.credits(1));
});
