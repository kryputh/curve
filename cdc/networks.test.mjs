import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { Networks, Keypair, Asset, scValToNative } from "@stellar/stellar-sdk";
import { runtime } from "./runtime.mjs";
import { connect } from "./chain.mjs";
import { request } from "./bridge.mjs";
import { amount, plan } from "./definition.mjs";

test("networks stay isolated and promotion rebuilds constructor with new asset and owner", async () => {
  process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdk-net-"));
  const key = Keypair.random();
  process.env.CURVE_MAINNET_ADDRESS = key.publicKey();
  process.env.CURVE_MAINNET_SECRET = key.secret();
  const deployed = [];
  let digest = createHash("sha256")
    .update(readFileSync(new URL("./money/money.wasm", import.meta.url)))
    .digest("hex");
  const fake = (network) => ({
    network,
    verify: async () => {},
    fund: async () => {},
    ensureNative: async () => {},
    codeHash: async () => digest,
    deploy: async (_, wasm, args, salt) => {
      deployed.push(args.map((v) => scValToNative(v)));
      return salt.toString("hex");
    },
  });
  const source = runtime("testnet", fake(Networks.TESTNET));
  const dest = runtime("mainnet", fake(Networks.PUBLIC));
  const vault = await source.vault("travel", { lock: "7 days", limit: "1.25" });
  const { name, rules } = await source.source(vault);
  const promoted = await dest.ensure(name, rules);
  assert.notEqual(promoted.id, vault.id);
  assert.deepEqual(deployed[0], [
    await source.account(),
    Asset.native().contractId(Networks.TESTNET),
    604800n,
    12500000n,
  ]);
  assert.deepEqual(deployed[1], [
    key.publicKey(),
    Asset.native().contractId(Networks.PUBLIC),
    604800n,
    12500000n,
  ]);
  assert.equal((await dest.ensure(name, rules)).id, promoted.id);
  digest = "other";
  await assert.rejects(source.source(vault), /does not match/);
  await assert.rejects(dest.source(promoted), /Testnet/);
});
test("invalid network and money instructions stop before signing", async () => {
  delete process.env.CURVE_MAINNET_RPC;
  assert.throws(() => connect("mainnet"), /HTTPS/);
  assert.throws(() => connect("other"), /network/);
  assert.throws(() => plan("wallet", { lock: "3 days" }), /Unsupported/);
  for (const n of ["0", "-1", "0.00000001", " 2", "1e3"])
    assert.throws(() => amount(n));
  for (const op of ["constructor", "__proto__", "deploy"])
    await assert.rejects(request({ op }));
  await assert.rejects(
    request({ op: "create", network: "mainnet", kind: "vault" }),
  );
});
