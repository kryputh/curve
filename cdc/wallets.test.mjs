import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtime } from "./runtime.mjs";
import { plan } from "./definition.mjs";

function identity() {
  process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdc-wallet-"));
  return runtime("local");
}

function integration(name, exercise) {
  test(name, { skip: process.env.CURVE_LOCAL !== "1" }, async () => {
    const owner = identity();
    const guest = identity();
    await guest.wallet("funding");
    await exercise(owner, guest, await guest.account());
  });
}

test("wallet policy checks reject invalid terms before deployment", () => {
  assert.throws(() => plan("budget", { amount: 0 }));
  assert.throws(() => plan("joint", { beneficiary: "invalid" }));
  assert.throws(() => plan("notice", { duration: "0 days" }));
  assert.equal(plan("budget", { amount: "1.0000001" }).amount, "10000001");
  assert.equal(plan("notice", { duration: "2 days" }).duration, 172800);
});

integration(
  "daily budget combines sends and survives new deposits",
  async (a, b, to) => {
    const wallet = await a.budget("daily", { amount: 3 });
    const outsider = await b.join("daily", wallet.id);
    await wallet.deposit(5);
    await assert.rejects(outsider.send(1, to));
    await wallet.send(2, to);
    await wallet.deposit(1);
    assert.equal(await wallet.remaining(), "1.0000000");
    await assert.rejects(wallet.send("1.0000001", to));
    await wallet.send(1, to);
    assert.equal(await wallet.balance(), "3.0000000");
    assert.equal(await wallet.remaining(), "0.0000000");
  },
);

integration("notice vault resets the wait after cancellation", async (a, b) => {
  const vault = await a.notice("safe", { duration: "15 seconds" });
  const outsider = await b.join("safe", vault.id);
  await vault.deposit(6);
  await assert.rejects(outsider.request(1));
  await assert.rejects(vault.request(7));
  await vault.request(1);
  await assert.rejects(vault.collect());
  await assert.rejects(vault.request(2));
  const first = await vault.ready();
  await vault.cancel();
  assert.equal(await vault.pending(), "0.0000000");
  await vault.request(2);
  const ready = await vault.ready();
  assert(ready.getTime() > first.getTime());
  await new Promise((resolve) =>
    setTimeout(resolve, Math.max(1000, ready.getTime() - Date.now() + 3000)),
  );
  await assert.rejects(outsider.collect());
  await vault.collect();
  await assert.rejects(vault.collect());
  assert.equal(await vault.balance(), "4.0000000");
});

integration(
  "joint wallet binds approval to one immutable payment",
  async (a, b, beneficiary) => {
    const wallet = await a.joint("joint", { beneficiary });
    const approver = await b.join("joint", wallet.id);
    await wallet.deposit(5);
    await assert.rejects(approver.propose(beneficiary, 1));
    const old = await wallet.propose(beneficiary, 2);
    await assert.rejects(wallet.approve(old));
    await assert.rejects(wallet.propose(beneficiary, 3));
    await wallet.cancel(old);
    const id = await wallet.propose(beneficiary, 3);
    assert.notEqual(id, old);
    await assert.rejects(approver.approve(old));
    assert.equal(await approver.proposal(), id);
    assert.equal(await approver.recipient(), beneficiary);
    assert.equal(await approver.pending(), "3.0000000");
    await approver.approve(id);
    await assert.rejects(approver.approve(id));
    assert.equal(await wallet.proposal(), 0);
    assert.equal(await wallet.balance(), "2.0000000");
  },
);
