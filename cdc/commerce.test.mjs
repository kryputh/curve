import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtime } from "./runtime.mjs";

function identity() {
  process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdc-commerce-"));
  return runtime("local");
}

function integration(name, work) {
  test(name, { skip: process.env.CURVE_LOCAL !== "1" }, async () => {
    const issuer = identity();
    const customer = identity();
    await work(issuer, customer);
  });
}

integration(
  "invoice accepts partial settlement and rejects overpayment",
  async (a, b) => {
    const invoice = await a.invoice("rent", { amount: "10.0000001" });
    const payer = await b.join("rent", invoice.id);
    await assert.rejects(invoice.pay(1));
    await payer.pay(4);
    assert.equal(await invoice.remaining(), "6.0000001");
    await assert.rejects(payer.pay("6.0000002"));
    assert.equal(await invoice.collected(), "4.0000000");
    await payer.pay("6.0000001");
    assert.equal(await invoice.remaining(), "0.0000000");
    await assert.rejects(payer.pay("0.0000001"));
  },
);

integration("store enforces inventory and accounts per buyer", async (a, b) => {
  const store = await a.store("prints", { amount: "0.25", capacity: 3 });
  const buyer = await b.join("prints", store.id);
  assert.equal(await buyer.price(), "0.2500000");
  await assert.rejects(store.buy(1));
  await buyer.buy(2);
  await assert.rejects(buyer.buy(2));
  assert.equal(await store.remaining(), 1);
  assert.equal(await store.purchased(), 0);
  assert.equal(await buyer.purchased(), 2);
  await buyer.buy(1);
  assert.equal(await buyer.purchased(), 3);
  assert.equal(await store.remaining(), 0);
  await assert.rejects(buyer.buy(1));
});

integration(
  "only the beneficiary can claim a funded gift once",
  async (a, b) => {
    const gift = await a.gift("birthday", {
      beneficiary: await b.account(),
      amount: 5,
      duration: "1 hour",
    });
    const recipient = await b.join("birthday", gift.id);
    await assert.rejects(recipient.fund());
    await gift.fund();
    await assert.rejects(gift.fund());
    await assert.rejects(gift.reclaim());
    await assert.rejects(gift.claim());
    await recipient.claim();
    assert.equal(await gift.status(), 2);
    await assert.rejects(recipient.claim());
  },
);

integration(
  "expiry returns an unclaimed gift only to its sender",
  async (a, b) => {
    const gift = await a.gift("expired", {
      beneficiary: await b.account(),
      amount: 1,
      duration: "20 seconds",
    });
    await gift.fund();
    const recipient = await b.join("expired", gift.id);
    const deadline = await gift.expires();
    await new Promise((resolve) =>
      setTimeout(
        resolve,
        Math.max(2000, deadline.getTime() - Date.now() + 3000),
      ),
    );
    await assert.rejects(recipient.claim());
    await assert.rejects(recipient.reclaim());
    await gift.reclaim();
    assert.equal(await gift.status(), 3);
    await assert.rejects(gift.reclaim());
  },
);
