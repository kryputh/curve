import test from 'node:test';
import assert from 'node:assert/strict';
import CDC, { sectors } from './index.mjs';
import { createSectorCatalog } from './sector-api.mjs';
import { localNetworkURL } from './local-network.mjs';

test('sector discovery preserves coverage and rejects invalid filters', () => {
  assert.equal(CDC.sectors,sectors);
  const lending=sectors.get('lending');
  assert(Object.isFrozen(lending.subsectors[0].usecases));
  assert.throws(()=>{lending.assessment='complete'},TypeError);
  assert.throws(()=>sectors.get('__proto__'));
  assert.throws(()=>sectors.find({priority:'P3'}));
  assert.throws(()=>sectors.find({coverage:'complete'}));
  assert.throws(()=>sectors.find({sector:'missing'}));
  assert.throws(()=>sectors.find({limit:1}));
  for(const u of sectors.find({sector:'lending',coverage:'gap'})) {
    assert.equal(u.sector,'lending'); assert.equal(u.coverage,'gap');
    assert.deepEqual(u.implementations,[]);
  }
});

test('sector constructors use the selected runtime without deploying during discovery', async () => {
  const calls=[];
  const scoped=createSectorCatalog({securedloan:(...args)=>calls.push(args)});
  assert.deepEqual(calls,[]);
  const lending=scoped.contracts('lending');
  assert.deepEqual(Object.keys(lending),['securedloan']);
  lending.securedloan('business',{amount:10});
  assert.deepEqual(calls,[['business',{amount:10}]]);
  const asset=CDC.usingAsset('XLM');
  assert.equal(asset.sectors.contracts('wallets').budget,asset.budget);
  assert.equal(sectors.contracts('lending').securedloan,CDC.securedloan);
});

test('private ledger ports remain loopback addresses and validate input', () => {
  const previous=process.env.CURVE_LOCAL_PORT;
  try {
    delete process.env.CURVE_LOCAL_PORT;
    assert.equal(localNetworkURL(),'http://127.0.0.1:8000');
    process.env.CURVE_LOCAL_PORT='18000';
    assert.equal(localNetworkURL(),'http://127.0.0.1:18000');
    for(const bad of ['0','65536','abc','8000/path','-1','1.5','08000']) {
      process.env.CURVE_LOCAL_PORT=bad; assert.throws(()=>localNetworkURL());
    }
  } finally {if(previous===undefined)delete process.env.CURVE_LOCAL_PORT;else process.env.CURVE_LOCAL_PORT=previous;}
});
