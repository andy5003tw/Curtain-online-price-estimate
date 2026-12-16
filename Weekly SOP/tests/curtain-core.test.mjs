import assert from 'node:assert/strict';
import {test} from 'node:test';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import {state,cycle,acquire,running,save,read,digest,reportDir,atomic,sha} from '../lib/curtain-store.mjs';
import {makeManifest,verifyReport,writeHistory} from '../lib/curtain-report.mjs';
import {eligibility} from '../lib/curtain-autorun.mjs';
import {checkDecision} from '../lib/curtain-status.mjs';
import {dayFolder,download,loadDownload} from '../lib/curtain-download.mjs';
import {reconcile} from '../lib/curtain-reconcile.mjs';
import {boundProof,compareFiles} from '../lib/curtain-compare.mjs';
import {shiftDate} from '../lib/weekly-gsc-data.mjs';
const clock=new Date('2026-12-16T16:00:01Z');
async function fixture(t){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'curtain-sop-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true,maxRetries:3}));
  return root;
}
function mockApi(){
  return {query: async body=>{
    const rows=[],end='2026-12-14',next=shiftDate(end,1);
    const metric=(keys,n)=>({keys,clicks:n,impressions:n*5,ctr:.2,...(body.scope==='overall'?{position:3}:{})});
    const byPage=body.dimensions.some(d=>d==='page'||d==='searchAppearance');
    let n=0;
    for(let d=body.startDate;d<=body.endDate&&(d<=end||body.dataState==='all');d=shiftDate(d,1)){
      if(body.dimensions.join()==='date')rows.push(metric([d],1));
      n++;
    }
    if(n&&!body.dimensions.length)rows.push(metric([],n));
    return {rows,responseAggregationType:byPage?'byPage':'byProperty',
      ...(body.dataState==='all'&&body.endDate>=next?{metadata:{first_incomplete_date:next}}:{})};
  }};
}
test('Taipei cycle preserves the same-day mode, catches up and keeps the 28-day anchor',()=>{
  const at=d=>new Date(d+'T08:00:00+08:00');
  assert.equal(cycle(clock).mode,7);
  assert.equal(cycle(at('2026-12-23')).mode,28);
  const done=cycle(at('2026-12-30'));
  assert.equal(done.mode,28);
  assert.equal(cycle(at('2026-12-30'),done).mode,28);
  assert.equal(cycle(at('2027-01-06'),done).mode,7);
  assert.equal(cycle(at('2027-01-13'),done).nextExtended,'2027-01-20');
  assert.equal(cycle(at('2027-01-20'),done).mode,28);
});
test('only complete online month, current Sunday and non-conflicting proof permit a decision',()=>{
  const data={ready:true,analysisReady:true,coversLastSunday:true,source:'api'};
  const ok={mode:28,online:true,data,legacy:{verified:true}};
  assert.equal(eligibility(ok),true);
  for(const bad of [{mode:7},{online:false},{errors:1},{legacy:null},{conflict:true},...['ready','analysisReady','coversLastSunday'].map(key=>({data:{...data,[key]:false}}))]){
    assert.equal(eligibility({...ok,...bad}),false);
  }
  const ref={day:'2026-12-17',end:'2026-12-14',downloadId:'00aa09c4'};
  const proof={passed:true,proofHash:sha('comparison')};
  const pending={hash:sha('workflow')},runId='c0ffee00',plan=digest([runId,pending.hash,proof.proofHash,ref]);
  const s={mode:28,runId,pending,candidate:{plan,status:'pending'},proofHash:proof.proofHash,download:ref};
  checkDecision(s,ref,proof,clock,plan,null);
  for(const patch of [null,{...proof,passed:false},{...proof,proofHash:sha('replacement')}]){
    assert.throws(()=>checkDecision(s,ref,patch,clock,plan,null));
  }
  assert.throws(()=>checkDecision(s,ref,proof,clock,plan,{plan,status:'adopted'}));
  assert.throws(()=>checkDecision(s,ref,proof,new Date('2026-12-18T00:01Z'),plan,null));
  assert.throws(()=>checkDecision(s,{...ref,downloadId:'deadbeef'},proof,clock,plan,null));
});
test('file lock prevents overlapping jobs and preserves interrupted job identity',async t=>{
  const folder=path.join(await fixture(t),state),info={pid:process.pid,runId:'10203040'};
  const release=await acquire(folder,info);
  assert.deepEqual(await running(folder),info);
  await assert.rejects(acquire(folder,{...info,runId:'10203041'}),/執行/);
  await release();
  await save(path.join(folder,'running.json'),{pid:0,runId:'10203042'});
  const release2=await acquire(folder,info);
  assert.equal((await read(path.join(folder,'interrupted-10203042.json'))).pid,0);
  await release2();
  assert.equal(await running(folder),null);
});
test('re-use, mirror at Taipei midnight, force, reject tampering and prevent rollback',async t=>{
  const root=await fixture(t),api=mockApi();
  const a=await download({root,api,clock});
  const b=await download({root,api,clock});
  assert.equal(b.ref.downloadId,a.ref.downloadId);
  assert.equal(b.reused,true);
  const later=new Date('2026-12-17T16:00:00.001Z');
  const c=await download({root,api,clock:later});
  assert.equal(c.ref.downloadId,b.ref.downloadId);
  assert.equal(c.ref.day,'2026-12-18');
  assert.equal(c.source.taipeiDate,'2026-12-17');
  assert.equal((await fs.readdir(path.join(root,'GSC',c.ref.day))).length,4);
  const d=await download({root,api,clock:later,force:true});
  assert.notEqual(d.ref.downloadId,c.ref.downloadId);
  assert.equal((await fs.readdir(path.join(root,'GSC',c.ref.day))).length,8);
  await assert.rejects(download({root,clock:later,api,minimumEnd:'2026-12-15'}),/早於/);
  await fs.appendFile(path.join(root,c.files[1].path),'changed');
  await assert.rejects(loadDownload(root,c.ref),/變動/);
  await loadDownload(root,d.ref);
  await assert.rejects(dayFolder(root,'../GSC'),/無效/);
});
test('partial batch resumes before updating current pointer, proof binds to four hashes and one download',async t=>{
  const root=await fixture(t),api=mockApi();
  const partial={ready:false,notes:['缺日'],end:'2026-12-14',datasets:[{}]};
  await assert.rejects(download({root,api,clock,fetchData:async()=>partial}),/可續查/);
  const pending=await read(path.join(root,state,'partial.json'));
  assert.ok(pending.downloadId);
  await assert.rejects(fs.access(path.join(root,state,'download.json')));
  const a=await download({root,api,clock,retry:true});
  assert.equal(await read(path.join(root,state,'partial.json')),null);
  const hashes=a.source.files.map(x=>x.sha256);
  const official={...structuredClone(a.data),source:'official-xlsx',fileHashes:[1,2,3,4].map(n=>sha('independent'+n))};
  const proof=await compareFiles({root,official,bundle:a});
  assert.equal(proof.matches,70);
  assert.equal((await boundProof(root,a)).passed,true);
  assert.equal(await boundProof(root,{...a,ref:{...a.ref,downloadId:'abcd0000'}}),null);
  assert.throws(()=>reconcile(a.data,{...official,fileHashes:hashes},{apiFileHashes:hashes}),/SHA-256/);
  for(const d of official.datasets.filter(d=>d.kind==='ai'&&!d.prior&&d.scope==='world'))for(const r of d.rows)r.clicks=null;
  assert.equal(reconcile(a.data,official,{apiFileHashes:hashes}).status,'incomplete');
  await fs.appendFile(path.join(root,proof.file),'changed');
  await assert.rejects(boundProof(root,a),/變動/);
});
test('reports retain verified history, identify interrupted recovery and reject changed links',async t=>{
  const root=await fixture(t),runId='a0a0a0a0',dir=path.join(root,reportDir(runId));
  const s={runId,links:[],artifacts:[],level:'ok',startedAt:clock.toISOString(),metrics:{}};
  await atomic(path.join(dir,'index.html'),'<h1>報告</h1>');
  await save(path.join(dir,'summary.json'),s);
  const ref=await makeManifest(root,dir,s);
  await save(path.join(root,state,'runs.json'),{[runId]:ref});
  await save(path.join(root,reportDir('cafebabe'),'started.json'),{startedAt:clock.toISOString()});
  assert.equal((await verifyReport(root,ref)).runId,runId);
  const history=path.join(root,await writeHistory(root));
  assert.match(await fs.readFile(history,'utf8'),/執行中斷/);
  await atomic(path.join(dir,'index.html'),'changed');
  await assert.rejects(verifyReport(root,ref),/變動/);
  await writeHistory(root);
  assert.match(await fs.readFile(history,'utf8'),/檔案異常/);
});
