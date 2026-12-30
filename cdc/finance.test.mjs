import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtime } from "./runtime.mjs";
import { library } from "./library/index.mjs";
function identity() {
  process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdc-tests-"));
  return runtime("local");
}
const integration = (name, work) =>
  test(name, { skip: process.env.CURVE_LOCAL !== "1" }, async () => {
    const owner = identity(),
      member = identity();
    await member.wallet("funding");
    await work(owner, member, await member.account());
  });
integration(
  "escrow release is buyer-only and single use",
  async (a, b, seller) => {
    const sale = await a.escrow("sale", {
      seller,
      amount: "2",
      duration: "3 minutes",
    });
    await sale.fund();
    const joined = await b.join("sale", sale.id);
    await assert.rejects(joined.release());
    await assert.rejects(sale.refund());
    await sale.release();
    assert.equal(await sale.status(), 2);
    await assert.rejects(sale.release());
  },
);
integration(
  "vesting pays the named beneficiary once",
  async (a, b, beneficiary) => {
    const grant = await a.vesting("grant", {
      beneficiary,
      duration: "1 second",
    });
    await grant.fund("5");
    const recipient = await b.join("grant", grant.id);
    for (
      let i = 0;
      i < 20 && (await recipient.available()) !== "5.0000000";
      i++
    )
      await new Promise((r) => setTimeout(r, 500));
    assert.equal(await recipient.available(), "5.0000000");
    await assert.rejects(grant.claim());
    assert.equal(await recipient.claim(), "5.0000000");
    await assert.rejects(recipient.claim());
  },
);
integration("split conserves indivisible remainder", async (a, b, user) => {
  const deal = await a.split("payout", {
    recipients: [user, await a.account()],
    shares: [2500, 7500],
  });
  assert.deepEqual(await deal.pay("1.0000001"), ["0.2500000", "0.7500001"]);
});
integration("crowdfunding returns failed pledges", async (a, b) => {
  const campaign = await a.crowdfund("build", {
    duration: "18 seconds",
    goal: 20,
  });
  const donor = await b.join("build", campaign.id);
  await donor.contribute("2");
  assert.equal(await donor.pledged(), "2.0000000");
  const end = await donor.deadline();
  await new Promise((r) =>
    setTimeout(r, Math.max(2000, end.getTime() - Date.now() + 3000)),
  );
  await assert.rejects(campaign.collect());
  assert.equal(await campaign.total(), "2.0000000");
  await donor.refund();
  await assert.rejects(donor.refund());
});
integration(
  "passbook enforces invitations and consumption",
  async (a, b, user) => {
    const door = await a.passbook("door", {
      capacity: 3,
      features: ["invite", "redeem"],
    });
    assert.equal(door.transfer, undefined);
    const visitor = await b.join("door", door.id);
    await door.invite(user, true);
    await assert.rejects(door.claim());
    assert.equal(await visitor.claim(), 1);
    assert.equal(await door.redeem(user), 1);
    assert.equal(await visitor.redeemed(1), true);
  },
);
integration(
  "treasury caps withdrawals and bounds delegated draws",
  async (a, b, user) => {
    const bank = await a.treasury("treasury", {
      features: ["allowance", "cap", "reserve"],
    });
    await bank.deposit(10);
    await bank.cap(5);
    await bank.reserve(7);
    await bank.allowance(user, 4);
    const agent = await b.join("bank", bank.id);
    await assert.rejects(agent.draw(4));
    await agent.draw(2);
    assert.equal(await bank.balance(), "8.0000000");
  },
);
integration("ballots support revision and early close", async (a, b) => {
  const vote = await a.ballot("city", {
    features: ["revise", "close"],
    duration: "1 day",
    options: ["A", "B"],
  });
  const guest = await b.join("city", vote.id);
  await guest.vote(1);
  await guest.revise(2);
  assert.deepEqual(await vote.results(), [0, 1]);
  await vote.close();
  await assert.rejects(guest.revise(1));
});
integration(
  "request owner and requester have different permissions",
  async (a, b) => {
    const app = await a.requests("club", {
      features: library.features("requests"),
    });
    const member = await b.join("club", app.id);
    const id = await member.submit("request-1");
    await assert.rejects(member.approve(id));
    await app.reject(id);
    await member.appeal(id);
    await app.approve(id);
    await member.complete(id);
    assert.equal(await app.status(id), 4);
  },
);
integration(
  "external Soroban ABI deploy and invoke without a hand-written binding",
  async (a) => {
    const { readFileSync } = await import("node:fs");
    const pass = await a.contract(
      "custom",
      readFileSync(new URL("./pass.wasm", import.meta.url)),
      { capacity: 4, details: "Guest" },
    );
    assert.equal(await pass.query("remaining"), 4);
    assert.equal(await pass.invoke("claim", { guest: await a.account() }), 1);
    assert.equal(await a.openContract("custom").query("remaining"), 3);
  },
);
integration(
  "escrow expiry permits a refund and rejects release",
  async (a, b, seller) => {
    const deal = await a.escrow("refund", {
      seller,
      amount: "1",
      duration: "12 seconds",
    });
    await deal.fund();
    const end = await deal.expires();
    await new Promise((r) =>
      setTimeout(r, Math.max(2000, end.getTime() - Date.now() + 3000)),
    );
    await assert.rejects(deal.release());
    await deal.refund();
    assert.equal(await deal.status(), 3);
    await assert.rejects(deal.refund());
  },
);
integration(
  "successful funding lets the creator collect once",
  async (a, b) => {
    const campaign = await a.crowdfund("funded", {
      duration: "16 seconds",
      goal: 1,
    });
    const donor = await b.join("campaign", campaign.id);
    await donor.contribute(2);
    const end = await donor.deadline();
    await new Promise((r) =>
      setTimeout(r, Math.max(2000, end.getTime() - Date.now() + 3000)),
    );
    await campaign.collect();
    assert.equal(await campaign.collected(), true);
    await assert.rejects(campaign.collect());
    await assert.rejects(donor.refund());
  },
);
