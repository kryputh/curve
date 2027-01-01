import test from "node:test";
import assert from "node:assert/strict";
import {
  Account,
  Contract,
  Keypair,
  Networks,
  SorobanDataBuilder,
  nativeToScVal,
} from "@stellar/stellar-sdk";
import { invokeWithRestoration } from "./invocation.mjs";
const owner = Keypair.random().publicKey();
const value = nativeToScVal(7, { type: "u32" });
function fixture(responses, fail) {
  const txs = [],
    submitted = [];
  let sequence = 10;
  const args = {
    account: async () => new Account(owner, String(sequence)),
    network: Networks.STANDALONE,
    label: "pay",
    operation: new Contract(
      "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4",
    ).call("balance"),
    simulate: async (tx) => {
      txs.push(tx);
      return responses.shift();
    },
    submit: async (tx, label) => {
      submitted.push({ tx, label });
      if (fail) throw Error(fail);
      sequence++;
      return { returnValue: value };
    },
  };
  return { args, txs, submitted };
}
const success = () => ({
  _parsed: true,
  transactionData: new SorobanDataBuilder(),
  minResourceFee: "100",
  result: { retval: value, auth: [] },
});
const archived = () => ({
  ...success(),
  restorePreamble: {
    minResourceFee: "500",
    transactionData: new SorobanDataBuilder().setResourceFee("500"),
  },
});
test("restore confirms before invocation is simulated again with a new sequence", async () => {
  const f = fixture([archived(), success()]);
  assert.equal(await invokeWithRestoration(f.args), value);
  assert.equal(f.submitted.length, 2);
  assert.equal(f.submitted[0].tx.operations[0].type, "restoreFootprint");
  assert.equal(f.submitted[0].tx.fee, "600");
  assert.equal(f.submitted[1].tx.operations[0].type, "invokeHostFunction");
  assert.equal(BigInt(f.txs[1].sequence), BigInt(f.txs[0].sequence) + 1n);
});
test("read-only archival checks never submit a transaction", async () => {
  const f = fixture([archived()]);
  await assert.rejects(
    invokeWithRestoration({ ...f.args, readOnly: true }),
    /requires restoring/,
  );
  assert.equal(f.submitted.length, 0);
});
test("uncertain restoration confirmation never retries or invokes", async () => {
  const f = fixture([archived(), success()], "confirmation unavailable");
  await assert.rejects(
    invokeWithRestoration(f.args),
    /confirmation unavailable/,
  );
  assert.equal(f.submitted.length, 1);
  assert.equal(f.txs.length, 1);
});
test("a repeated restoration hint stops after one restore", async () => {
  const f = fixture([archived(), archived()]);
  await assert.rejects(
    invokeWithRestoration(f.args),
    /still requires restoration/,
  );
  assert.equal(f.submitted.length, 1);
});
test("invalid resource fees are rejected before submission", async () => {
  const hint = archived();
  hint.restorePreamble.minResourceFee = "-1";
  const f = fixture([hint]);
  await assert.rejects(
    invokeWithRestoration(f.args),
    /Invalid restoration fee/,
  );
  assert.equal(f.submitted.length, 0);
});
test("normal simulations and read-only calls retain their behavior", async () => {
  const f = fixture([success()]);
  assert.equal(
    await invokeWithRestoration({ ...f.args, readOnly: true }),
    value,
  );
  assert.equal(f.submitted.length, 0);
  const e = fixture([{ error: "denied" }]);
  await assert.rejects(invokeWithRestoration(e.args), /denied/);
});
