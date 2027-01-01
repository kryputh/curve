import test from 'node:test';
import assert from 'node:assert/strict';
import {Keypair} from '@stellar/stellar-sdk';
import {runtime} from './runtime.mjs';
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
function identity(){process.env.CURVE_HOME=mkdtempSync(join(tmpdir(),'cdc-stellar-'));return runtime('local')}
test('Stellar account data create update remove',{skip:process.env.CURVE_LOCAL!=='1'},async()=>{
const a=identity();await a.accounts.create(Keypair.random().publicKey(),'2');
assert.equal(await a.accounts.read('site'),null);await a.accounts.data('site','curve');assert.equal(await a.accounts.read('site'),'curve');await a.accounts.data('site',null);assert.equal(await a.accounts.read('site'),null);
});
test('claimable balances can only be claimed by named recipients once',{skip:process.env.CURVE_LOCAL!=='1'},async()=>{
const a=identity(),b=identity();await b.wallet('funding');const transfer=await a.claimables.send('XLM',2,await b.account());assert.match(transfer.balanceId,/^00000000[0-9a-f]{64}$/);await assert.rejects(a.claimables.claim(transfer.balanceId));await b.claimables.claim(transfer.balanceId);await assert.rejects(b.claimables.claim(transfer.balanceId));
});
test('conditional claim reverts to sender only after expiry',{skip:process.env.CURVE_LOCAL!=='1'},async()=>{
const a=identity(),b=identity();await b.wallet('funding');const until=String(Math.floor(Date.now()/1000)+15);const transfer=await a.claimables.send('XLM',1,await b.account(),until);await assert.rejects(a.claimables.claim(transfer.balanceId));while(Date.now()<Number(until)*1000+2000)await new Promise(r=>setTimeout(r,500));await assert.rejects(b.claimables.claim(transfer.balanceId));await a.claimables.claim(transfer.balanceId);
});
