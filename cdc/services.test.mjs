import test from "node:test";
import assert from "node:assert/strict";
import {runtime} from "./runtime.mjs";
import {mkdtempSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
function identity(){
 process.env.CURVE_HOME=mkdtempSync(join(tmpdir(),"cdc-services-"));
 return runtime("local");
}
const a=identity(),b=identity();
test("quota", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.quota("quota",{capacity:2,duration:"1 hour"});
const d=await b.join("quota",c.id);
await assert.rejects(d.charge(guest,1));await c.charge(guest,2);assert.equal(await d.left(guest),0);await assert.rejects(c.charge(guest,1));
});
test("lease", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.lease("lease",{duration:"1 hour"});
const d=await b.join("lease",c.id);
const n=await c.acquire();await assert.rejects(d.release(n));await c.release(n);assert.equal(await d.acquire(),n+1);await assert.rejects(d.release(n));
});
test("consent", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.consent("consent",{duration:"1 hour"});
const d=await b.join("consent",c.id);
const me=await a.account(); await c.permit(guest,"billing");assert(await d.allowed(me,guest,"billing"));await d.decline(me,"billing");assert.equal(await c.allowed(me,guest,"billing"),false);
});
test("feed", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.feed("feed",{duration:"1 hour"});
const d=await b.join("feed",c.id);
assert.equal(await c.fresh(),false);await assert.rejects(d.publish(1,9));await c.publish(1,7);await assert.rejects(c.publish(1,8));assert.equal(await d.latest(),7);
});
test("journal", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.journal("journal",{});
const d=await b.join("journal",c.id);
const id=await c.append("packaged");await assert.rejects(d.seal());await c.seal();await assert.rejects(c.append("void"));assert.equal(await d.entry(id),"packaged");
});
test("circuit", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.circuit("circuit",{beneficiary:guest,duration:"1 hour"});
const d=await b.join("circuit",c.id);
await assert.rejects(c.trip());await d.trip();assert(await c.open());await assert.rejects(c.reset());await assert.rejects(d.trip());
});
test("handover", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.handover("handover",{duration:"1 hour"});
const d=await b.join("handover",c.id);
await c.nominate(guest);await assert.rejects(c.accept());await d.accept();assert.equal(await c.controller(),guest);await assert.rejects(c.nominate(guest));
});
test("heartbeat", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.heartbeat("heartbeat",{duration:"1 hour"});
const d=await b.join("heartbeat",c.id);
await assert.rejects(d.ping());await c.ping();assert(await d.alive());await assert.rejects(d.report());assert.equal(await d.outages(),0);
});
test("redemption", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.redemption("redemption",{});
const d=await b.join("redemption",c.id);
await c.issue("x",guest);await assert.rejects(c.redeem("x"));await d.redeem("x");await assert.rejects(d.redeem("x"));assert.equal(await c.status("x"),2);
});
test("routing", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.routing("routing",{capacity:2});
const d=await b.join("routing",c.id);
await c.add(guest);await c.add(await a.account());await assert.rejects(d.assign("x"));assert.equal(await c.assign("x"),guest);await assert.rejects(c.assign("x"));assert.equal(await c.assign("y"),await a.account());
});
