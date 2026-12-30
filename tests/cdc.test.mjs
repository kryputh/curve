import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Minimal Soroban v23 host stubs for the compiled template's control flow.
// Does not model ledger restoration, transaction rollback or wallet signatures.
const wasm = new WebAssembly.Module(
  readFileSync(new URL("../cdc/pass.wasm", import.meta.url)),
);
const u32 = (n) => (BigInt(n) << 32n) | 4n;
const alice = 77n,
  bob = (1n << 32n) | 77n,
  details = 73n;
function instance() {
  const state = new Map();
  let signer;
  const contract = new WebAssembly.Instance(wasm, {
    l: {
      _: (k, v, t) => {
        state.set([t, k].join(), v);
        return 2n;
      },
      0: (k, t) => BigInt(state.has([t, k].join())),
      1: (k, t) => state.get([t, k].join()),
    },
    b: { k: () => u32(30) },
    a: {
      0: (guest) => {
        assert.equal(guest, signer, "unauthorized");
        return 2n;
      },
    },
  }).exports;
  return { contract, sign: (address) => (signer = address) };
}
test("CDC rejects invalid capacity", () => {
  for (const n of [0, 10001])
    assert.throws(
      () => instance().contract.__constructor(u32(n), details),
      WebAssembly.RuntimeError,
    );
});
test("CDC requires consent, allocates once, and returns a previous pass after sellout", () => {
  const { contract: c, sign } = instance();
  c.__constructor(u32(2), details);
  assert.equal(c.details(), details);
  assert.equal(c.remaining(), u32(2));
  sign(bob);
  assert.throws(() => c.claim(alice), /unauthorized/);
  assert.equal(c.claim(bob), u32(1));
  assert.equal(c.claim(bob), u32(1));
  assert.equal(c.remaining(), u32(1));
  sign(alice);
  assert.equal(c.claim(alice), u32(2));
  assert.equal(c.remaining(), u32(0));
  assert.equal(c.claim(alice), u32(2));
  const third = (2n << 32n) | 77n;
  sign(third);
  assert.throws(() => c.claim(third), WebAssembly.RuntimeError);
});
