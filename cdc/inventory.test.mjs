import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtime } from "./runtime.mjs";

function identity() {
  const previous = process.env.CURVE_HOME;
  process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdc-inventory-"));
  try {
    return runtime("local");
  } finally {
    if (previous === undefined) delete process.env.CURVE_HOME;
    else process.env.CURVE_HOME = previous;
  }
}

function ledger(kind, options, check) {
  test(kind, async () => {
    const owner = identity(),
      user = identity();
    const me = await owner.account(),
      guest = await user.account();
    const config = typeof options === "function" ? options(guest) : options;
    const a = await owner[kind](kind, config);
    const b = await user.join(kind, a.id);
    await check(a, b, me, guest);
  });
}

describe(
  "Logistics, games, collectibles and inventory",
  {
    skip: process.env.CURVE_LOCAL !== "1",
    concurrency: 3,
  },
  () => {
    ledger("shipment", {}, async (a, b, me, guest) => {
      const id = await a.dispatch(guest, me);
      await assert.rejects(a.receive(id));
      await assert.rejects(a.pickup(id));
      await b.pickup(id);
      await assert.rejects(a.cancel(id));
      await assert.rejects(b.receive(id));
      await a.receive(id);
      assert.equal(await b.status(id), 3);
      await assert.rejects(a.receive(id));
    });

    ledger("recall", { capacity: 5 }, async (a, b, me, guest) => {
      await assert.rejects(a.inspect(guest, 2));
      await a.announce("Batch 3");
      await assert.rejects(a.announce("Replacement"));
      await a.inspect(me, 4);
      await assert.rejects(a.inspect(guest, 2));
      await a.dismiss(me);
      await a.inspect(guest, 2);
      assert.equal(await b.reserved(), 2);
      await assert.rejects(b.acknowledge(1));
      await b.acknowledge(2);
      await assert.rejects(b.acknowledge(2));
      assert.equal(await a.returned(guest), 2);
      assert.equal(await a.reserved(), 0);
      assert.equal(await a.remaining(), 3);
      await assert.rejects(a.inspect(guest, 4));
    });

    ledger("checkpoint", { capacity: 2 }, async (a, b, me, guest) => {
      await a.assign(1, guest);
      await assert.rejects(b.stamp(1, "early"));
      await a.assign(2, me);
      await assert.rejects(a.stamp(2, "out of order"));
      await assert.rejects(a.stamp(1, "wrong signer"));
      await b.stamp(1, "port");
      await assert.rejects(a.assign(2, guest));
      await a.stamp(2, "warehouse");
      assert.equal(await b.progress(), 2);
      assert.equal(await a.receipt(1), "port");
      assert.ok((await a.timestamp(1)) instanceof Date);
    });

    ledger(
      "coldchain",
      (beneficiary) => ({ capacity: 2800, beneficiary }),
      async (a, b) => {
        await assert.rejects(a.report(2801));
        await b.report(2800);
        assert.equal(await a.breached(), false);
        await b.report(2801);
        await b.report(2740);
        assert.equal(await a.peak(), 2801);
        assert.equal(await a.breached(), true);
        await a.finish();
        await assert.rejects(b.report(2900));
        assert.equal(await b.samples(), 3);
      },
    );

    ledger("leaderboard", { duration: "1 day" }, async (a, b, me, guest) => {
      await assert.rejects(b.submit(guest, 100));
      await a.submit(me, 2);
      await a.submit(guest, 2);
      assert.equal(await b.leader(), me);
      await assert.rejects(a.submit(guest, 1));
      await a.submit(guest, 3);
      assert.equal(await b.leader(), guest);
      assert.equal(await a.highscore(), 3);
    });

    ledger(
      "duel",
      (beneficiary) => ({ capacity: 4, beneficiary }),
      async (a, b, me, guest) => {
        await assert.rejects(b.take(1));
        await assert.rejects(a.take(4));
        await a.take(2);
        assert.equal(await a.turn(), guest);
        await assert.rejects(a.take(1));
        await assert.rejects(b.take(3));
        await b.take(2);
        assert.equal(await a.winner(), guest);
        await assert.rejects(a.take(1));
      },
    );

    ledger(
      "stamina",
      { capacity: 4, duration: "1 hour" },
      async (a, b, me, guest) => {
        await assert.rejects(b.enroll(guest));
        await a.enroll(guest);
        await b.spend(3);
        await assert.rejects(b.spend(2));
        await assert.rejects(a.enroll(guest));
        assert.equal(await a.energy(guest), 1);
      },
    );

    ledger("quest", { capacity: 2 }, async (a, b, me, guest) => {
      await a.attest(guest, 2);
      await assert.rejects(b.claim());
      await assert.rejects(a.attest(guest, 2));
      await assert.rejects(b.attest(guest, 1));
      await a.attest(guest, 1);
      await b.claim();
      assert.equal(await a.claimed(guest), true);
      await assert.rejects(b.claim());
    });

    ledger("collection", { capacity: 1 }, async (a, b, me, guest) => {
      const id = await a.mint(guest, "ipfs://item");
      await assert.rejects(a.burn(id));
      await b.transfer(id, me);
      assert.equal(await b.holder(id), me);
      await assert.rejects(b.transfer(id, guest));
      await a.burn(id);
      assert.equal(await b.burned(id), true);
      assert.equal(await b.metadata(id), "ipfs://item");
      await assert.rejects(a.mint(guest, "extra"));
    });

    ledger("rental", { duration: "1 hour" }, async (a, b, me, guest) => {
      await a.lend(guest);
      assert.equal(await b.user(), guest);
      assert.equal(await b.title(), me);
      await assert.rejects(a.transfer(guest));
      await assert.rejects(a.surrender());
      await b.surrender();
      assert.equal(await a.user(), me);
      await a.transfer(guest);
      await assert.rejects(a.lend(me));
      assert.equal(await b.title(), guest);
    });

    ledger("fusion", { capacity: 2 }, async (a, b, me, guest) => {
      await assert.rejects(b.grant(guest, 2));
      await a.grant(guest, 4);
      await b.craft(1);
      await b.craft(1);
      await assert.rejects(b.craft(2));
      assert.equal(await a.balance(guest, 2), 2);
      await b.salvage(2);
      assert.equal(await a.balance(guest, 1), 1);
      assert.equal(await a.balance(guest, 2), 1);
      await assert.rejects(b.craft(1));
    });

    ledger("showcase", { capacity: 1 }, async (a, b, me, guest) => {
      await b.submit("v1");
      await b.submit("v2");
      await assert.rejects(a.publish(guest, "v1"));
      await a.publish(guest, "v2");
      await assert.rejects(b.submit("v3"));
      await a.submit("other");
      await assert.rejects(a.publish(me, "other"));
      await b.withdraw();
      await a.publish(me, "other");
      assert.equal(await b.exhibits(), 1);
      assert.equal(await a.featured(guest), false);
    });

    ledger(
      "stockroom",
      (beneficiary) => ({ beneficiary }),
      async (a, b) => {
        await assert.rejects(b.reconcile("blue", 1, true, 5));
        await a.reconcile("blue", 1, true, 5);
        await b.relocate("blue", 1, 2, 3);
        await assert.rejects(b.relocate("blue", 1, 2, 3));
        await assert.rejects(b.relocate("blue", 0, 2, 1));
        assert.equal(await a.quantity("blue", 1), 2);
        assert.equal(await a.quantity("blue", 2), 3);
        assert.equal(await a.total("blue"), 5);
        await a.reconcile("blue", 1, false, 2);
        assert.equal(await b.total("blue"), 3);
      },
    );

    ledger(
      "reservation",
      { capacity: 2, duration: "1 hour" },
      async (a, b, me, guest) => {
        await assert.rejects(b.hold(3));
        await b.hold(1);
        await assert.rejects(a.hold(1));
        await assert.rejects(a.confirm(1, me));
        await a.confirm(1, guest);
        await assert.rejects(b.cancel(1));
        assert.equal(await a.holder(1), guest);
        assert.equal(await b.available(2), true);
        assert.equal(await a.confirmed(1), true);
      },
    );

    ledger("bundle", { capacity: 2 }, async (a, b) => {
      await a.define(1, 2);
      await a.define(2, 3);
      await a.restock(1, 4);
      await a.restock(2, 3);
      await assert.rejects(a.assemble(2));
      assert.equal(await a.remaining(1), 4);
      assert.equal(await a.packed(), 0);
      await assert.rejects(b.assemble(1));
      await a.assemble(1);
      assert.equal(await b.remaining(2), 0);
      await a.unpack(1);
      assert.equal(await b.remaining(2), 3);
      assert.equal(await b.packed(), 0);
    });

    ledger("equipment", { capacity: 1 }, async (a, b, me, guest) => {
      await a.offer(1, guest);
      await assert.rejects(a.accept(1));
      await b.accept(1);
      await assert.rejects(a.inspect(1, false));
      await b.handback(1);
      await assert.rejects(a.offer(1, me));
      await a.inspect(1, true);
      assert.equal(await b.status(1), 4);
      await assert.rejects(a.offer(1, guest));
    });
  },
);
