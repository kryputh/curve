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
let owner, guest, beneficiary;
function identity() {
  process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdc-custody-"));
  return runtime("local");
}
before(async () => {
  if (!local) return;
  owner = identity();
  guest = identity();
  beneficiary = await guest.account();
  await guest.wallet("funding");
});
const other = (account) => guest.join(account.name, account.id);

ledger("goalvault cycles only after the entire goal is collected", async () => {
  const a = await owner.goalvault("savings", { goal: 3 });
  const b = await other(a);
  await a.deposit(1);
  await assert.rejects(a.collect());
  await b.deposit(2);
  assert.equal(await a.missing(), zero);
  await assert.rejects(b.collect());
  await a.collect();
  assert.equal(await a.missing(), "3.0000000");
});

ledger(
  "inheritance restricts the owner after the final check-in window",
  async () => {
    const a = await owner.inheritance("heir", {
      beneficiary,
      duration: "1 second",
    });
    const b = await other(a);
    await a.deposit(2);
    const deadline = await a.deadline();
    await new Promise((resolve) =>
      setTimeout(
        resolve,
        Math.max(2000, deadline.getTime() - Date.now() + 3000),
      ),
    );
    await assert.rejects(a.send(1, beneficiary));
    await assert.rejects(a.heartbeat());
    await assert.rejects(a.inherit());
    await b.inherit();
    assert.equal(await a.balance(), zero);
  },
);

ledger(
  "guardian freeze is single use and cannot be canceled by owner",
  async () => {
    const a = await owner.guardian("child", { beneficiary, duration });
    const b = await other(a);
    await a.deposit(2);
    await assert.rejects(a.freeze());
    await b.freeze();
    assert.equal(await a.frozen(), true);
    assert.equal(await a.armed(), false);
    await assert.rejects(a.send(1, beneficiary));
    await assert.rejects(a.rearm());
    await assert.rejects(b.freeze());
  },
);

ledger(
  "allowancewallet caps delegate draws and allows revocation",
  async () => {
    const a = await owner.allowancewallet("allowance", {
      beneficiary,
      amount: 2,
      duration,
    });
    const b = await other(a);
    await a.deposit(4);
    await assert.rejects(a.draw(1));
    await b.draw(1);
    assert.equal(await b.remaining(), "1.0000000");
    await assert.rejects(b.draw(2));
    await a.revoke();
    await assert.rejects(b.draw(1));
    await a.withdraw(3);
    assert.equal(await a.balance(), zero);
  },
);

ledger("cooldown starts only after successful payment", async () => {
  const a = await owner.cooldown("limits", { duration });
  await a.deposit(2);
  await assert.rejects(a.send(3, beneficiary));
  await a.send(1, beneficiary);
  await assert.rejects(a.send(1, beneficiary));
  assert.equal(await a.balance(), "1.0000000");
});

ledger("reservevault protects the minimum until maturity", async () => {
  const a = await owner.reservevault("reserve", { amount: 2, duration });
  await a.deposit(3);
  assert.equal(await a.available(), "1.0000000");
  await assert.rejects(a.send("1.0000001", beneficiary));
  await a.send(1, beneficiary);
  assert.equal(await a.available(), zero);
});

ledger(
  "sweep forwards only excess and protects the float from guests",
  async () => {
    const a = await owner.sweep("float", { amount: 2, beneficiary });
    const b = await other(a);
    await a.deposit(5);
    assert.equal(await b.forward(), "3.0000000");
    await assert.rejects(b.withdraw(1));
    assert.equal(await a.balance(), "2.0000000");
    await b.deposit(1);
    await a.withdraw(2);
    assert.equal(await a.balance(), zero);
  },
);

ledger(
  "installment pays the final rounding remainder exactly once",
  async () => {
    const a = await owner.installment("grant", {
      amount: "1.0000001",
      capacity: 2,
      duration: "1 second",
      beneficiary,
    });
    const b = await other(a);
    await a.fund();
    await assert.rejects(a.fund());
    for (let i = 0; i < 30 && (await a.available()) !== "1.0000001"; i++)
      await new Promise((resolve) => setTimeout(resolve, 500));
    await assert.rejects(a.claim());
    assert.equal(await b.claim(), "1.0000001");
    await assert.rejects(b.claim());
    assert.equal(await a.balance(), zero);
  },
);

