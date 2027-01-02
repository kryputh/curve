import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runtime } from "./runtime.mjs";
import { parseAsset } from "./native.mjs";
import { promotionRules } from "./promotion.mjs";
import { Keypair } from "@stellar/stellar-sdk";
function identity() {
  const home = mkdtempSync(join(tmpdir(), "cdc-currency-"));
  process.env.CURVE_HOME = home;
  return { home, api: runtime("local") };
}
test("asset identifiers require an issuer and validated address", () => {
  assert(parseAsset("XLM").isNative());
  for (const id of ["USDC", "USDC:bad", "XLM:bad", ""])
    assert.throws(() => parseAsset(id));
});
test(
  "one selected Stellar asset powers wallets and escrow without mixing XLM",
  { skip: process.env.CURVE_LOCAL !== "1" },
  async () => {
    const issuer = identity(),
      owner = identity(),
      recipient = identity();
    const id = issuer.api.assets.id("CRED");
    await issuer.api.wallet("funding");
    await owner.api.assets.trust(id, 1000);
    await recipient.api.assets.trust(id, 1000);
    await issuer.api.assets.issue("CRED", 50, await owner.api.account());
    process.env.CURVE_HOME = owner.home;
    const { default: CDC } = await import("./index.mjs");
    const selected = CDC.usingAsset(id);
    const wallet = await selected.wallet("stable", { limit: 5 });
    await wallet.deposit(10);
    await wallet.withdraw(2);
    await wallet.send(3, await recipient.api.account());
    assert.equal(await wallet.balance(), "5.0000000");
    assert.equal(await owner.api.assets.balance(id), "42.0000000");
    assert.equal(await recipient.api.assets.balance(id), "3.0000000");
    assert.equal((await selected.wallet("stable", { limit: 5 })).id, wallet.id);
    await assert.rejects(CDC.wallet("stable", { limit: 5 }), /different rules/);
    const sale = await selected.escrow("sale", {
      seller: await recipient.api.account(),
      amount: 2,
      duration: "1 hour",
    });
    await sale.fund();
    await sale.release();
    assert.equal(await recipient.api.assets.balance(id), "5.0000000");
    assert.equal(await owner.api.assets.balance(id), "40.0000000");
    const guest = await recipient.api.join("stable", wallet.id);
    await assert.rejects(guest.withdraw(1));
    assert.equal(await guest.balance(), "5.0000000");
    const { request } = await import("./bridge.mjs");
    const response = await request({
      op: "create",
      kind: "wallet",
      name: "bridge-currency",
      options: {},
      asset: id,
    });
    await request({
      op: "call",
      name: "bridge-currency",
      action: "deposit",
      params: ["1"],
    });
    assert.equal(
      await request({ op: "call", name: "bridge-currency", action: "balance" }),
      "1.0000000",
    );
    assert(response.id.startsWith("C"));
  },
);

test("Mainnet asset mapping is explicit and leaves the Testnet configuration intact", () => {
  const source = "USD:" + Keypair.random().publicKey(),
    target = "USD:" + Keypair.random().publicKey();
  const rules = { kind: "wallet", assetId: source };
  assert.throws(() => promotionRules(rules), /explicitly/);
  assert.deepEqual(promotionRules(rules, { asset: target }), {
    kind: "wallet",
    assetId: target,
  });
  assert.equal(rules.assetId, source);
  assert.throws(() => promotionRules(rules, { asset: "USD" }));
  assert.throws(() => promotionRules(rules, { unsupported: true }));
  assert.deepEqual(promotionRules({ kind: "wallet" }), { kind: "wallet" });
});

test("Mainnet collateral mapping requires an explicit issuer independently of principal", () => {
  const credit = (code) => code + ":" + Keypair.random().publicKey();
  const asset = credit("DEBT"), quote = credit("PLEDGE");
  const mappedAsset = credit("DEBT"), mappedQuote = credit("PLEDGE");
  const rules = Object.freeze({ kind: "securedloan", assetId: asset, quote,
    amount: "100000000", goal: "200000000", interest: 250 });
  assert.throws(() => promotionRules(rules), /asset explicitly/);
  assert.throws(() => promotionRules(rules, { asset: mappedAsset }), /quote asset explicitly/);
  assert.throws(() => promotionRules(rules, { quote: mappedQuote }), /asset explicitly/);
  assert.deepEqual(promotionRules(rules, { asset: mappedAsset, quote: mappedQuote }), {
    ...rules, assetId: mappedAsset, quote: mappedQuote,
  });
  assert.equal(rules.assetId, asset);
  assert.equal(rules.quote, quote);
  assert.deepEqual(promotionRules({ kind: "securedloan", quote }, { quote: mappedQuote }), {
    kind: "securedloan", quote: mappedQuote,
  });
  assert.deepEqual(promotionRules(rules, { asset: mappedAsset, quote: "XLM" }), {
    ...rules, assetId: mappedAsset, quote: "XLM",
  });
});

test("Mainnet XLM collateral is retained and irrelevant or invalid quote overrides fail", () => {
  const credit = "PLEDGE:" + Keypair.random().publicKey();
  const native = { kind: "securedloan", quote: "XLM" };
  assert.deepEqual(promotionRules(native), native);
  assert.deepEqual(promotionRules(native, { quote: "XLM" }), native);
  assert.deepEqual(promotionRules(native, { quote: credit }), { ...native, quote: credit });
  for (const rules of [{ kind: "wallet" }, { kind: "wallet", assetId: "XLM" }]) {
    assert.throws(() => promotionRules(rules, { quote: credit }), /second asset/);
    assert.throws(() => promotionRules(rules, { quote: "XLM" }), /second asset/);
  }
  for (const quote of ["PLEDGE", "PLEDGE:bad", "", null, 42])
    assert.throws(() => promotionRules(native, { quote }));
  assert.throws(() => promotionRules(native, { quote: credit, unsupported: true }));
});

test('Mainnet exposes direct constructors only after explicit opt-in',async()=>{
 const names=['CURVE_ENABLE_MAINNET','CURVE_MAINNET_RPC','CURVE_MAINNET_ADDRESS','CURVE_MAINNET_SECRET'];
 const old=Object.fromEntries(names.map(k=>[k,process.env[k]]));
 const {default:CDC}=await import('./index.mjs');
 try{
  delete process.env.CURVE_ENABLE_MAINNET;assert.throws(()=>CDC.mainnet(),/disabled/);
  const signer=Keypair.random();process.env.CURVE_ENABLE_MAINNET='YES';process.env.CURVE_MAINNET_RPC='https://example.invalid/rpc';process.env.CURVE_MAINNET_ADDRESS=signer.publicKey();process.env.CURVE_MAINNET_SECRET=signer.secret();
  const live=CDC.mainnet();assert.equal(typeof live.vault,'function');assert.equal(typeof live.escrow,'function');assert.equal(await live.account(),signer.publicKey());assert.throws(()=>live.usingAsset('USD'));
  const selected=live.usingAsset('USD:'+Keypair.random().publicKey());assert.equal(typeof selected.wallet,'function');assert.equal(await selected.account(),signer.publicKey());
 }finally{for(const k of names)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]}
});
