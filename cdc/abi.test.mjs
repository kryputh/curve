import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Keypair, StrKey, scValToNative, xdr } from "@stellar/stellar-sdk";
import { inspect, encode, decode } from "./abi.mjs";

const binary = (name) => readFileSync(new URL(name + ".wasm", import.meta.url));
const money = binary("money/money");
const pass = binary("pass");
const vote = binary("vote/vote");

test("Inspect methods and encode constructor arguments in declared order", () => {
  const methods = inspect(pass).methods;
  assert.deepEqual(
    methods.find((m) => m.name === "remaining"),
    {
      name: "remaining",
      inputs: [],
      outputs: ["u32"],
    },
  );
  const args = encode(pass, "__constructor", { details: "3", capacity: "7" });
  assert.deepEqual(
    args.map((v) => scValToNative(v)),
    [7, "3"],
  );
  assert.equal(decode(pass, "remaining", args[0]), 7);
  assert.equal(decode(pass, "__constructor", xdr.ScVal.scvVoid()), null);
});

test("Vectors, addresses and large integer strings survive JSON", () => {
  const args = encode(vote, "__constructor", {
    duration: "60",
    question: "?",
    options: ["a", "b"],
  });
  assert.deepEqual(decode(vote, "options", args[1]), ["a", "b"]);
  const owner = Keypair.random().publicKey();
  const asset = StrKey.encodeContract(new Uint8Array(32));
  const cap = "170141183460469231731687303715884105727";
  const delay = "18446744073709551615";
  const init = encode(money, "__constructor", { asset, delay, owner, cap });
  assert.deepEqual(
    init.map((v) => scValToNative(v)),
    [owner, asset, BigInt(delay), BigInt(cap)],
  );
  assert.equal(decode(money, "balance", init[3]), BigInt(cap));
});

test("Reject malformed ABI inputs instead of silently coercing them", () => {
  assert.throws(() => inspect(new Uint8Array(10)));
  assert.throws(() => encode(pass, "missing"));
  assert.throws(() => encode(pass, "claim", { guest: "invalid" }));
  assert.throws(() => encode(pass, "claim", {}));
  assert.throws(() => encode(pass, "remaining", { extra: true }));
  assert.throws(() => encode(money, "deposit", { amount: 2 ** 53 }));
  assert.throws(() => encode(money, "deposit", { amount: "1e12" }));
  assert.throws(() =>
    encode(pass, "__constructor", { capacity: "4294967296", details: "" }),
  );
});
