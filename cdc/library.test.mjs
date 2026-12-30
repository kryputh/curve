import test from "node:test";
import assert from "node:assert/strict";
import { library } from "./library/index.mjs";
import { features } from "./library/registry.mjs";
import { inspect } from "./abi.mjs";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

function executable(bytes) {
  let i = 8;
  while (i < bytes.length) {
    const code = bytes[i++];
    let len = 0,
      shift = 0,
      octet;
    do {
      octet = bytes[i++];
      len += (octet & 127) * 2 ** shift;
      shift += 7;
    } while (octet & 128);
    if (code === 10) return bytes.subarray(i, i + len);
    i += len;
  }
  throw Error("Missing WASM code");
}
test("all linked contracts independently validate with distinct code and matching ABIs", () => {
  const digests = new Set();
  const entries = library.find();
  assert.equal(entries.length, 4096);
  for (const { family, id, features: enabled } of entries) {
    assert.equal(library.select(family, enabled), id);
    const binary = library.code(id);
    assert.ok(WebAssembly.validate(binary));
    const mod = new WebAssembly.Module(binary);
    const methods = inspect(binary)
      .methods.map((m) => m.name)
      .sort();
    assert.deepEqual(
      WebAssembly.Module.exports(mod)
        .filter((e) => e.kind === "function")
        .map((e) => e.name)
        .sort(),
      methods,
    );
    for (const group of features(family))
      for (const key of group)
        assert.equal(methods.includes(key), enabled.includes(group[0]));
    const digest = createHash("sha256")
      .update(executable(binary))
      .digest("hex");
    assert.ok(!digests.has(digest));
    digests.add(digest);
  }
  for (const { family, features } of library.sections()) {
    assert.deepEqual(
      inspect(library.code(library.select(family, features))),
      inspect(
        readFileSync(new URL("./library/" + family + ".wasm", import.meta.url)),
      ),
    );
  }
});
