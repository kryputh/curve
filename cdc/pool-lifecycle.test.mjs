import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Asset, Networks } from "@stellar/stellar-sdk";
import { runtime } from "./runtime.mjs";

const raw = (s) => {
  const [whole, fraction = ""] = String(s).split(".");
  return BigInt(whole) * 10_000_000n + BigInt(fraction.padEnd(7, "0"));
};
const human = (n) => `${n / 10_000_000n}.${String(n % 10_000_000n).padStart(7, "0")}`;
const ceil = (a, b) => a / b + (a % b === 0n ? 0n : 1n);
function identity(asset) {
  const home = mkdtempSync(join(tmpdir(), "cdc-pool-"));
  process.env.CURVE_HOME = home;
  return { home, api: runtime("local", undefined, asset) };
}

test("two issued assets back LP shares and bidirectional constant-product swaps", {
  skip: process.env.CURVE_LOCAL !== "1",
}, async () => {
  const issuer = identity();
  const base = issuer.api.assets.id("POOLBASE");
  const quote = issuer.api.assets.id("POOLQUOTE");
  const owner = identity(base), provider = identity(), trader = identity();
  const people = [owner, provider, trader];
  await issuer.api.wallet("issuer-funding");
  for (const person of people) {
    await person.api.assets.trust(base, 10000);
    await person.api.assets.trust(quote, 10000);
    await issuer.api.assets.issue("POOLBASE", 1000, await person.api.account());
    await issuer.api.assets.issue("POOLQUOTE", 1000, await person.api.account());
  }
  await assert.rejects(async () => owner.api.liquiditypool("same-assets", { quote: base, fee: 30 }));
  await assert.rejects(async () => owner.api.liquiditypool("excessive-fee", { quote, fee: 101 }));
  const pool = await owner.api.liquiditypool("two-issued-assets", { quote, fee: 30 });
  const lp = await provider.api.join("provider", pool.id);
  const swapper = await trader.api.join("trader", pool.id);
  assert.equal(await pool.asset(), new Asset("POOLBASE", await issuer.api.account()).contractId(Networks.STANDALONE));
  assert.equal(await pool.quote_asset(), new Asset("POOLQUOTE", await issuer.api.account()).contractId(Networks.STANDALONE));
  assert.equal(await pool.fee(), 30);
  assert.equal(await pool.balance(), "0.0000000");
  await assert.rejects(async () => pool.swap(true, 1, "0.0000001"));
  await assert.rejects(async () => pool.deposit("0.0001000", "0.0001000", "0.0000001"));
  assert.equal(await pool.deposit(100, 100, "99.9999"), "99.9999000");
  assert.equal(await pool.supply(), "100.0000000");
  assert.equal(await pool.reserve(), "100.0000000");
  assert.equal(await pool.quote_reserve(), "100.0000000");
  await assert.rejects(async () => lp.deposit(1, 1, 2));
  assert.equal(await lp.deposit(10, 20, 10), "10.0000000");
  assert.equal(await lp.balance(), "10.0000000");
  assert.equal(await pool.balance(), "99.9999000");
  assert.equal(await swapper.balance(), "0.0000000");
  await assert.rejects(async () => swapper.withdraw(1, "0.0000001", "0.0000001"));
  await assert.rejects(async () => lp.withdraw("10.0000001", "0.0000001", "0.0000001"));

  async function conservation() {
    for (const [id, reserve] of [[base, await pool.reserve()], [quote, await pool.quote_reserve()]]) {
      let total = raw(reserve);
      for (const person of people) total += raw(await person.api.assets.balance(id));
      assert.equal(total, raw(3000), "wallet balances plus pool reserve conserve the issued asset");
    }
  }
  await conservation();
  for (const [baseIn, input] of [[true, "7.0000001"], [false, "3.0000007"]]) {
    const beforeBase = raw(await pool.reserve()), beforeQuote = raw(await pool.quote_reserve());
    const inputReserve = baseIn ? beforeBase : beforeQuote;
    const outputReserve = baseIn ? beforeQuote : beforeBase;
    const effective = raw(input) * 9970n / 10000n;
    const expected = effective * outputReserve / (inputReserve + effective);
    await assert.rejects(async () => swapper.swap(baseIn, input, human(expected + 1n)));
    assert.equal(raw(await pool.reserve()), beforeBase);
    assert.equal(raw(await pool.quote_reserve()), beforeQuote);
    assert.equal(await swapper.swap(baseIn, input, human(expected)), human(expected));
    const afterBase = raw(await pool.reserve()), afterQuote = raw(await pool.quote_reserve());
    assert.equal(afterBase, baseIn ? beforeBase + raw(input) : beforeBase - expected);
    assert.equal(afterQuote, baseIn ? beforeQuote - expected : beforeQuote + raw(input));
    assert(afterBase * afterQuote >= beforeBase * beforeQuote, "fees and downward rounding preserve the constant-product bound");
  }
  await assert.rejects(async () => swapper.swap(true, "0.0000001", "0.0000001"));
  await conservation();

  // An imbalanced, nonintegral deposit must round shares down and each spend up.
  const beforeBase = raw(await pool.reserve()), beforeQuote = raw(await pool.quote_reserve());
  const supply = raw(await pool.supply()), maxBase = raw("1.0000001"), maxQuote = raw(2);
  const minted = [maxBase * supply / beforeBase, maxQuote * supply / beforeQuote].reduce((a, b) => a < b ? a : b);
  const spentBase = ceil(minted * beforeBase, supply), spentQuote = ceil(minted * beforeQuote, supply);
  const lpBefore = raw(await lp.balance());
  assert.equal(await lp.deposit(human(maxBase), human(maxQuote), human(minted)), human(minted));
  assert.equal(raw(await pool.reserve()), beforeBase + spentBase);
  assert.equal(raw(await pool.quote_reserve()), beforeQuote + spentQuote);
  assert(spentBase <= maxBase && spentQuote <= maxQuote);
  assert.equal(raw(await lp.balance()), lpBefore + minted);
  await conservation();

  const burn = raw(await lp.balance());
  const reserveBase = raw(await pool.reserve()), reserveQuote = raw(await pool.quote_reserve());
  const totalShares = raw(await pool.supply());
  const baseOut = burn * reserveBase / totalShares, quoteOut = burn * reserveQuote / totalShares;
  await assert.rejects(async () => lp.withdraw(human(burn), human(baseOut + 1n), human(quoteOut)));
  await assert.rejects(async () => lp.withdraw(human(burn), human(baseOut), human(quoteOut + 1n)));
  assert.equal(await lp.withdraw(human(burn), human(baseOut), human(quoteOut)), human(baseOut));
  assert.equal(await lp.balance(), "0.0000000");
  assert.equal(raw(await pool.reserve()), reserveBase - baseOut);
  assert.equal(raw(await pool.quote_reserve()), reserveQuote - quoteOut);
  assert.equal(await pool.balance(), "99.9999000");
  await pool.withdraw(await pool.balance(), "0.0000001", "0.0000001");
  assert.equal(await pool.balance(), "0.0000000");
  assert.equal(await pool.supply(), "0.0001000");
  assert(raw(await pool.reserve()) > 0n && raw(await pool.quote_reserve()) > 0n);
  await conservation();
});
