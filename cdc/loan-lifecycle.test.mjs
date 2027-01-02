import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtime } from "./runtime.mjs";
import { Asset, Networks } from "@stellar/stellar-sdk";

function identity() {
  const home = mkdtempSync(join(tmpdir(), "cdc-loan-"));
  process.env.CURVE_HOME = home;
  return { home, api: runtime("local") };
}

async function fixture() {
  const issuer = identity(), lender = identity(), borrower = identity(), stranger = identity();
  const principal = issuer.api.assets.id("DEBT"), collateral = issuer.api.assets.id("PLEDGE");
  await issuer.api.wallet("funding");
  for (const person of [lender, borrower, stranger]) {
    await person.api.assets.trust(principal, 1000);
    await person.api.assets.trust(collateral, 1000);
  }
  await issuer.api.assets.issue("DEBT", 100, await lender.api.account());
  await issuer.api.assets.issue("DEBT", 10, await borrower.api.account());
  await issuer.api.assets.issue("PLEDGE", 20, await borrower.api.account());
  process.env.CURVE_HOME = lender.home;
  const selected = runtime("local", undefined, principal);
  const options = {
    beneficiary: await borrower.api.account(), quote: collateral,
    amount: "10.0000001", goal: "25", interest: 333, duration: "5 minutes",
  };
  return { issuer: issuer.api, lender: selected, borrower: borrower.api, stranger: stranger.api,
    principal, collateral, options };
}

const integration = (name, work) => test(name,
  { skip: process.env.CURVE_LOCAL !== "1" }, async () => work(await fixture()));

async function after(deadline) {
  await new Promise((resolve) => setTimeout(resolve, Math.max(2000, deadline.getTime() - Date.now() + 3000)));
}

