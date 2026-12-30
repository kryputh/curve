// Offline linker for CDC's own Rust modules. Only standalone exports are optional.
// Replace their bodies with traps, remove exports, and prune the Soroban spec.
// Function indexes remain unchanged. No application-supplied Wasm is rewritten.
import { contract } from "@stellar/stellar-sdk";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { deflateRawSync } from "node:zlib";
import { families, features } from "./registry.mjs";
const b = Buffer.from,
  cat = Buffer.concat;
function leb(n) {
  return n < 128 ? b([n]) : cat([b([128 | (n & 127)]), leb(n >>> 7)]);
}
function chunk(body) {
  return cat([leb(body.length), body]);
}
function cursor(buf) {
  let at = 0;
  function byte() {
    if (at >= buf.length) throw Error("Truncated WASM");
    return buf[at++];
  }
  function uint() {
    let n = 0,
      m = 1;
    for (let i = 0; i < 5; i++) {
      let x = byte();
      n += (x & 127) * m;
      if (!(x & 128)) return n;
      m *= 128;
    }
    throw Error("Bad LEB");
  }
  function take() {
    let size = uint(),
      end = at + size;
    if (end > buf.length) throw Error("Truncated section");
    let v = buf.subarray(at, end);
    at = end;
    return v;
  }
  return { byte, uint, take, more: () => at < buf.length };
}
function vector(items) {
  return cat([leb(items.length), ...items]);
}
function compiler(family) {
  const code = readFileSync(new URL(family + ".wasm", import.meta.url));
  const module = new WebAssembly.Module(code);
  const offset = WebAssembly.Module.imports(module).filter(
    (x) => x.kind === "function",
  ).length;
  const spec = contract.Spec.fromWasm(code).entries.map((x) => [
    x.value.name.toString(),
    x.toXdr(),
  ]);
  const reader = cursor(code.subarray(8)),
    sections = [];
  const optional = features(family);
  const items = [],
    bodies = [];
  while (reader.more()) {
    const id = reader.byte(),
      body = reader.take(),
      r = cursor(body);
    let name = "";
    if (id === 0) name = r.take().toString();
    if (id === 7) {
      for (let n = r.uint(); n--; ) {
        const key = r.take(),
          kind = r.byte(),
          idx = r.uint();
        items.push({
          name: key.toString(),
          idx,
          kind,
          data: cat([chunk(key), b([kind]), leb(idx)]),
        });
      }
    }
    if (id === 10) for (let n = r.uint(); n--; ) bodies.push(chunk(r.take()));
    sections.push({ id, body, name });
  }
  for (const name of optional.flat())
    if (!items.some((x) => x.name === name && x.kind === 0))
      throw Error("Missing " + name);
  return (mask) => {
    const omit = new Set(
      optional.flatMap((group, i) => (mask & (1 << i) ? [] : group)),
    );
    const drop = new Set(
      items.filter((x) => omit.has(x.name)).map((x) => x.idx),
    );
    const keep = items.filter((x) => !omit.has(x.name));
    if (keep.some((x) => x.kind === 0 && drop.has(x.idx)))
      throw Error("Aliased export");
    const executable = vector(
      bodies.map((body, i) => (drop.has(i + offset) ? b([3, 0, 0, 11]) : body)),
    );
    const binary = cat([
      code.subarray(0, 8),
      ...sections.map(({ id, body, name }) => {
        if (id === 7) body = vector(keep.map((x) => x.data));
        if (id === 10) body = executable;
        if (name === "contractspecv0")
          body = cat([
            chunk(b(name)),
            ...spec.filter(([k]) => !omit.has(k)).map((x) => x[1]),
          ]);
        return cat([b([id]), chunk(body)]);
      }),
    ]);
    if (!WebAssembly.validate(binary)) throw Error("Invalid output");
    return { binary, executable };
  };
}
const hash = (data) => createHash("sha256").update(data).digest("hex");
const index = {},
  out = [],
  seen = new Set();
let offset = 0;
for (const family of Object.keys(families)) {
  const compile = compiler(family);
  for (let mask = 0; mask < 2 ** features(family).length; mask++) {
    const { binary, executable } = compile(mask);
    const digest = hash(executable);
    if (seen.has(digest))
      throw Error("Duplicate code section " + family + " " + mask);
    seen.add(digest);
    const z = deflateRawSync(binary);
    index[hash(binary)] = [family, mask, offset, z.length];
    out.push(z);
    offset += z.length;
  }
  console.log(family, seen.size, "cumulative distinct executable sections");
}
writeFileSync(new URL("contracts.bin", import.meta.url), cat(out));
writeFileSync(
  new URL("index.json", import.meta.url),
  JSON.stringify(index, null, 0) + "\n",
);
