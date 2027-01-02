import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { direct } from "./direct.mjs";
import { extra } from "./modules.mjs";
import { native } from "./native.mjs";

const root = fileURLToPath(new URL("./", import.meta.url));
const catalog = JSON.parse(
  readFileSync(new URL("./sectors/catalog.json", import.meta.url), "utf8"),
);
const cases = catalog.sectors.flatMap((sector) =>
  sector.subsectors.flatMap((subsector) => subsector.usecases),
);
const implemented = new Set(cases.flatMap((entry) => entry.implementations));
const original = ["wallet", "vault", "poll", "passes", "workflow"];
// Construct only the native API surface. These callbacks must never execute.
const unavailable = () => assert.fail("Catalog checks must not contact a ledger");
const nativeAPIs = native({}, unavailable, unavailable);
const nativeNames = new Set(
  Object.entries(nativeAPIs).flatMap(([group, methods]) =>
    Object.keys(methods).map((method) => `${group}.${method}`),
  ),
);
const knownImplementations = new Set([
  ...extra,
  ...original,
  ...nativeNames,
  "contract",
  "openContract",
  "usingAsset",
  // An internal invocation path, not a public constructor or a source filename.
  "runtime.invoke",
]);

function text(value, label, minimum = 1) {
  assert.equal(typeof value, "string", `${label} must be text`);
  assert.ok(value.trim().length >= minimum, `${label} needs meaningful text`);
  assert.equal(value, value.trim(), `${label} has surrounding whitespace`);
}

function unique(values, label) {
  assert.equal(new Set(values).size, values.length, `${label} must be unique`);
}

test("sector navigation and behavior IDs are unique, stable slugs", () => {
  assert.ok(Number.isInteger(catalog.schema_version) && catalog.schema_version > 0);
  assert.ok(catalog.sectors.length > 0);
  const ids = [];
  for (const sector of catalog.sectors) {
    assert.match(sector.id, /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);
    ids.push(sector.id);
    text(sector.name, sector.id);
    text(sector.scope, `${sector.id} scope`, 20);
    assert.ok(["partial", "gap"].includes(sector.assessment), sector.id);
    assert.ok(sector.subsectors.length > 0, sector.id);
    for (const subsector of sector.subsectors) {
      assert.match(subsector.id, /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/);
      assert.ok(subsector.id.startsWith(`${sector.id}.`), subsector.id);
      ids.push(subsector.id);
      text(subsector.name, subsector.id);
      assert.ok(subsector.usecases.length > 0, subsector.id);
      for (const entry of subsector.usecases) {
        assert.match(entry.id, /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/);
        // Behavior IDs are sector-qualified, independent of navigation groups.
        assert.ok(entry.id.startsWith(`${sector.id}.`), entry.id);
        ids.push(entry.id);
        text(entry.name, entry.id);
        text(entry.behavior, `${entry.id} behavior`, 20);
        assert.notEqual(entry.behavior, entry.name, entry.id);
      }
    }
  }
  unique(ids, "Sector, subsector and behavior IDs");
});

test("coverage, priority and verification values have documented definitions", () => {
  assert.deepEqual(Object.keys(catalog.status_definitions).sort(), [
    "external", "gap", "implemented", "native", "partial",
  ]);
  assert.deepEqual(Object.keys(catalog.priority_definitions).sort(), ["P0", "P1", "P2"]);
  for (const [label, definitions] of Object.entries({
    coverage: catalog.status_definitions,
    priority: catalog.priority_definitions,
    verification: catalog.verification_policy.levels,
  })) {
    assert.ok(Object.keys(definitions).length > 0, label);
    for (const [key, definition] of Object.entries(definitions)) {
      text(definition, `${label}.${key}`, 20);
    }
  }
  for (const entry of cases) {
    assert.ok(Object.hasOwn(catalog.status_definitions, entry.coverage), entry.id);
    assert.ok(Object.hasOwn(catalog.priority_definitions, entry.priority), entry.id);
    assert.ok(Object.hasOwn(catalog.verification_policy.levels, entry.verification.level), entry.id);
  }
});