ledger(
  "envelope reallocates funds without creating spendable credit",
  async () => {
    const a = await owner.envelope("categories", { capacity: 2 });
    await a.allocate(1, 4);
    await assert.rejects(a.move_funds(1, 1, 1));
    await assert.rejects(a.move_funds(1, 3, 1));
    await a.move_funds(1, 2, 3);
    await assert.rejects(a.spend(1, beneficiary, 2));
    await a.spend(2, beneficiary, 3);
    assert.equal(await a.allocated(1), "1.0000000");
    assert.equal(await a.allocated(2), zero);
    assert.equal(await a.balance(), "1.0000000");
  },
);

ledger("matched donations consume the prepaid pool one for one", async () => {
  const a = await owner.matched("matching", { beneficiary, duration });
  const b = await other(a);
  await a.sponsor(2);
  await assert.rejects(b.donate(1));
  await assert.rejects(a.donate(3));
  await a.donate(1);
  assert.equal(await a.matched(), "1.0000000");
  assert.equal(await a.balance(), "1.0000000");
  await assert.rejects(a.reclaim());
});

ledger(
  "subscription cancellation preserves the paid term and refunds unused credit",
  async () => {
    const a = await owner.subscription("access", {
      beneficiary,
      duration,
      amount: 2,
    });
    const b = await other(a);
    await a.topup(5);
    await assert.rejects(a.renew());
    await b.renew();
    await assert.rejects(b.renew());
    assert.equal(await a.balance(), "3.0000000");
    await a.cancel();
    assert.equal(await a.balance(), zero);
    assert.equal(await a.active(), true);
    await assert.rejects(a.topup(1));
  },
);

ledger("safelist delays additions and removes payees immediately", async () => {
  const a = await owner.safelist("security", { duration: "1 second" });
  const b = await other(a);
  await a.deposit(2);
  await assert.rejects(b.allow(beneficiary));
  await assert.rejects(a.send(1, beneficiary));
  await a.allow(beneficiary);
  for (let i = 0; i < 30 && !(await a.allowed(beneficiary)); i++)
    await new Promise((resolve) => setTimeout(resolve, 500));
  await a.send(1, beneficiary);
  await a.remove(beneficiary);
  await assert.rejects(a.send(1, beneficiary));
});

ledger(
  "donationbox counts repeat donors once and forwards all funds",
  async () => {
    const a = await owner.donationbox("tips");
    const b = await other(a);
    await assert.rejects(a.donate(1));
    await b.donate(1);
    await b.donate("0.05");
    assert.equal(await a.total(), "1.0500000");
    assert.equal(await a.donated(beneficiary), "1.0500000");
    assert.equal(await a.donors(), 1);
    assert.equal(await a.balance(), zero);
  },
);

ledger(
  "clawback waiver is final and only the beneficiary can claim",
  async () => {
    const a = await owner.clawback("award", { beneficiary, duration });
    const b = await other(a);
    await a.grant(1);
    await assert.rejects(b.claim());
    await assert.rejects(b.waive());
    await a.waive();
    await assert.rejects(a.revoke());
    await assert.rejects(a.claim());
    await b.claim();
    await assert.rejects(b.claim());
    assert.equal(await a.balance(), zero);
  },
);

ledger(
  "vaultshares transfers redemption rights and burns shares on withdrawal",
  async () => {
    const a = await owner.vaultshares("pool");
    const b = await other(a);
    await a.mint(4);
    await assert.rejects(b.redeem(1));
    await assert.rejects(a.transfer(await owner.account(), 1));
    await a.transfer(beneficiary, 3);
    assert.equal(await b.shares(beneficiary), "3.0000000");
    await b.redeem(3);
    await assert.rejects(a.redeem(2));
    assert.equal(await a.supply(), "1.0000000");
    assert.equal(await a.balance(), await a.supply());
  },
);

ledger("metered payments reject replay and excess readings", async () => {
  const a = await owner.metered("usage", { amount: "0.25", beneficiary });
  const b = await other(a);
  await a.buy(5);
  await assert.rejects(a.charge(1));
  await b.charge(3);
  await assert.rejects(b.charge(3));
  await assert.rejects(b.charge(6));
  assert.equal(await a.balance(), "0.5000000");
  await a.refund();
  assert.equal(await a.authorized(), 3);
  await assert.rejects(b.charge(4));
  assert.equal(await a.balance(), zero);
});
