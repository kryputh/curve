import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Keypair, Asset, Networks } from "@stellar/stellar-sdk";
import CDC, * as named from "./index.mjs";
import { constructorArgs, modulePlan, products } from "./modules.mjs";

test("each direct constructor maps to a separate WASM with matching HTML and argument types", () => {
  const beneficiary = Keypair.random().publicKey();
  const signer = Keypair.random().publicKey();
  const asset = Asset.native().contractId(Networks.TESTNET);
  const values = {
    quote:"QUOT:"+beneficiary,
    fee:3,
    interest:100,
    seller: beneficiary,
    goal: "10",
    beneficiary,
    duration: "2 days",
    cliff: "1 day",
    amount: "0.01",
    capacity: "2",
  };
  const binaries = new Set();
  for (const [kind, keys] of Object.entries(products)) {
    const wasm = readFileSync(
      new URL("./products/" + kind + ".wasm", import.meta.url),
    );
    assert(WebAssembly.validate(wasm));
    binaries.add(wasm.toString("base64"));
    const attrs = keys.map((k) => k + '="' + values[k] + '"').join(" ");
    const [entry] = CDC.parseHTML(
      "<curve-" + kind + ' name="test" ' + attrs + "></curve-" + kind + ">",
    );
    assert.equal(entry.kind, kind);
    assert.equal(typeof named[kind], "function");
    assert.equal(CDC[kind], named[kind]);
    const plan = modulePlan(kind, entry.options);
    const args = constructorArgs(wasm, plan, signer, asset, Networks.TESTNET);
    const constructor = CDC.inspect(wasm).methods.find(
      (m) => m.name === "__constructor",
    );
    assert.equal(args.length, constructor.inputs.length);
    assert.deepEqual(
      constructor.inputs
        .map((i) => i.name)
        .filter((n) => !["owner", "asset"].includes(n)),
      keys,
    );
    assert.throws(() => modulePlan(kind, { ...entry.options, unknown: true }));
  }
  assert.equal(binaries.size, Object.keys(products).length);
});
