import test from 'node:test';
import assert from 'node:assert/strict';
import {metricShareText,metricSocialURL} from '../src/lib/metric-sharing.ts';
const metric={name:'Page views',value:'29,332',source:'Website analytics',period:'Nov 7 - Dec 6',change:18.7,sample:true,points:[]};
test('shared sample statistics cannot be mistaken for collected traffic',()=>{const text=metricShareText(metric);assert.match(text,/29,332 \(\+18.7%\)/);assert.match(text,/Sample data preview/);assert.match(text,/Nov 7 - Dec 6/);});
test('social intent carries the complete encoded summary, not an invented public URL',()=>{for(const platform of ['x','whatsapp']){const url=new URL(metricSocialURL(platform,{...metric,name:'Visitors & views #1'}));assert.equal(url.searchParams.get('text'),metricShareText({...metric,name:'Visitors & views #1'}));assert.ok(['twitter.com','wa.me'].includes(url.hostname));}});
test('negative growth and unavailable comparison stay truthful',()=>{assert.match(metricShareText({...metric,change:-4.25}),/\(-4.3%\)/);const text=metricShareText({...metric,sample:false,change:null});assert.ok(!text.includes('Sample data'));assert.ok(!text.includes('%'));});