integration("secured loan locks collateral atomically and conserves exact repayment", async (f) => {
  await assert.rejects(async () => f.lender.securedloan("same-asset", { ...f.options, quote: f.principal }));
  await assert.rejects(async () => f.lender.securedloan("same-party", {
    ...f.options, beneficiary: await f.lender.account(),
  }));
  const selfCollateral = f.lender.assets.id("SELF");
  await assert.rejects(async () => f.lender.securedloan("lender-is-issuer", {
    ...f.options, quote: selfCollateral,
  }));
  await assert.rejects(async () => f.lender.securedloan("borrower-is-issuer", {
    ...f.options, beneficiary: await f.issuer.account(),
  }));
  // Bypass the product runtime's issuer policy to exercise the WASM guard too.
  const contractAsset = (id) => {
    const [code, issuer] = id.split(":");
    return new Asset(code, issuer).contractId(Networks.STANDALONE);
  };
  const wasm = readFileSync(new URL("./products/securedloan.wasm", import.meta.url));
  const rawTerms = {
    owner: await f.lender.account(), asset: contractAsset(f.principal),
    beneficiary: await f.borrower.account(), quote: contractAsset(f.collateral),
    amount: "100000000", goal: "200000000", interest: 0, duration: 300,
  };
  // The fixture's existing collateral issuer doubles as this loan's lender.
  await assert.rejects(async () => f.lender.contract("raw-lender-issuer", wasm, {
    ...rawTerms, owner: await f.issuer.account(),
  }));
  await assert.rejects(async () => f.lender.contract("raw-borrower-issuer", wasm, {
    ...rawTerms, beneficiary: await f.issuer.account(),
  }));
  assert.equal(await f.lender.assets.balance(f.principal), "100.0000000");
  assert.equal(await f.borrower.assets.balance(f.collateral), "20.0000000");
  await assert.rejects(async () => f.lender.securedloan("excess-interest", { ...f.options, interest: 10_001 }));
  await assert.rejects(async () => f.lender.securedloan("excess-repayment", {
    ...f.options, amount: "922337203685.4775807", interest: 1,
  }));
  const loan = await f.lender.securedloan("repayment", f.options);
  const borrower = await f.borrower.join("repayment", loan.id);
  const stranger = await f.stranger.join("repayment", loan.id);
  assert.equal(await loan.principal(), "10.0000001");
  assert.equal(await loan.collateral(), "25.0000000");
  assert.equal(await loan.repayment(), "10.3330001");
  assert.equal(await loan.interest_bps(), 333);
  assert.notEqual(await loan.asset(), await loan.collateral_asset());
  await assert.rejects(async () => borrower.borrow());
  await assert.rejects(async () => borrower.fund());
  await assert.rejects(async () => stranger.fund());
  assert.equal(await loan.status(), 0);
  await loan.fund();
  assert.equal(await loan.balance(), "10.0000001");
  await assert.rejects(async () => loan.fund());
  await assert.rejects(async () => loan.borrow());
  await assert.rejects(async () => stranger.borrow());
  // Insufficient collateral must roll back both the state change and principal release.
  await assert.rejects(async () => borrower.borrow());
  assert.equal(await loan.status(), 1);
  assert.equal(await loan.balance(), "10.0000001");
  assert.equal(await loan.collateral_balance(), "0.0000000");
  assert.equal(await f.borrower.assets.balance(f.principal), "10.0000000");
  await f.issuer.assets.issue("PLEDGE", 5, await f.borrower.account());
  await borrower.borrow();
  assert.equal(await loan.status(), 2);
  assert.equal(await loan.balance(), "0.0000000");
  assert.equal(await loan.collateral_balance(), "25.0000000");
  assert.equal(await f.borrower.assets.balance(f.principal), "20.0000001");
  assert.equal(await f.borrower.assets.balance(f.collateral), "0.0000000");
  await assert.rejects(async () => borrower.borrow());
  await assert.rejects(async () => loan.cancel());
  await assert.rejects(async () => loan.seize());
  await assert.rejects(async () => loan.repay());
  await assert.rejects(async () => stranger.repay());
  assert.equal(await loan.collected(), false);
  assert.equal(await loan.collectable(), "0.0000000");
  await assert.rejects(async () => loan.collect());
  await borrower.repay();
  assert.equal(await loan.status(), 3);
  assert.equal(await loan.collateral_balance(), "0.0000000");
  assert.equal(await loan.balance(), "10.3330001");
  assert.equal(await loan.collectable(), "10.3330001");
  assert.equal(await loan.collected(), false);
  assert.equal(await f.lender.assets.balance(f.principal), "89.9999999");
  await assert.rejects(async () => borrower.collect());
  await assert.rejects(async () => stranger.collect());
  await loan.collect();
  assert.equal(await loan.status(), 3);
  assert.equal(await loan.balance(), "0.0000000");
  assert.equal(await loan.collectable(), "0.0000000");
  assert.equal(await loan.collected(), true);
  assert.equal(await f.lender.assets.balance(f.principal), "100.3330000");
  assert.equal(await f.borrower.assets.balance(f.principal), "9.6670000");
  assert.equal(await f.borrower.assets.balance(f.collateral), "25.0000000");
  assert.equal(await f.lender.assets.balance(f.collateral), "0.0000000");
  await assert.rejects(async () => borrower.repay());
  await assert.rejects(async () => loan.seize());
  await assert.rejects(async () => loan.fund());
  await assert.rejects(async () => loan.collect());
});

integration("secured loan repayment cannot be blocked by a lender's restricted trustline", async (f) => {
  const loan = await f.lender.securedloan("restricted-lender", {
    ...f.options, amount: 10, goal: 20, interest: 250,
  });
  const borrower = await f.borrower.join("restricted-lender", loan.id);
  await loan.fund();
  await borrower.borrow();
  assert.equal(await f.lender.assets.balance(f.principal), "90.0000000");
  // The lender can refuse incoming principal but cannot prevent repayment.
  await f.lender.assets.trust(f.principal, 90);
  await borrower.repay();
  assert.equal(await loan.status(), 3);
  assert.equal(await loan.balance(), "10.2500000");
  assert.equal(await loan.collateral_balance(), "0.0000000");
  assert.equal(await loan.collectable(), "10.2500000");
  assert.equal(await f.borrower.assets.balance(f.collateral), "20.0000000");
  assert.equal(await f.borrower.assets.balance(f.principal), "9.7500000");
  await assert.rejects(async () => loan.seize());
  await assert.rejects(async () => loan.collect());
  assert.equal(await loan.collected(), false);
  assert.equal(await loan.collectable(), "10.2500000");
  assert.equal(await loan.balance(), "10.2500000");
  assert.equal(await f.lender.assets.balance(f.principal), "90.0000000");
  await f.lender.assets.trust(f.principal, 1000);
  await loan.collect();
  assert.equal(await loan.status(), 3);
  assert.equal(await loan.collected(), true);
  assert.equal(await loan.collectable(), "0.0000000");
  assert.equal(await loan.balance(), "0.0000000");
  assert.equal(await f.lender.assets.balance(f.principal), "100.2500000");
  await assert.rejects(async () => loan.collect());
  await assert.rejects(async () => borrower.repay());
  await assert.rejects(async () => loan.seize());
});

