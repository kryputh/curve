import test from "node:test";
import assert from "node:assert/strict";
import {runtime} from "./runtime.mjs";
import {mkdtempSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
function identity(){
 process.env.CURVE_HOME=mkdtempSync(join(tmpdir(),"cdc-markets-"));
 return runtime("local");
}
const a=identity(),b=identity();
test("buyback", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.buyback("buyback",{amount:2});
const d=await b.join("buyback",c.id);
await c.assign(guest,3);await assert.rejects(d.redeem(1));await c.activate();await assert.rejects(c.excess());await d.redeem(2);assert.equal(await c.reserved(),"2.0000000");await assert.rejects(c.assign(guest,1));
});
test("bonding", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.bonding("bonding",{amount:2,capacity:2});
const d=await b.join("bonding",c.id);
await d.buy(2);await assert.rejects(c.buy(3));await c.buy(4);await assert.rejects(d.sell(5));await d.sell(4);assert.equal(await c.balance(),"2.0000000");await c.sell(2);assert.equal(await c.supply(),0);
});
test("limitbook", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.limitbook("limitbook",{capacity:2});
const d=await b.join("limitbook",c.id);
const me=await a.account();await c.issue(me,2);await c.list_units(2,3);await assert.rejects(d.fill(me,1,2));await d.fill(me,1,3);await c.cancel();await assert.rejects(d.fill(me,1,3));assert.equal(await d.units(guest),1);
});
test("preorder", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.preorder("preorder",{amount:2,capacity:2,duration:"1 hour"});
const d=await b.join("preorder",c.id);
await c.open();await d.reserve();await d.cancel();assert.equal(await c.orders(),0);await d.reserve();await c.confirm();await assert.rejects(d.cancel());assert(await d.confirmed());
});
test("roundup", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.roundup("roundup",{amount:2,beneficiary:guest});
const d=await b.join("roundup",c.id);
await assert.rejects(d.pay(3,3));await d.pay(3,4);await d.pay(2,2);assert.equal(await c.saved(guest),"1.0000000");assert.equal(await c.spent(guest),"5.0000000");
});
test("sinkingfund", {skip:process.env.CURVE_LOCAL!=="1"},async()=>{
const guest=await b.account();
const c=await a.sinkingfund("sinkingfund",{beneficiary:guest});
const d=await b.join("sinkingfund",c.id);
await c.earmark("renovation",3);await assert.rejects(d.collect("renovation"));await c.approve("renovation");await assert.rejects(c.cancel("renovation"));await d.collect("renovation");assert.equal(await c.balance(),"0.0000000");
});