test("coverage claims distinguish gaps, partial behavior and component evidence", () => {
  for (const entry of cases) {
    assert.ok(Array.isArray(entry.implementations), entry.id);
    unique(entry.implementations, `${entry.id} implementations`);
    const unsupported = ["gap", "external"].includes(entry.coverage);
    if (unsupported) {
      assert.deepEqual(entry.implementations, [], entry.id);
      assert.equal(entry.verification.level, "none", entry.id);
      assert.deepEqual(entry.verification.evidence, [], entry.id);
    } else {
      assert.ok(entry.implementations.length > 0, entry.id);
      assert.notEqual(entry.verification.level, "none", entry.id);
    }
    if (entry.coverage === "partial") {
      text(entry.limitations, `${entry.id} limitations`, 30);
      assert.notEqual(entry.limitations, entry.behavior, entry.id);
    }
    if (entry.coverage === "native") {
      assert.ok(entry.implementations.every((name) => nativeNames.has(name)), entry.id);
    }
    if (entry.verification.level === "source_inspected") {
      assert.equal(entry.coverage, "partial", entry.id);
    }
    if (entry.verification.level === "mixed_component_evidence") {
      const levels = entry.verification.component_levels;
      assert.deepEqual(Object.keys(levels).sort(), [...entry.implementations].sort(), entry.id);
      for (const level of Object.values(levels)) {
        assert.ok(Object.hasOwn(catalog.verification_policy.levels, level), entry.id);
        assert.ok(!["none", "mixed_component_evidence"].includes(level), entry.id);
      }
    }
  }
});

test("implementation references are known and evidence points to repository files", () => {
  for (const entry of cases) {
    for (const name of entry.implementations) {
      assert.ok(knownImplementations.has(name), `${entry.id}: unknown implementation ${name}`);
    }
    const evidence = entry.verification.evidence;
    assert.ok(Array.isArray(evidence), entry.id);
    unique(evidence, `${entry.id} evidence`);
    if (entry.implementations.length) assert.ok(evidence.length > 0, entry.id);
    for (const filename of evidence) {
      text(filename, `${entry.id} evidence path`);
      assert.ok(!isAbsolute(filename), `${entry.id}: evidence must be repository-relative`);
      const path = resolve(root, filename);
      const within = relative(root, path);
      assert.ok(within && !within.startsWith("..") && !isAbsolute(within), entry.id);
      assert.ok(statSync(path).isFile(), `${entry.id}: missing evidence file ${filename}`);
    }
  }
});

test("every registered direct and original contract has a functional mapping", () => {
  const required = new Set([...Object.keys(direct), ...extra, ...original]);
  const missing = [...required].filter((name) => !implemented.has(name));
  assert.deepEqual(missing, [], `Missing functional mappings: ${missing.join(", ")}`);
});

test("financial and recovery use cases do not claim unrelated primitives", () => {
  const boundaries = {
    "trading.constant-product-amm": ["bonding", "limitbook", "vaultshares"],
    "trading.lp-shares": ["bonding", "limitbook", "vaultshares"],
    "lending.collateral-loan": ["netting", "timebank", "bookloan"],
    "wallets.smart-account": ["guardian", "inheritance", "joint"],
    "wallets.key-recovery": ["guardian", "inheritance"],
    "infrastructure.oracle-validation": ["feed"],
    "stellar.sponsorship": ["sponsorship"],
  };
  const byId = new Map(cases.map((entry) => [entry.id, entry]));
  for (const [id, unrelated] of Object.entries(boundaries)) {
    const entry = byId.get(id);
    assert.ok(entry, `Missing established use-case ID ${id}`);
    assert.ok(entry.implementations.every((name) => !unrelated.includes(name)), id);
  }
});
