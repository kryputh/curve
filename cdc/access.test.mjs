import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtime } from "./runtime.mjs";

function identity() {
  process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdc-access-"));
  return runtime("local");
}

const ledger = (name, run) =>
  test(name, { skip: process.env.CURVE_LOCAL !== "1" }, () =>
    run(identity(), identity()),
  );

ledger(
  "roles require the issuer and isolate each user and role",
  async (a, b) => {
    const admin = await a.roles("editors", {});
    const member = await b.join("roles", admin.id);
    const user = await b.account();
    await assert.rejects(member.grant(user, "editor"));
    await assert.rejects(admin.grant(user, ""));
    await admin.grant(user, "editor");
    assert.equal(await member.has(user, "editor"), true);
    assert.equal(await member.has(user, "writer"), false);
    assert.equal(await member.has(await a.account(), "editor"), false);
    await assert.rejects(admin.grant(user, "editor"));
    await assert.rejects(member.revoke(user, "editor"));
    await admin.revoke(user, "editor");
    assert.equal(await member.has(user, "editor"), false);
  },
);

ledger("only the issuer can issue or revoke credentials", async (a, b) => {
  const issuer = await a.credentials("training", { duration: "1 day" });
  const member = await b.join("training", issuer.id);
  const user = await b.account();
  assert.equal(await member.valid(1), false);
  await assert.rejects(member.issue(user, "course-1"));
  await assert.rejects(issuer.issue(user, ""));
  const id = await issuer.issue(user, "course-1");
  assert.equal(await member.holder(id), user);
  assert.equal(await member.reference(id), "course-1");
  assert.equal(await member.valid(id), true);
  await assert.rejects(member.revoke(id));
  await issuer.revoke(id);
  assert.equal(await member.valid(id), false);
  await assert.rejects(issuer.revoke(id));
  const next = await issuer.issue(user, "course-2");
  assert.equal(next, id + 1);
  assert.equal(await member.valid(next), true);
  assert.equal(await member.valid(id), false);
});

ledger("credentials expire without an issuer transaction", async (a) => {
  const issuer = await a.credentials("temporary", { duration: "1 second" });
  const id = await issuer.issue(await a.account(), "temporary-access");
  assert.ok((await issuer.expires(id)) instanceof Date);
  for (let i = 0; i < 30 && (await issuer.valid(id)); i++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.equal(await issuer.valid(id), false);
});

ledger("registry prevents overwrites and honors transfers", async (a, b) => {
  const names = await a.registry("names", {});
  const member = await b.join("names", names.id);
  const owner = await a.account();
  assert.equal(await member.resolve("root"), owner);
  for (const bad of ["", "-bad", "bad-", "Bad", "a".repeat(33), "a.b"]) {
    await assert.rejects(member.register(bad));
  }
  const label = "team-42";
  await member.register(label);
  assert.equal(await names.taken(label), true);
  assert.equal(await names.resolve(label), await b.account());
  await assert.rejects(names.register(label));
  await assert.rejects(names.release(label));
  await assert.rejects(names.transfer(label, owner));
  await member.transfer(label, owner);
  assert.equal(await member.resolve(label), owner);
  await assert.rejects(member.release(label));
  await names.release(label);
  assert.equal(await names.taken(label), false);
  await assert.rejects(member.resolve(label));
  await member.register(label);
  assert.equal(await names.resolve(label), await b.account());
});
