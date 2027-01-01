import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtime } from "./runtime.mjs";

function identity() {
  const previous = process.env.CURVE_HOME;
  process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdc-industry-"));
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
  "Manufacturing, logistics and rentals",
  {
    skip: process.env.CURVE_LOCAL !== "1",
    concurrency: 3,
  },
  () => {
    const dual = (beneficiary) => ({ beneficiary, capacity: 10 });

    ledger("maintenance", dual, async (a, b) => {
      await assert.rejects(b.operate(2));
      await a.operate(9);
      await assert.rejects(a.operate(2));
      await assert.rejects(a.service(9, "self certification"));
      await assert.rejects(b.service(8, "stale"));
      const id = await b.service(9, "filter replacement");
      assert.equal(await a.record(id), "filter replacement");
      await assert.rejects(b.service(9, "repeat"));
      assert.equal(await a.intervalleft(), 10);
      await a.operate(10);
      assert.equal(await b.hours(), 19);
      assert.equal(await b.intervalleft(), 0);
    });

    ledger("production", dual, async (a, b) => {
      await assert.rejects(a.report(2, 3));
      await a.report(6, 5);
      await assert.rejects(a.review(6, 5, true));
      await assert.rejects(b.review(6, 4, true));
      await b.review(6, 5, false);
      assert.equal(await a.unprocessed(), 10);
      await a.report(7, 5);
      await b.review(7, 5, true);
      assert.equal(await a.unprocessed(), 3);
      assert.equal(await a.approved(), 5);
      assert.equal(await a.waste(), 2);
      await assert.rejects(a.report(4, 4));
    });

    ledger(
      "inspection",
      (beneficiary) => ({ beneficiary, capacity: 2 }),
      async (a, b) => {
        await assert.rejects(b.inspect("A", true));
        await a.configure(0);
        await assert.rejects(a.inspect("A", true));
        await b.inspect("A", false);
        await assert.rejects(b.inspect("A", true));
        await assert.rejects(a.configure(1));
        await assert.rejects(a.passed());
        await b.inspect("B", true);
        assert.equal(await a.passed(), false);
        assert.equal(await a.outcome("B"), true);
        assert.equal(await a.faults(), 1);
        await assert.rejects(b.inspect("C", true));
      },
    );

    ledger("calibration", { capacity: 2, duration: "1 day" }, async (a, b) => {
      await assert.rejects(b.calibrate("X", 2, 3));
      assert.equal(await a.calibrate("X", 100, 98), true);
      assert.equal(await b.valid("X"), true);
      assert.equal(await b.valid("Y"), false);
      assert.equal(await a.calibrate("X", 100, 103), false);
      assert.equal(await b.valid("X"), false);
      assert.equal(await b.error("X", 1), 2);
      assert.equal(await b.error("X", 2), 3);
    });

    ledger(
      "procurement",
      { capacity: 10, duration: "1 day" },
      async (a, b, me, guest) => {
        await assert.rejects(a.quote(3));
        await assert.rejects(b.quote(11));
        await b.quote(10);
        await assert.rejects(b.quote(10));
        await b.quote(7);
        await assert.rejects(b.quote(8));
        assert.equal(await a.price(), 7);
        assert.equal(await a.supplier(), guest);
        assert.equal(await a.awarded(), false);
      },
    );

    ledger(
      "manifest",
      (beneficiary) => ({ beneficiary }),
      async (a, b) => {
        await assert.rejects(a.seal());
        await a.load("A");
        await assert.rejects(a.load("A"));
        await assert.rejects(b.unload("A"));
        await a.seal();
        await assert.rejects(a.load("B"));
        await assert.rejects(a.unload("A"));
        await assert.rejects(b.unload("B"));
        await b.unload("A");
        await assert.rejects(b.unload("A"));
        assert.equal(await a.complete(), true);
      },
    );

    ledger("receipt", { capacity: 5 }, async (a, b, me, guest) => {
      await assert.rejects(b.issue(guest, 1));
      await a.issue(guest, 5);
      await assert.rejects(a.issue(guest, 1));
      const first = await b.request(2);
      await assert.rejects(b.transfer(me, 4));
      await b.cancel(first);
      assert.equal(await a.balance(guest), 5);
      const second = await b.request(2);
      assert.equal(await a.ticket(guest), second);
      await assert.rejects(a.confirm(guest, first, 2));
      await assert.rejects(b.cancel(first));
      await assert.rejects(a.confirm(guest, second, 3));
      await a.confirm(guest, second, 2);
      await b.transfer(me, 3);
      assert.equal(await a.balance(guest), 0);
      assert.equal(await a.balance(me), 3);
      assert.equal(await b.released(), 2);
      await assert.rejects(b.cancel(second));
    });

    ledger("railpass", { capacity: 1 }, async (a, b) => {
      await b.book(3, 7);
      await assert.rejects(a.book(1, 4));
      assert.equal(await a.seats(1), 1);
      assert.equal(await a.seats(3), 0);
      await a.book(1, 3);
      await b.cancel();
      assert.equal(await b.seats(2), 0);
      assert.equal(await b.seats(3), 1);
      await assert.rejects(b.close());
      await a.close();
      await assert.rejects(a.cancel());
      await assert.rejects(b.book(3, 7));
    });

    ledger("mileage", dual, async (a, b) => {
      await a.offer(130);
      await assert.rejects(b.accept(129));
      await b.accept(130);
      await assert.rejects(a.offer(100));
      await assert.rejects(b.report(129));
      await b.report(144);
      await assert.rejects(a.confirm(150));
      await a.confirm(144);
      assert.equal(await b.distance(), 14);
      assert.equal(await b.excess(), 4);
      await assert.rejects(b.report(140));
    });

    ledger(
      "warranty",
      { capacity: 1, duration: "1 day" },
      async (a, b, me, guest) => {
        await a.register("unit", guest);
        await assert.rejects(a.register("unit", me));
        await assert.rejects(a.file("unit", "fake"));
        await b.file("unit", "repair");
        await assert.rejects(b.file("unit", "duplicate"));
        await assert.rejects(a.resolve("unit", "wrong", true));
        await a.resolve("unit", "repair", false);
        assert.equal(await b.remaining("unit"), 1);
        await b.file("unit", "second");
        await a.resolve("unit", "second", true);
        assert.equal(await b.covered("unit"), false);
        await assert.rejects(b.file("unit", "third"));
      },
    );
  },
);
