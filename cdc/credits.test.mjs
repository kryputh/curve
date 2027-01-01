import test from "node:test";
import assert from "node:assert/strict";
import {runtime} from "./runtime.mjs";
import {mkdtempSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
function identity(){
 process.env.CURVE_HOME=mkdtempSync(join(tmpdir(),"cdc-credits-"));
 return runtime("local");
}
const a=identity(),b=identity();
test("capped", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.capped("capped",{capacity:2});
const d=await b.join("capped",c.id);
await c.mint(guest,2);await d.transfer(await a.account(),1);await c.burn(1);await assert.rejects(c.mint(guest,1));assert.equal(await d.supply(),1);
});
test("voucherbook", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.voucherbook("voucherbook",{});
const d=await b.join("voucherbook",c.id);
await c.issue(guest,5);await d.spend("sale",2);await assert.rejects(d.spend("sale",2));assert.equal(await c.redeemed(guest,"sale"),2);assert.equal(await c.balance(guest),3);
});
test("airdrop", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.airdrop("airdrop",{capacity:2,duration:"1 hour"});
const d=await b.join("airdrop",c.id);
await c.assign(guest,2);await assert.rejects(d.claim());await c.seal();assert.equal(await d.claim(),2);await assert.rejects(d.claim());
});
test("batchcredit", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.batchcredit("batchcredit",{duration:"1 hour"});
const d=await b.join("batchcredit",c.id);
const id=await c.issue(guest,4);await assert.rejects(c.consume(id,1));await d.consume(id,2);await assert.rejects(d.consume(id,3));assert.equal(await c.remaining(id),2);
});
test("loyalty", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.loyalty("loyalty",{capacity:2});
const d=await b.join("loyalty",c.id);
await c.stamp(guest,"a");await assert.rejects(d.redeem());await assert.rejects(c.stamp(guest,"a"));await c.stamp(guest,"b");assert.equal(await d.redeem(),1);assert.equal(await c.stamps(guest),0);
});
test("timesheet", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.timesheet("timesheet",{});
const d=await b.join("timesheet",c.id);
await d.submit("2026-02-01",30);await assert.rejects(d.review(guest,"2026-02-01",true));await c.review(guest,"2026-02-01",true);assert.equal(await d.approved(guest),30);await assert.rejects(d.submit("2026-02-01",60));
});
test("shifts", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.shifts("shifts",{capacity:2});
const d=await b.join("shifts",c.id);
await c.post("late");await d.join_shift("late");await c.lock("late");await assert.rejects(d.leave("late"));assert.equal(await d.filled("late"),1);
});
test("leavebank", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.leavebank("leavebank",{});
const d=await b.join("leavebank",c.id);
await c.credit(guest,5);await d.request(3);await c.decide(guest,false);assert.equal(await d.available(guest),5);await d.request(4);await c.decide(guest,true);assert.equal(await d.available(guest),1);
});
