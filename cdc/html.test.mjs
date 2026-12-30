import test from "node:test";
import assert from "node:assert/strict";
import { parseHTML, deployHTML } from "./html.mjs";

const wallet = '<curve-wallet name="Tips"></curve-wallet>';
const fragment = `
  ${wallet}
  <curve-vault name="Rent" limit="1.2500000" lock='2 days'></curve-vault>
  <curve-workflow name="Ship" stages="New | Done" self-service="false"></curve-workflow>
  <curve-poll name="City" question="Where?" duration="1 week" options="Lagos|London"></curve-poll>
  <curve-passes name="Doors" title="Q &amp; A" capacity="20"></curve-passes>
`;

test("maps all five tags to CDC inputs, keeping exact XLM amounts", () => {
  assert.deepEqual(parseHTML(fragment), [
    { name: "Tips", kind: "wallet", options: {} },
    {
      name: "Rent",
      kind: "vault",
      options: { limit: "1.2500000", lock: "2 days" },
    },
    {
      name: "Ship",
      kind: "workflow",
      options: { stages: ["New", "Done"], selfService: false },
    },
    {
      name: "City",
      kind: "poll",
      options: {
        question: "Where?",
        duration: "1 week",
        options: ["Lagos", "London"],
      },
    },
    {
      name: "Doors",
      kind: "passes",
      options: { title: "Q & A", capacity: 20 },
    },
  ]);
});

test("calls CDC in source order and returns named clients", async () => {
  const calls = [];
  const cdc = Object.fromEntries(
    parseHTML(fragment).map(({ kind }) => [
      kind,
      async (name, options) => {
        calls.push({ name, kind, options });
        return { id: name };
      },
    ]),
  );
  const clients = await deployHTML(fragment, cdc);
  assert.deepEqual(calls, parseHTML(fragment));
  assert.deepEqual(clients.Ship, { id: "Ship" });
});

test("rejects invalid batches before any writes", async () => {
  let writes = 0;
  const cdc = {
    wallet() {
      writes++;
    },
  };
  for (const invalid of [
    wallet,
    "<script>alert(1)</script>",
    '<curve-wallet name="Foo" onclick="run()"></curve-wallet>',
    '<curve-wallet name="Foo" secret="hidden"></curve-wallet>',
    '<curve-wallet name="Foo" lock="1 week"></curve-wallet>',
    '<curve-wallet name="Foo" name="Bar"></curve-wallet>',
    '<curve-wallet name="Foo"></curve-vault>',
    '<curve-wallet name="Foo"/>',
    '<curve-wallet name="Foo" limit="0"></curve-wallet>',
    '<curve-wallet name="Foo"limit="5"></curve-wallet>',
    '<curve-wallet name="Foo" constructor="x"></curve-wallet>',
    '<curve-passes name="Party" title="&unknown;" capacity="1"></curve-passes>',
    '<curve-workflow name="x" stages="a|a"></curve-workflow>',
    '<curve-workflow name="x" stages="a|b" self-service="yes"></curve-workflow>',
    ...[
      "prototype",
      "constructor",
      "__proto__",
      "then",
      "S" + "A".repeat(55),
    ].map((n) => wallet.replace("Tips", n)),
  ]) {
    assert.throws(() => parseHTML(wallet + invalid));
    await assert.rejects(deployHTML(wallet + invalid, cdc));
  }
  await assert.rejects(deployHTML(fragment, cdc), /Missing CDC/);
  assert.equal(writes, 0);
  assert.throws(() => parseHTML(" "));
  assert.throws(() => parseHTML(wallet + " ".repeat(65536)));
});