integration("secured loan overdue collateral is lender-only and cannot be seized twice", async (f) => {
  const loan = await f.lender.securedloan("overdue", {
    ...f.options, amount: 10, goal: 20, interest: 0, duration: "25 seconds",
  });
  const borrower = await f.borrower.join("overdue", loan.id);
  const stranger = await f.stranger.join("overdue", loan.id);
  await loan.fund();
  await borrower.borrow();
  const due = await loan.due();
  assert(due instanceof Date && due.getTime() > 0);
  await assert.rejects(async () => loan.seize());
  await assert.rejects(async () => borrower.cancel());
  await after(due);
  await assert.rejects(async () => borrower.repay());
  await assert.rejects(async () => borrower.seize());
  await assert.rejects(async () => stranger.seize());
  assert.equal(await loan.status(), 2);
  assert.equal(await loan.collateral_balance(), "20.0000000");
  await loan.seize();
  assert.equal(await loan.status(), 4);
  assert.equal(await loan.collateral_balance(), "0.0000000");
  assert.equal(await f.lender.assets.balance(f.collateral), "20.0000000");
  assert.equal(await f.borrower.assets.balance(f.collateral), "0.0000000");
  assert.equal(await f.lender.assets.balance(f.principal), "90.0000000");
  assert.equal(await f.borrower.assets.balance(f.principal), "20.0000000");
  await assert.rejects(async () => loan.seize());
  await assert.rejects(async () => borrower.repay());
  await assert.rejects(async () => loan.cancel());
});

integration("secured loan expired funded and unfunded offers close without trapping principal", async (f) => {
  const funded = await f.lender.securedloan("cancel-funded", {
    ...f.options, amount: 10, goal: 20, duration: "25 seconds",
  });
  await funded.fund();
  const unfunded = await f.lender.securedloan("cancel-unfunded", {
    ...f.options, amount: 10, goal: 20, duration: "16 seconds",
  });
  const borrower = await f.borrower.join("cancel-funded", funded.id);
  const guest = await f.stranger.join("cancel-unfunded", unfunded.id);
  await assert.rejects(async () => funded.cancel());
  const end = new Date(Math.max((await funded.expires()).getTime(), (await unfunded.expires()).getTime()));
  await after(end);
  await assert.rejects(async () => borrower.borrow());
  await assert.rejects(async () => borrower.cancel());
  await assert.rejects(async () => guest.cancel());
  await assert.rejects(async () => unfunded.fund());
  assert.equal(await funded.balance(), "10.0000000");
  assert.equal(await f.lender.assets.balance(f.principal), "90.0000000");
  await funded.cancel();
  await unfunded.cancel();
  assert.equal(await funded.status(), 5);
  assert.equal(await unfunded.status(), 5);
  assert.equal(await funded.balance(), "0.0000000");
  assert.equal(await f.lender.assets.balance(f.principal), "100.0000000");
  assert.equal(await f.borrower.assets.balance(f.collateral), "20.0000000");
  await assert.rejects(async () => funded.cancel());
  await assert.rejects(async () => funded.fund());
  await assert.rejects(async () => unfunded.cancel());
  await assert.rejects(async () => unfunded.fund());
});
