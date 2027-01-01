import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtime } from "./runtime.mjs";

function identity() {
  const previous = process.env.CURVE_HOME;
  process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdc-learning-"));
  try {
    return runtime("local");
  } finally {
    if (previous === undefined) delete process.env.CURVE_HOME;
    else process.env.CURVE_HOME = previous;
  }
}

function ledger(kind, options, exercise) {
  test(kind, { skip: process.env.CURVE_LOCAL !== "1" }, async () => {
    const chair = identity();
    const guest = identity();
    const user = await guest.account();
    const owner = await chair.account();
    const config = typeof options === "function" ? options(user) : options;
    const admin = await chair[kind](kind, config);
    const member = await guest.join(kind, admin.id);
    await exercise(admin, member, user, owner);
  });
}

ledger("bookloan", { capacity: 3, duration: "3 days" }, async (a, b, user) => {
  await assert.rejects(b.checkout(1, user));
  await assert.rejects(a.checkout(4, user));
  await a.checkout(1, user);
  await assert.rejects(a.checkout(1, user));
  assert.equal(await b.borrower(1), user);
  const before = await b.due(1);
  await a.renew(1);
  assert.equal((await b.due(1)) - before, 3 * 86400 * 1000);
  await assert.rejects(a.renew(1));
  await a.checkin(1);
  assert.equal(await b.borrowed(1), false);
  await a.checkout(1, user);
  await a.renew(1);
  assert.equal(await b.overdue(1), false);
});

ledger("exam", { duration: "30 minutes" }, async (a, b, user) => {
  await assert.rejects(b.start());
  await a.invite(user);
  await assert.rejects(b.submit("early"));
  await b.start();
  await assert.rejects(b.start());
  await b.submit("response");
  assert.equal(await a.submitted(user), true);
  assert.equal(await a.answer(user), "response");
  await assert.rejects(b.submit("new"));
  await assert.rejects(a.invite(user));
});

ledger("prerequisite", {}, async (a, b, user) => {
  const first = await a.course(0);
  const second = await a.course(first);
  await assert.rejects(a.course(second + 1));
  assert.equal(await b.eligible(user, second), false);
  await assert.rejects(a.complete(user, second));
  await assert.rejects(b.complete(user, first));
  await a.complete(user, first);
  assert.equal(await b.eligible(user, second), true);
  await a.complete(user, second);
  assert.equal(await b.completed(user, second), true);
  await assert.rejects(a.complete(user, second));
});

ledger("mentorship", { capacity: 1 }, async (a, b, user, owner) => {
  await assert.rejects(b.request(user));
  await b.request(owner);
  await assert.rejects(b.accept(user));
  await a.accept(user);
  assert.equal(await b.active_match(user), true);
  assert.equal(await b.available(owner), 0);
  await a.dismiss(user);
  assert.equal(await b.available(owner), 1);
  await b.request(owner);
  await a.accept(user);
  await b.withdraw();
  assert.equal(await a.available(owner), 1);
});

ledger(
  "officehours",
  { capacity: 3, duration: "1 day" },
  async (a, b, user) => {
    await assert.rejects(b.book(4));
    await b.book(1);
    await assert.rejects(a.book(1));
    await b.book(2);
    assert.equal(await a.appointment(user), 2);
    assert.equal(await a.reserved(1), false);
    await a.book(1);
    await assert.rejects(b.book(1));
    assert.equal(await a.appointment(user), 2);
    await assert.rejects(a.complete(2));
    await b.cancel();
    assert.equal(await a.reserved(2), false);
  },
);

ledger(
  "debate",
  (user) => ({ beneficiary: user, capacity: 2 }),
  async (a, b, user, owner) => {
    await assert.rejects(b.argue("too-early"));
    await a.argue("start");
    assert.equal(await a.next(), user);
    await assert.rejects(a.argue("duplicate"));
    await b.argue("reply");
    assert.equal(await b.speaker(1), owner);
    assert.equal(await a.argument(2), "reply");
    assert.equal(await a.finished(), true);
    await assert.rejects(a.argue("late"));
  },
);

ledger("guestbook", {}, async (a, b, user) => {
  await b.write("draft");
  await b.withdraw();
  await b.write("final");
  await assert.rejects(a.review(user, "draft", true));
  await assert.rejects(b.review(user, "final", true));
  await a.review(user, "final", true);
  assert.equal(await a.entries(), 1);
  assert.equal(await b.published(1), "final");
  assert.equal(await b.author(1), user);
  await assert.rejects(b.write("duplicate"));
});

ledger("authorship", {}, async (a, b, user, owner) => {
  await a.propose(user, "story");
  await assert.rejects(b.retract("story"));
  await a.retract("story");
  await assert.rejects(b.confirm("story", owner));
  await a.propose(user, "story");
  await assert.rejects(a.confirm("story", owner));
  await assert.rejects(b.confirm("story", user));
  await b.confirm("story", owner);
  assert.equal(await a.confirmed("story"), true);
  await assert.rejects(a.retract("story"));
});

ledger("newsroom", {}, async (a, b) => {
  await assert.rejects(b.publish("unauthorized"));
  const id = await a.publish("original");
  await assert.rejects(a.correct(id, 1, "original"));
  await a.correct(id, 1, "update");
  await assert.rejects(a.correct(id, 1, "stale"));
  assert.equal(await b.edition(id, 1), "original");
  assert.equal(await b.edition(id, 2), "update");
  await a.retract(id);
  await assert.rejects(a.correct(id, 2, "late"));
  assert.equal(await b.retracted(id), true);
});

ledger("circle", { capacity: 3 }, async (a, b, user, owner) => {
  const signer = identity();
  const third = await signer.join("circle", a.id);
  const guest = await signer.account();
  await assert.rejects(b.join(owner));
  await a.invite(user);
  await b.join(owner);
  await b.invite(guest);
  await b.leave();
  await a.invite(user);
  await b.join(owner);
  await assert.rejects(third.join(user));
  await b.invite(guest);
  await third.join(user);
  assert.equal(await a.members(), 3);
  await assert.rejects(b.leave());
  await third.leave();
  await b.leave();
  assert.equal(await a.members(), 1);
});
