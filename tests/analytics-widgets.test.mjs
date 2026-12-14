import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advanceEndpointSamples,apiWidgetSummary,webWidgetSample,requestSampleIntervals,widgetOrder,moveWidget} from '../src/lib/analytics-widget-model.ts';

test('stream partitions remain exact across periods and cumulative updates',()=>{
  for(const days of [1,7,30,90])for(const tick of [0,1,100]){
    const sample=webWidgetSample(tick,days);
    assert.equal(sample.sources.reduce((sum,row)=>sum+row.count,0),sample.views);
    assert.equal(sample.browsers.reduce((sum,row)=>sum+row.count,0),sample.visitors);
    assert.ok(sample.heatmap[4].slice(26).every(value=>value===null));
  }
  assert.equal(webWidgetSample(1).views-webWidgetSample(0).views,13);
  assert.throws(()=>webWidgetSample(-1),RangeError);
});
test('request histories partition totals without rounding drift',()=>{
  for(const total of [0,1,123,274971]){
    const bars=requestSampleIntervals(total);
    assert.equal(bars.length,14);assert.equal(bars.reduce((a,b)=>a+b,0),total);assert.ok(bars.every(value=>Number.isSafeInteger(value)&&value>=0));
  }
  assert.throws(()=>requestSampleIntervals(-1),RangeError);
  const spikes=requestSampleIntervals(274971,40);assert.equal(spikes.length,40);assert.equal(spikes.reduce((a,b)=>a+b,0),274971);assert.ok(Math.max(...spikes)>Math.min(...spikes)*3);
  assert.throws(()=>requestSampleIntervals(1,0),RangeError);
});
test('active endpoint samples update without mutating fixtures; summaries use selected rows',()=>{
  const rows=[{id:'one',name:'One',service:'Horizon',requests:1000,p50:20,p95:80,errorRate:2,health:'errors',lifecycle:'Active'},{id:'two',name:'Two',service:'Indexer',requests:0,p50:0,p95:0,errorRate:0,health:'idle',lifecycle:'Inactive'}];
  const next=advanceEndpointSamples(rows,2);
  assert.equal(next[0].requests,1006);assert.equal(next[1].requests,0);assert.equal(rows[0].requests,1000);
  const summary=apiWidgetSummary(next);assert.equal(summary.requests,1006);assert.equal(summary.failures,20);assert.equal(summary.attention,1);assert.equal(summary.services.length,1);
  assert.equal(apiWidgetSummary([]).success,null);assert.throws(()=>advanceEndpointSamples(rows,NaN),RangeError);
});
test('saved layout drops unknown and duplicate IDs and moves only known widgets',()=>{
  assert.deepEqual(widgetOrder(['b','b','injected'],['a','b','c']),['b','a','c']);
  assert.deepEqual(widgetOrder(null,['a','b']),['a','b']);
  const order=['a','b','c'];assert.deepEqual(moveWidget(order,'a','c'),['b','c','a']);assert.deepEqual(order,['a','b','c']);assert.deepEqual(moveWidget(order,'unknown','a'),order);
});
