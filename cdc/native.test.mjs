import test from "node:test";
import assert from "node:assert/strict";
import { runtime } from "./runtime.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test(
  "issued assets, limit orders, protected swaps and cancellation",
  { skip: process.env.CURVE_LOCAL !== "1" },
  async () => {
    function participant() {
      process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "curve-market-"));
      return runtime("local");
    }
    const issuer = participant(),
      maker = participant(),
      buyer = participant();
    const id = issuer.assets.id("LEAF");
    await issuer.wallet("issuer");
    await maker.assets.trust(id, "1000");
    await buyer.assets.trust(id, "1000");
    await issuer.assets.issue("LEAF", "100", await maker.account());
    assert.equal(await maker.assets.balance(id), "100.0000000");
    const offer = await maker.exchange.sell(id, "XLM", "10", 2, 1);
    await buyer.exchange.swap("XLM", id, "6", "3");
    assert.equal(await buyer.assets.balance(id), "3.0000000");
    await maker.exchange.cancel(id, "XLM", offer.offerId);
    await buyer.assets.burn(id, "1");
    assert.equal(await buyer.assets.balance(id), "2.0000000");
  },
);
