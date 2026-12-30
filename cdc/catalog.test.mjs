import test from "node:test";
import assert from "node:assert/strict";
import { createCatalog, starters } from "./catalog.mjs";

test("browse and combine filters across starter modules", () => {
  const catalog = createCatalog();
  assert.equal(catalog.size, starters.length);
  assert.equal(new Set(catalog.filter().map((x) => x.kind)).size, 10);
  assert.deepEqual(catalog.categories(), [
    "Finance",
    "Community",
    "Education",
    "Wallets",
    "Governance",
    "Access",
    "DApps",
  ]);
  assert.deepEqual(catalog.sections("community"), ["Events", "Grants"]);
  assert.deepEqual(
    catalog.filter({
      category: "Community",
      section: "events",
      query: "meet",
      kind: "poll",
    }),
    [catalog.find("Meetup time")],
  );
  assert.deepEqual(catalog.filter({ section: "unknown" }), []);
  assert.equal(catalog.find("missing"), undefined);
  assert.throws(() => catalog.use("missing"));
});

test("bulk validation rejects collisions and invalid rules atomically", () => {
  const catalog = createCatalog([]);
  const item = starters[0];
  for (const invalid of [
    { ...item, name: "Another" },
    { ...item, slug: "other", name: item.slug.toUpperCase() },
    { ...item, slug: "other", name: "Other", options: { lock: "2 days" } },
    { ...item, slug: "other", name: "Other", options: { limit: "-1" } },
    { ...item, slug: "other", name: "Other", kind: "constructor" },
  ]) {
    assert.throws(() => catalog.declareAll([item, invalid]));
    assert.equal(catalog.size, 0);
    assert.deepEqual(catalog.categories(), []);
  }
  catalog.declare(item);
  assert.throws(() => catalog.declare(item));
});

test("copies and freezes templates, validates before invoking the runtime", async () => {
  const catalog = createCatalog([]);
  const source = structuredClone(starters.find((item) => item.kind === "poll"));
  catalog.declare(source);
  source.options.options.pop();
  const saved = catalog.find(source.slug);
  assert.throws(() => saved.options.options.pop());
  assert.equal(saved.options.options.length, 2);
  const calls = [];
  const runtime = {
    async poll(name, options) {
      calls.push([name, options]);
      return { id: "ok" };
    },
  };
  await assert.rejects(
    catalog.deploy(source.slug, "Today", runtime, { duration: "0 days" }),
  );
  await assert.rejects(catalog.deploy(source.slug, "", runtime));
  assert.equal(calls.length, 0);
  assert.deepEqual(
    await catalog.deploy(source.name, "Today", runtime, { duration: "1 hour" }),
    { id: "ok" },
  );
  assert.deepEqual(calls, [
    ["Today", { ...saved.options, duration: "1 hour" }],
  ]);
  assert.equal(saved.options.duration, "3 days");
});

test("index and resolve 2,500 distinct configurations", () => {
  const catalog = createCatalog([]);
  const batch = Array.from({ length: 2500 }, (_, i) => ({
    slug: "budget-" + i,
    name: "Budget " + i,
    category: "Finance",
    section: "Band " + Math.floor(i / 100),
    kind: "wallet",
    options: { limit: String(i + 1) },
  }));
  catalog.declareAll(batch);
  assert.equal(catalog.size, 2500);
  assert.equal(catalog.sections("Finance").length, 25);
  assert.equal(
    catalog.filter({ section: "Band 24", kind: "wallet" }).length,
    100,
  );
  for (const item of batch) {
    assert.equal(catalog.find(item.slug), catalog.find(item.name));
    assert.equal(catalog.use(item.slug).options.limit, item.options.limit);
  }
});
