import { before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtime } from "./runtime.mjs";

const local = process.env.CURVE_LOCAL === "1";
const ledger = (label, run) => test(label, { skip: !local }, run);
const zero = "0.0000000";
const duration = "1 day";
let owner, guest, beneficiary, third, seller;
function identity() {
  process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdc-payout-"));
  return runtime("local");
}
before(async () => {
  if (!local) return;
  owner = identity();
  guest = identity();
  beneficiary = await guest.account();
  await guest.wallet("funding");
  third = identity();
  await third.wallet("funding");
  seller = await third.account();
});
const other = (account) => guest.join(account.name, account.id);

ledger(
  "forwarding checks expected recipient and unique per-payer order",
  async () => {
    const a = await owner.forwarding("inbox", { beneficiary });
    const b = await other(a);
    const c = await third.join("inbox", a.id);
    await a.pay(1, beneficiary, 1);
    await assert.rejects(a.pay(1, beneficiary, 1));
    await assert.rejects(a.nominate(seller));
    await b.nominate(seller);
    await assert.rejects(a.accept());
    await c.accept();
    await assert.rejects(a.pay(2, beneficiary, 2));
    await a.pay(2, seller, 2);
    assert.equal(await c.paid(await owner.account(), 2), "2.0000000");
    assert.equal(await a.balance(), zero);
  },
);

ledger(
  "royalty disallows stale listings and distributes every resale",
  async () => {
    const a = await owner.royalty("work", { amount: 1 });
    const b = await other(a);
    const c = await third.join("work", a.id);
    const creator = await owner.account();
    await assert.rejects(b.list(3));
    await a.list(3);
    await assert.rejects(b.buy(creator, 4));
    await b.buy(creator, 3);
    await assert.rejects(a.list(4));
    await b.list(4);
    await assert.rejects(c.buy(creator, 4));
    await c.buy(beneficiary, 4);
    assert.equal(await a.holder(), seller);
    assert.equal(await a.sales(), 2);
    assert.equal(await a.balance(), zero);
  },
);

ledger("payroll enforces one payment per employee and cycle", async () => {
  const a = await owner.payroll("wages");
  const b = await other(a);
  await assert.rejects(b.credit(seller, 1, 1));
  await a.credit(beneficiary, 1, 2);
  await assert.rejects(a.credit(beneficiary, 1, 3));
  await a.credit(beneficiary, 2, 1);
  await a.credit(seller, 1, 3);
  assert.equal(await b.collect(), "3.0000000");
  await assert.rejects(b.collect());
  assert.equal(await a.owed(seller), "3.0000000");
  assert.equal(await a.slip(beneficiary, 1), "2.0000000");
});

ledger(
  "tipping tracks the highest tip independently for each creator",
  async () => {
    const a = await owner.tipping("tips", { amount: 1 });
    const b = await other(a);
    await assert.rejects(b.tip(beneficiary, 2));
    await assert.rejects(b.tip(seller, "0.1"));
    await a.tip(seller, 1);
    await b.tip(seller, 2);
    assert.equal(await a.leader(seller), beneficiary);
    assert.equal(await a.tipped(seller), "3.0000000");
    assert.equal(await a.best(seller), "2.0000000");
    assert.equal(await a.balance(), zero);
  },
);

ledger(
  "rewardpool reserves each enrollment and prevents repeated claims",
  async () => {
    const a = await owner.rewardpool("coupon", { amount: 2, duration });
    const b = await other(a);
    await assert.rejects(b.enroll(beneficiary));
    await a.enroll(beneficiary);
    await assert.rejects(a.enroll(beneficiary));
    await assert.rejects(a.reclaim());
    await b.claim();
    assert.equal(await a.claimed(beneficiary), true);
    await assert.rejects(b.claim());
    await assert.rejects(a.enroll(beneficiary));
    assert.equal(await a.balance(), zero);
  },
);

ledger(
  "bond arbitrator awards a partial penalty and closes the dispute",
  async () => {
    const a = await owner.bond("guarantee", {
      amount: 4,
      duration,
      beneficiary,
      seller,
    });
    const b = await other(a);
    const c = await third.join("guarantee", a.id);
    await a.post();
    await assert.rejects(a.recover());
    await assert.rejects(b.award(2));
    await assert.rejects(c.award(5));
    await c.award(2);
    assert.equal(await a.penalty(), "2.0000000");
    assert.equal(await a.closed(), true);
    await assert.rejects(c.award(2));
    assert.equal(await a.balance(), zero);
  },
);

ledger(
  "auction refunds outbid users without disturbing the winning price",
  async () => {
    const a = await owner.auction("lot", { amount: 2, duration: "30 seconds" });
    const b = await other(a);
    const c = await third.join("lot", a.id);
    await assert.rejects(a.bid(2));
    await b.bid(2);
    await assert.rejects(c.bid(2));
    await c.bid(3);
    assert.equal(await a.credit(beneficiary), "2.0000000");
    await b.refund();
    await assert.rejects(b.refund());
    assert.equal(await a.balance(), "3.0000000");
    const end = await a.ends();
    await new Promise((resolve) =>
      setTimeout(resolve, Math.max(2000, end.getTime() - Date.now() + 3000)),
    );
    await assert.rejects(b.bid(4));
    await b.settle();
    await assert.rejects(c.settle());
    assert.equal(await a.leader(), seller);
    assert.equal(await a.balance(), zero);
  },
);

ledger("rebate reaches the spend threshold once per buyer", async () => {
  const a = await owner.rebate("cashback", { amount: 1, goal: 5 });
  const b = await other(a);
  await assert.rejects(a.pay(5));
  assert.equal(await b.pay(3), zero);
  assert.equal(await b.pay(2), "1.0000000");
  assert.equal(await b.pay(6), zero);
  assert.equal(await a.spent(beneficiary), "11.0000000");
  assert.equal(await a.balance(), zero);
});
