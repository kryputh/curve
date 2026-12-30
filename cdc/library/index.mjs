import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { createHash } from "node:crypto";
import { families, features } from "./registry.mjs";
const entries = JSON.parse(
  readFileSync(new URL("./index.json", import.meta.url)),
);
const ids = new Map(
  Object.entries(entries).map(([id, [family, mask]]) => [
    family + ":" + mask,
    id,
  ]),
);
let bundle;
function names(family) {
  return features(family).map((group) => group[0]);
}
export function select(family, enabled = []) {
  const keys = names(family);
  if (
    !Array.isArray(enabled) ||
    new Set(enabled).size !== enabled.length ||
    enabled.some((name) => !keys.includes(name))
  )
    throw Error("Choose unique capabilities from " + keys.join(", "));
  const mask = enabled.reduce((m, k) => m | (1 << keys.indexOf(k)), 0);
  return ids.get(family + ":" + mask);
}
export function describe(id) {
  if (!Object.hasOwn(entries, id)) throw Error("Unknown CDC code hash.");
  const [family, mask] = entries[id];
  return {
    family,
    id,
    category: families[family][0],
    features: names(family).filter((_, i) => mask & (1 << i)),
  };
}
export function code(id) {
  if (!Object.hasOwn(entries, id)) throw Error("Unknown CDC code hash.");
  const [, , start, length] = entries[id];
  bundle ??= readFileSync(new URL("./contracts.bin", import.meta.url));
  const wasm = inflateRawSync(bundle.subarray(start, start + length), {
    maxOutputLength: 65536,
  });
  if (createHash("sha256").update(wasm).digest("hex") !== id)
    throw Error("Corrupt contract bundle.");
  return wasm;
}
export const library = Object.freeze({
  size: ids.size,
  select,
  describe,
  code,
  features: names,
  has: (id) => Object.hasOwn(entries, id),
  sections: () =>
    Object.entries(families).map(([family, [category]]) => ({
      family,
      category,
      features: names(family),
    })),
  find: ({ family, category, include = [], exclude = [] } = {}) =>
    Array.from(ids.values(), describe).filter(
      (item) =>
        (!family || family === item.family) &&
        (!category || category === item.category) &&
        include.every((k) => item.features.includes(k)) &&
        exclude.every((k) => !item.features.includes(k)),
    ),
});
