import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Only run on a private Quickstart ledger. Separate identities model two users.
test(
  "CDK on Stellar Core",
  { skip: process.env.CURVE_LOCAL !== "1" },
  async () => {
    process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdk-owner-"));
    const { default: CDK } = await import("./index.mjs");
    const { runtime } = await import("./runtime.mjs");
    process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdk-member-"));
    const member = runtime("local");
    const vault = await CDK.vault("treasury", { limit: "2" });
    assert.equal((await CDK.vault("treasury", { limit: "2" })).id, vault.id);
    await assert.rejects(
      CDK.vault("treasury", { limit: "3" }),
      /different rules/,
    );
    await vault.deposit("4.5");
    await assert.rejects(vault.withdraw(3), /simulation failed/);
    await vault.withdraw("1");
    assert.equal(await vault.balance(), "3.5000000");
    const { club } = await CDK.html(
      '<curve-passes name="club" title="Friends" capacity="1"></curve-passes>',
    );
    const guest = await member.join("invited", club.id);
    assert.equal(await guest.claim(), 1);
    assert.equal(await guest.claim(), 1);
    await assert.rejects(club.claim(), /simulation failed/);
    const { city, orders, cash } = await CDK.app(
      "market",
      ({ poll, workflow, wallet }) => ({
        city: poll({
          question: "Where?",
          options: ["Lagos", "London"],
          duration: "1 day",
        }),
        orders: workflow({ stages: ["new", "done"] }),
        cash: wallet(),
      }),
    );
    await cash.deposit("1");
    await cash.send("0.1", await member.account());
    assert.equal(await cash.balance(), "0.9000000");
    const slip = await member.join("slip", orders.id);
    const n = await slip.open();
    await assert.rejects(slip.advance(n), /simulation failed/);
    assert.equal(await orders.advance(n), "done");
    await city.vote(2);
    await assert.rejects(city.vote(1), /simulation failed/);
    assert.deepEqual(await city.results(), [
      { option: "Lagos", votes: 0 },
      { option: "London", votes: 1 },
    ]);
    const receipt = await CDK.payments.split(
      [
        { to: await member.account(), amount: 1 },
        { to: await member.account(), amount: "0.1" },
      ],
      "club",
    );
    assert.match(receipt.hash, /^[a-f0-9]{64}$/i);
    delete process.env.CURVE_ENABLE_MAINNET;
    await assert.rejects(CDK.promote(vault), /disabled/);
  },
);
