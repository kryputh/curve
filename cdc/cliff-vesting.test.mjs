import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Address, Keypair, nativeToScVal } from "@stellar/stellar-sdk";
import { runtime } from "./runtime.mjs";
import { connect } from "./chain.mjs";

const raw = (s) => {
  const [whole, fraction = ""] = String(s).split(".");
  return BigInt(whole) * 10_000_000n + BigInt(fraction.padEnd(7, "0"));
};
function identity() {
  const home = mkdtempSync(join(tmpdir(), "cdc-cliff-"));
  process.env.CURVE_HOME = home;
  return { home, api: runtime("local") };
}
async function fixture() {
  const issuer = identity(), owner = identity(), beneficiary = identity(), stranger = identity();
  const asset = issuer.api.assets.id("GRANT");
  await issuer.api.wallet("funding");
  for (const person of [owner, beneficiary, stranger]) await person.api.assets.trust(asset, 1000);
  await issuer.api.assets.issue("GRANT", 100, await owner.api.account());
  process.env.CURVE_HOME = owner.home;
  return { issuer: issuer.api, owner: runtime("local", undefined, asset), home: owner.home,
    beneficiary: beneficiary.api, stranger: stranger.api, asset,
    options: { beneficiary: await beneficiary.api.account(), amount: "10.0000001", duration: "40 seconds", cliff: "20 seconds" } };
}
async function after(deadline) {
  await new Promise(resolve => setTimeout(resolve, Math.max(1500, deadline.getTime() - Date.now() + 2500)));
}

test("cliff grant starts at exact funding, gates cumulative vesting, and pays the final raw unit", {
  skip: process.env.CURVE_LOCAL !== "1",
}, async () => {
  const f = await fixture();
  await assert.rejects(async () => f.owner.cliffvesting("cliff-too-long", { ...f.options, cliff: "41 seconds" }));
  await assert.rejects(async () => f.owner.cliffvesting("zero-cliff", { ...f.options, cliff: "0 seconds" }));
  await assert.rejects(async () => f.owner.cliffvesting("same-party", { ...f.options, beneficiary: await f.owner.account() }));
  await assert.rejects(async () => f.owner.cliffvesting("issuer-beneficiary", { ...f.options, beneficiary: await f.issuer.account() }));
  await assert.rejects(async () => f.owner.cliffvesting("too-large", { ...f.options, amount: "922337203685.4775808" }));
  const grant = await f.owner.cliffvesting("fixed-grant", f.options);
  const beneficiary = await f.beneficiary.join("fixed-grant", grant.id);
  const stranger = await f.stranger.join("fixed-grant", grant.id);
  assert.equal(await grant.owner(), await f.owner.account());
  assert.equal(await grant.recipient(), await f.beneficiary.account());
  assert.equal(await grant.status(), 0);
  assert.equal(await grant.total(), "10.0000001");
  assert.equal(await grant.claimed(), "0.0000000");
  assert.equal(await grant.available(), "0.0000000");
  assert.equal(await grant.remaining(), "0.0000000");
  assert.equal((await grant.start()).getTime(), 0);
  assert.equal((await grant.cliff()).getTime(), 0);
  assert.equal((await grant.end()).getTime(), 0);
  assert.equal(await grant.cliff_seconds(), 20);

  // Bypass runtime party checks to exercise the constructor issuer sentinel
  // protection itself, before any grant funding can lock assets.
  const assetContract = await grant.asset();
  const wasm = readFileSync(new URL("./products/cliffvesting.wasm", import.meta.url));
  const terms = { owner: await f.owner.account(), asset: assetContract,
    beneficiary: await f.issuer.account(), amount: "100000001", duration: 40, cliff: 20 };
  await assert.rejects(async () => f.owner.contract("raw-issuer-beneficiary", wasm, terms));
  await assert.rejects(async () => f.owner.contract("raw-issuer-owner", wasm, {
    ...terms, owner: await f.issuer.account(), beneficiary: await f.beneficiary.account(),
  }));
  await assert.rejects(async () => beneficiary.claim());
  await assert.rejects(async () => beneficiary.fund());
  await assert.rejects(async () => stranger.fund());
  await assert.rejects(async () => grant.claim());

  // A direct SAC transfer is a donation, not a new grant or a schedule start.
  const signer = Keypair.fromSecret(readFileSync(join(f.home, "local", "signer"), "utf8"));
  await connect("local").invoke(signer, assetContract, "transfer", [
    Address.fromString(await f.owner.account()).toScVal(),
    Address.fromString(grant.id).toScVal(), nativeToScVal(20_000_000n, { type: "i128" }),
  ]);
  assert.equal(await grant.balance(), "2.0000000");
  assert.equal(await grant.total(), "10.0000001");
  assert.equal(await grant.status(), 0);
  assert.equal((await grant.start()).getTime(), 0);
  await grant.fund();
  const start = await grant.start(), cliff = await grant.cliff(), end = await grant.end();
  assert.equal(cliff.getTime() - start.getTime(), 20_000);
  assert.equal(end.getTime() - start.getTime(), 40_000);
  assert.equal(await grant.status(), 1);
  assert.equal(await grant.balance(), "12.0000001");
  assert.equal(await grant.remaining(), "10.0000001");
  await assert.rejects(async () => grant.fund());
  await assert.rejects(async () => grant.claim());
  await assert.rejects(async () => beneficiary.claim());
  assert.equal(await grant.claimed(), "0.0000000");
  await after(cliff);
  const first = raw(await beneficiary.claim());
  const total = raw(await grant.total());
  assert(first >= total * 20n / 40n && first < total, "first claim catches up from funding and remains partial");
  assert(Array.from({ length: 20 }, (_, i) => total * BigInt(i + 20) / 40n).includes(first), "linear entitlement rounds down at an integer ledger second");
  assert.equal(raw(await grant.claimed()), first);
  assert.equal(raw(await grant.remaining()), total - first);
  assert.equal(raw(await f.beneficiary.assets.balance(f.asset)), first);
  await after(end);
  assert.equal(raw(await grant.available()), total - first);
  const final = raw(await beneficiary.claim());
  assert.equal(first + final, total);
  assert.equal(await grant.status(), 2);
  assert.equal(await grant.claimed(), "10.0000001");
  assert.equal(await grant.remaining(), "0.0000000");
  assert.equal(await grant.available(), "0.0000000");
  assert.equal(await f.beneficiary.assets.balance(f.asset), "10.0000001");
  assert.equal(await f.owner.assets.balance(f.asset), "87.9999999");
  assert.equal(await grant.balance(), "2.0000000", "donation is not claimable");
  await assert.rejects(async () => beneficiary.claim());
  await assert.rejects(async () => grant.fund());
  await assert.rejects(async () => stranger.claim());
});
