import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {buildInsights} from '../lib/curtain-insights.mjs';
test('缺資料仍保存主攻詞與觀察資產，並標記未知',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'curtain-insights-'));
 try {
  const root=path.resolve(import.meta.dirname,'../..');
  const result=await buildInsights({root,dir,data:{datasets:[]},clock:new Date('2026-12-17T00:00:00Z')});
  const output=JSON.parse(await fs.readFile(path.join(dir,'insights.json'),'utf8'));
  assert.equal(result.ownerCount,14); assert.equal(result.watchCount,8);
  assert.equal(output.owners[0].windows[28].exact,null);
  assert.match(await fs.readFile(path.join(dir,'insights.html'),'utf8'),/未知/);
 } finally {await fs.rm(dir,{recursive:true,force:true});}
});

test('固定窗使用指定日期及台灣精確詞，缺日不判完成',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'curtain-fixed-'));
 try{
  const calls=[];
  const api={query:async body=>{calls.push(body);if(body.dimensions[0]==='date'){
    const start=new Date(body.startDate+'T00:00:00Z'),end=new Date(body.endDate+'T00:00:00Z'),rows=[];
    for(let t=+start;t<=+end;t+=86400000)rows.push({keys:[new Date(t).toISOString().slice(0,10)],clicks:1,impressions:2,ctr:.5,position:1});
    if(body.startDate==='2026-11-29')rows.pop();return {rows};
   }return {rows:[{keys:['窗簾','https://online.hong-sen.com/'],clicks:1,impressions:4,ctr:.25,position:3}]};}};
  await buildInsights({root:path.resolve(import.meta.dirname,'../..'),dir,data:{end:'2026-12-14',datasets:[]},api});
  const value=JSON.parse(await fs.readFile(path.join(dir,'insights.json'),'utf8'));
  assert.equal(value.fixed.find(x=>x.start==='2026-11-29').status,'待補');
  assert.equal(value.fixed.find(x=>x.start==='2026-12-07'&&x.end==='2026-12-13').status,'已取數');
  const q=calls.find(x=>x.startDate==='2026-12-07'&&x.endDate==='2026-12-13'&&x.dimensions[0]==='query');
  assert.deepEqual(q.dimensionFilterGroups[0].filters.map(x=>[x.dimension,x.operator,x.expression]),[['country','equals','twn'],['query','equals','窗簾']]);
  assert.equal(value.fixed.find(x=>x.end==='2027-01-03').status,'待補');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('CTR 群組樣本不足不得視為有效比較',async()=>{
 const {ctrBands}=await import('../lib/curtain-insights-context.mjs');
 let b=ctrBands([{position:2,impressions:99,clicks:10}])[0];assert.equal(b.eligible,false);assert.equal(b.lower,null);
 b=ctrBands([{position:2,impressions:100,clicks:10}])[0];assert.equal(b.eligible,true);assert.equal(b.sample,1);assert.ok(b.lower<b.ctr&&b.upper>b.ctr);
});

test('新發布固定窗以 PT 發布日排除當天，查詢不以滾動窗代替',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'curtain-release-'));
 const dir=path.join(root,'output');
 try{
  await fs.mkdir(path.join(root,'Weekly SOP/config'),{recursive:true});await fs.mkdir(path.join(root,'Weekly SOP/inbox/releases'),{recursive:true});await fs.mkdir(dir);
  await fs.writeFile(path.join(root,'Weekly SOP/config/target-registry.json'),JSON.stringify({targets:[],monitorOnlyAssets:[]}));
  await fs.writeFile(path.join(root,'Weekly SOP/inbox/releases/new.json'),JSON.stringify({site:'https://online.hong-sen.com/',publishedAt:'2026-12-17T02:00:00+08:00',pages:['/products/test/'],source:'release receipt'}));
  const calls=[];const api={query:async b=>{calls.push(b);let rows=[];for(let d=b.startDate;d<=b.endDate;){rows.push({keys:[d],clicks:1,impressions:2});d=new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10);}return {rows};}};
  await buildInsights({root,dir,data:{end:'2027-02-01',datasets:[]},api});
  const out=JSON.parse(await fs.readFile(path.join(dir,'insights.json'),'utf8'));const release=out.inbox.releases[0];
  assert.equal(release.publishedPT,'2026-12-16');assert.equal(release.windows[0].before.start,'2026-12-09');assert.equal(release.windows[0].after.start,'2026-12-17');assert.equal(release.windows[1].after.end,'2027-01-13');assert.equal(release.crawlEvidence,'待人工核對');
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
