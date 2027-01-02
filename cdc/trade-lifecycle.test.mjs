import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtime } from "./runtime.mjs";

function identity() {
  const home = mkdtempSync(join(tmpdir(), "cdc-trade-"));
  process.env.CURVE_HOME = home;
  return { home, api: runtime("local") };
}
async function fixture() {
  const issuer = identity(), seller = identity(), buyer = identity(), stranger = identity();
  const base = issuer.api.assets.id("DELIVERY"), quote = issuer.api.assets.id("PAYMENT");
  await issuer.api.wallet("funding");
  for (const person of [seller, buyer, stranger]) {
    await person.api.assets.trust(base, 1000);
    await person.api.assets.trust(quote, 1000);
  }
  await issuer.api.assets.issue("DELIVERY", 100, await seller.api.account());
  await issuer.api.assets.issue("PAYMENT", 20, await buyer.api.account());
  process.env.CURVE_HOME = seller.home;
  const selected = runtime("local", undefined, base);
  return { seller: selected, buyer: buyer.api, stranger: stranger.api, issuer: issuer.api, base, quote,
    options: { beneficiary: await buyer.api.account(), quote, amount: "10.0000001", goal: 25, duration: "5 minutes" } };
}
const integration = (name, work) => test(name,
  { skip: process.env.CURVE_LOCAL !== "1" }, async () => work(await fixture()));
async function after(deadline) {
  await new Promise(resolve => setTimeout(resolve, Math.max(2000, deadline.getTime() - Date.now() + 3000)));
}

integration("atomic trade restricts roles and exchanges two issued assets with full rollback", async (f) => {
  await assert.rejects(async () => f.seller.atomictrade("same-assets", { ...f.options, quote: f.base }));
  await assert.rejects(async () => f.seller.atomictrade("same-party", { ...f.options, beneficiary: await f.seller.account() }));
  await assert.rejects(async () => f.seller.atomictrade("issuer-party", { ...f.options, beneficiary: await f.issuer.account() }));
  await assert.rejects(async () => f.seller.atomictrade("amount-overflow", { ...f.options, amount: "922337203685.4775808" }));
  await assert.rejects(async () => f.seller.atomictrade("price-overflow", { ...f.options, goal: "922337203685.4775808" }));
  const offer = await f.seller.atomictrade("delivery-payment", f.options);
  const buyer = await f.buyer.join("delivery-payment", offer.id);
  const stranger = await f.stranger.join("delivery-payment", offer.id);
  assert.equal(await offer.owner(), await f.seller.account());
  assert.equal(await offer.counterparty(), await f.buyer.account());
  assert.notEqual(await offer.asset(), await offer.quote_asset());
  assert.equal(await offer.amount(), "10.0000001");
  assert.equal(await offer.price(), "25.0000000");
  assert.equal(await offer.status(), 0);
  assert.equal(await offer.balance(), "0.0000000");
  await assert.rejects(async () => buyer.accept());
  await assert.rejects(async () => buyer.fund());
  await assert.rejects(async () => stranger.fund());
  await assert.rejects(async () => offer.cancel());
  await offer.fund();
  assert.equal(await offer.status(), 1);
  assert.equal(await offer.balance(), "10.0000001");
  await assert.rejects(async () => offer.fund());
  await assert.rejects(async () => offer.accept());
  await assert.rejects(async () => stranger.accept());
  await assert.rejects(async () => buyer.cancel());
  // Insufficient quote funds must preserve the escrow and funded state.
  await assert.rejects(async () => buyer.accept());
  assert.equal(await offer.status(), 1);
  assert.equal(await offer.balance(), "10.0000001");
  assert.equal(await f.buyer.assets.balance(f.quote), "20.0000000");
  assert.equal(await f.seller.assets.balance(f.quote), "0.0000000");
  await f.issuer.assets.issue("PAYMENT", 5, await f.buyer.account());
  // Force the second transfer to fail after the quote payment executes: the
  // receiving base trustline is smaller than the promised delivery.
  await f.buyer.assets.trust(f.base, 5);
  await assert.rejects(async () => buyer.accept());
  assert.equal(await offer.status(), 1);
  assert.equal(await offer.balance(), "10.0000001");
  assert.equal(await f.buyer.assets.balance(f.base), "0.0000000");
  assert.equal(await f.buyer.assets.balance(f.quote), "25.0000000");
  assert.equal(await f.seller.assets.balance(f.quote), "0.0000000");
  await f.buyer.assets.trust(f.base, 1000);
  await buyer.accept();
  assert.equal(await offer.status(), 2);
  assert.equal(await offer.balance(), "0.0000000");
  assert.equal(await offer.quote_balance(), "0.0000000");
  assert.equal(await f.seller.assets.balance(f.base), "89.9999999");
  assert.equal(await f.buyer.assets.balance(f.base), "10.0000001");
  assert.equal(await f.seller.assets.balance(f.quote), "25.0000000");
  assert.equal(await f.buyer.assets.balance(f.quote), "0.0000000");
  await assert.rejects(async () => buyer.accept());
  await assert.rejects(async () => offer.fund());
  await assert.rejects(async () => offer.cancel());
});

integration("expired atomic offers refund only their owner and close once", async (f) => {
  const funded = await f.seller.atomictrade("funded-expiry", { ...f.options, amount: 10, duration: "40 seconds" });
  await funded.fund();
  await assert.rejects(async () => funded.cancel());
  const unfunded = await f.seller.atomictrade("unfunded-expiry", { ...f.options, amount: 10, duration: "20 seconds" });
  await assert.rejects(async () => unfunded.cancel());
  const buyer = await f.buyer.join("funded-expiry", funded.id);
  const stranger = await f.stranger.join("unfunded-expiry", unfunded.id);
  const expires = await funded.expires();
  assert(expires instanceof Date);
  await after(new Date(Math.max(expires.getTime(), (await unfunded.expires()).getTime())));
  await assert.rejects(async () => buyer.accept());
  await assert.rejects(async () => buyer.cancel());
  await assert.rejects(async () => stranger.cancel());
  await assert.rejects(async () => unfunded.fund());
  assert.equal(await funded.status(), 1);
  assert.equal(await funded.balance(), "10.0000000");
  assert.equal(await f.seller.assets.balance(f.base), "90.0000000");
  await funded.cancel();
  await unfunded.cancel();
  assert.equal(await funded.status(), 3);
  assert.equal(await unfunded.status(), 3);
  assert.equal(await funded.balance(), "0.0000000");
  assert.equal(await unfunded.balance(), "0.0000000");
  assert.equal(await f.seller.assets.balance(f.base), "100.0000000");
  assert.equal(await f.buyer.assets.balance(f.base), "0.0000000");
  assert.equal(await f.buyer.assets.balance(f.quote), "20.0000000");
  assert.equal(await f.seller.assets.balance(f.quote), "0.0000000");
  await assert.rejects(async () => funded.cancel());
  await assert.rejects(async () => unfunded.cancel());
  await assert.rejects(async () => funded.fund());
  await assert.rejects(async () => unfunded.fund());
  await assert.rejects(async () => buyer.accept());
});
