import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtime } from "./runtime.mjs";

function identity() {
  const previous = process.env.CURVE_HOME;
  process.env.CURVE_HOME = mkdtempSync(join(tmpdir(), "cdc-community-"));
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

ledger(
  "referendum",
  { capacity: 1, duration: "1 hour" },
  async (a, b, user, owner) => {
    await assert.rejects(b.vote(true));
    await assert.rejects(b.enroll(user));
    await a.enroll(user);
    assert.equal(await b.eligible(user), true);
    await b.vote(true);
    await assert.rejects(b.vote(false));
    await assert.rejects(a.enroll(owner));
    assert.equal(await a.yes(), 1);
    assert.equal(await a.no(), 0);
    assert.equal(await a.passed(), false);
  },
);

ledger("petition", { capacity: 2 }, async (a, b, user) => {
  await assert.rejects(b.sign());
  await a.publish("roadworks");
  await assert.rejects(a.publish("changed"));
  await b.sign();
  await assert.rejects(b.sign());
  await b.unsign();
  assert.equal(await a.signed(user), false);
  await a.sign();
  await b.sign();
  assert.equal(await a.signatures(), 2);
  assert.equal(await b.reached(), true);
  await assert.rejects(a.unsign());
});

ledger("delegation", {}, async (a, b, user, owner) => {
  await b.delegate(owner);
  assert.equal(await a.backing(owner), 1);
  assert.equal(await a.representative(user), owner);
  await assert.rejects(a.delegate(user));
  await b.recall();
  assert.equal(await a.backing(owner), 0);
  assert.equal(await b.representative(user), user);
  await assert.rejects(b.recall());
});

ledger("council", { capacity: 2 }, async (a, b, user) => {
  await a.nominate(1, user);
  await a.nominate(2, user);
  await assert.rejects(a.accept(1));
  await b.accept(1);
  await assert.rejects(b.accept(2));
  assert.equal(await a.member(1), user);
  assert.equal(await a.seats(), 1);
  await b.resign();
  assert.equal(await a.seats(), 2);
  await assert.rejects(b.accept(1));
});

ledger("motion", {}, async (a, b) => {
  const third = await identity().join("motion", a.id);
  const id = await b.propose("roadworks");
  await assert.rejects(a.decide(id, true));
  await assert.rejects(b.support(id));
  await assert.rejects(a.support(id));
  await third.support(id);
  await assert.rejects(third.decide(id, true));
  await a.decide(id, true);
  assert.equal(await b.status(id), 3);
  await assert.rejects(a.decide(id, false));
});

ledger(
  "veto",
  (user) => ({ beneficiary: user, duration: "1 hour" }),
  async (a, b) => {
    await assert.rejects(b.block());
    await a.publish("charter");
    assert.equal(await b.reference(), "charter");
    assert.equal(await b.effective(), false);
    await assert.rejects(a.block());
    await b.block();
    assert.equal(await a.blocked(), true);
    await assert.rejects(b.block());
    await assert.rejects(a.publish("amended"));
  },
);

ledger("quorum", { capacity: 2 }, async (a, b, user) => {
  await assert.rejects(b.enter());
  await a.start();
  await a.enter();
  await b.enter();
  assert.equal(await a.met(), true);
  await b.leave();
  assert.equal(await a.met(), false);
  await b.enter();
  await a.close();
  await a.start();
  assert.equal(await b.present(user), false);
  assert.equal(await b.count_here(), 0);
  await b.enter();
  assert.equal(await b.count_here(), 1);
});

ledger("attendance", { capacity: 2 }, async (a, b, user) => {
  await assert.rejects(b.mark(user, 1));
  await a.mark(user, 2);
  await assert.rejects(a.mark(user, 2));
  await assert.rejects(a.mark(user, 3));
  assert.equal(await b.complete(user), false);
  await a.mark(user, 1);
  assert.equal(await b.credits(user), 2);
  assert.equal(await b.complete(user), true);
});

ledger("waitlist", {}, async (a, b, user, owner) => {
  assert.equal(await b.enqueue(), 1);
  await assert.rejects(b.enqueue());
  await a.enqueue();
  await assert.rejects(b.serve());
  assert.equal(await a.serve(), user);
  assert.equal(await b.enqueue(), 3);
  assert.equal(await b.front(), owner);
  assert.equal(await b.waiting(), 2);
});

ledger("directory", {}, async (a, b, user) => {
  await b.update("ref-1");
  await assert.rejects(b.verify(user, 1));
  await a.verify(user, 1);
  assert.equal(await b.verified(user), true);
  await b.update("ref-2");
  assert.equal(await a.verified(user), false);
  await assert.rejects(a.verify(user, 1));
  await a.verify(user, 2);
  assert.equal(await a.verified(user), true);
});

ledger("rota", { capacity: 2 }, async (a, b, user, owner) => {
  await a.assign(user);
  await assert.rejects(a.assign(user));
  await assert.rejects(b.finish());
  await a.assign(owner);
  await assert.rejects(a.finish());
  await b.finish();
  assert.equal(await b.current(), owner);
  await a.finish();
  assert.equal(await a.current(), user);
  assert.equal(await a.completed(user), 1);
});

ledger("classroom", { capacity: 1 }, async (a, b, user, owner) => {
  await assert.rejects(b.enroll());
  await a.invite(user);
  await a.invite(owner);
  await b.enroll();
  await assert.rejects(a.enroll());
  await b.drop();
  assert.equal(await a.remaining(), 1);
  await a.close();
  await assert.rejects(a.enroll());
});

ledger("gradebook", { capacity: 2 }, async (a, b, user) => {
  await assert.rejects(b.grade(user, 1, 100));
  await assert.rejects(a.grade(user, 1, 101));
  await a.grade(user, 1, 0);
  await assert.rejects(a.grade(user, 1, 90));
  await assert.rejects(b.average(user));
  await a.grade(user, 2, 95);
  assert.equal(await b.average(user), 47);
});

ledger("syllabus", { capacity: 2 }, async (a, b, user) => {
  await a.publish("lesson-1");
  await a.publish("lesson-2");
  await assert.rejects(b.submit(2, "work"));
  await b.submit(1, "draft");
  await a.review(user, 1, false);
  assert.equal(await a.progress(user), 0);
  await b.submit(1, "final");
  await a.review(user, 1, true);
  await b.submit(2, "new");
  await assert.rejects(a.review(user, 1, true));
  assert.equal(await a.submission(user), "new");
  assert.equal(await b.progress(user), 1);
});

ledger(
  "scholarship",
  { capacity: 1, duration: "20 seconds" },
  async (a, b, user, owner) => {
    await b.apply("application-1");
    await a.apply("application-2");
    const closes = await a.closes();
    await new Promise((r) =>
      setTimeout(r, Math.max(0, closes.getTime() - Date.now() + 3000)),
    );
    await a.offer(user);
    await assert.rejects(a.offer(owner));
    await b.respond(false);
    assert.equal(await a.remaining(), 1);
    await a.offer(owner);
    await a.respond(true);
    assert.equal(await b.status(owner), 3);
    await assert.rejects(a.respond(false));
  },
);

ledger("follows", {}, async (a, b, user, owner) => {
  await b.follow(owner);
  await assert.rejects(b.follow(owner));
  assert.equal(await a.followers(owner), 1);
  await a.block(user);
  assert.equal(await b.following(user, owner), false);
  assert.equal(await a.followers(owner), 0);
  await assert.rejects(b.follow(owner));
  await a.unblock(user);
  await b.follow(owner);
  await b.unfollow(owner);
  assert.equal(await a.followers(owner), 0);
});

ledger("endorsements", { capacity: 1 }, async (a, b, user, owner) => {
  await assert.rejects(b.endorse(user, "rust"));
  await b.endorse(owner, "rust");
  await assert.rejects(b.endorse(owner, "go"));
  assert.equal(await a.support(owner, "rust"), 1);
  await b.retract(owner, "rust");
  await b.endorse(owner, "go");
  assert.equal(await a.support(owner, "rust"), 0);
  assert.equal(await a.support(owner, "go"), 1);
});

ledger("moderation", { capacity: 2 }, async (a, b) => {
  await b.flag("post");
  await assert.rejects(b.flag("post"));
  assert.equal(await a.hidden("post"), false);
  await a.flag("post");
  assert.equal(await a.hidden("post"), true);
  await assert.rejects(b.rule("post", false));
  await a.rule("post", false);
  assert.equal(await b.hidden("post"), false);
  assert.equal(await b.decided("post"), true);
  await assert.rejects(a.rule("post", true));
});

ledger("ratings", {}, async (a, b, user) => {
  await assert.rejects(b.rate("book", 5));
  await a.permit(user, "book");
  await assert.rejects(b.rate("book", 6));
  await b.rate("book", 4);
  await b.rate("book", 3);
  assert.equal(await a.reviews("book"), 1);
  assert.equal(await a.average("book"), 300);
  await assert.rejects(a.permit(user, "book"));
});

ledger("forum", {}, async (a, b) => {
  const id = await a.ask("question");
  await assert.rejects(a.reply(id, "self"));
  const index = await b.reply(id, "answer");
  await assert.rejects(b.accept(id, index));
  await a.accept(id, index);
  assert.equal(await b.accepted(id), index);
  assert.equal(await a.answer(id, index), "answer");
  await assert.rejects(b.reply(id, "late"));
});
