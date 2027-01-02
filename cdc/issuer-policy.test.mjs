import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Keypair,Networks} from '@stellar/stellar-sdk';
import {runtime} from './runtime.mjs';

test('two-asset agreements reject issuer parties before funding or deployment', async () => {
  const old=process.env.CURVE_HOME,home=mkdtempSync(join(tmpdir(),'cdc-issuer-policy-'));
  process.env.CURVE_HOME=home;
  const external=Keypair.random().publicKey();
  const forbidden=()=>assert.fail('Issuer validation must precede network mutations');
  const chain={network:Networks.TESTNET,fund:forbidden,deploy:forbidden,ensureNative:forbidden,ensureAsset:forbidden};
  try {
    const api=runtime('testnet',chain),owner=await api.account();
    const options={beneficiary:external,quote:'COLL:'+owner,amount:10,goal:20,duration:'1 day'};
    await assert.rejects(api.atomictrade('own-quote',options),/issuer/);
    await assert.rejects(api.securedloan('own-pledge',{...options,interest:0}),/issuer/);
    await assert.rejects(api.securedloan('borrower-issuer',{...options,quote:'COLL:'+external,interest:0}),/issuer/);
    const issued=runtime('testnet',chain,'BASE:'+owner);
    await assert.rejects(issued.securedloan('own-principal',{...options,quote:'COLL:'+external,interest:0}),/issuer/);
  } finally {
    if(old===undefined)delete process.env.CURVE_HOME;else process.env.CURVE_HOME=old;
    rmSync(home,{recursive:true,force:true});
  }
});
