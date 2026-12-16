import fs from 'node:fs/promises';
import path from 'node:path';
import {state,reportDir,optional,save,atomic,relative,message,cycle,digest} from './curtain-store.mjs';
import {connectSaved} from './weekly-auth.mjs';
import {download} from './curtain-download.mjs';
import {collectInbox,boundProof} from './curtain-compare.mjs';
import {protectLegacy} from './curtain-workflow-archive.mjs';
import {auditSite} from './curtain-audit.mjs';
import {buildInsights} from './curtain-insights.mjs';
import {renderOverview,writeHistory,makeManifest} from './curtain-report.mjs';
import {layout,regression,fingerprint} from './curtain-selftest.mjs';

const titles=['環境與收件匣','Google 授權與四份 Excel','網站、索引與結構化資料','搜尋與發布後觀察','獨立對帳與追蹤','隔離回歸及報告檢查','綜合報告'];
export function eligibility({mode,data,online,legacy,errors=0,conflict=false}) {
  return mode===28 && !!online && !!legacy?.verified && data?.source==='api' && !!data.ready &&
    !!data.analysisReady && !!data.coversLastSunday && !errors && !conflict;
}
export async function autoRun({root,runId,clock,action,progress,onVerified}){
  const folder=path.join(root,state),dir=path.join(root,reportDir(runId));
  const dayCycle=cycle(clock,await optional(path.join(folder,'extended.json')));
  const {mode}=dayCycle;
  const s={runId,mode,startedAt:clock.toISOString(),steps:titles.map(title=>({title,messages:[],warnings:[],errors:[]})),links:[],artifacts:[],metrics:{}};
  await fs.mkdir(dir,{recursive:true});
  const at=name=>path.join(dir,name);
  const started={runId,startedAt:s.startedAt};
  await save(at('started.json'),started);
  const log=(label,file)=>s.links.push({label,path:file});
  const fileLink=(label,name)=>log(label,relative(root,at(name)));
  const begin=n=>{
    progress(titles[n],{current:n+1,total:7});
    return s.steps[n];
  };
  const guard=async(step,fn,asWarning=false)=>{
    try{return await fn();}
    catch(e){step[asWarning?'warnings':'errors'].push(message(e)); return null;}
  };
  const env=begin(0);
  const version=await guard(env,()=>fingerprint(root));
  s.version=version;
  const pending=await optional(path.join(folder,'adoption-pending.json'));
  if(pending)env.errors.push('發現採用過程中斷，請從設定與維護執行補查以復原。');
  for (const name of ['gsc/confirmed','leads','releases'])await fs.mkdir(path.join(root,'Weekly SOP/inbox',name),{recursive:true});
  const legacy=pending?null:await guard(env,()=>protectLegacy(root));
  if(legacy) {
    env.messages.push('原工作 '+(legacy.queueId||'尚未建立')+'，已核對 '+legacy.count+' 份檔案及 '+(legacy.references??0)+' 條引用。');
    if(!legacy.verified)env.errors.push('原始工作未通過完整性檢查，禁止採用。');
    for(const d of legacy.differences.filter(d=>!d.reproduced))env.warnings.push('原始來源尚待複核，保留舊收據。'+d.path);
    await save(at('legacy.json'),legacy);s.artifacts.push(relative(root,at('legacy.json')));
  }
  const gsc=begin(1);
  const api=await guard(gsc,()=>connectSaved());
  const prev7=await optional(path.join(root,'Weekly SOP/latest/7d/weekly-sop-last-run.json'));
  const prev28=await optional(path.join(root,'Weekly SOP/latest/28d/weekly-sop-last-run.json'));
  const minimumEnd=[prev7?.end_date,prev28?.end_date].filter(Boolean).sort().at(-1);
  const bundle=await guard(gsc,()=>download({root,clock,api,force:action==='Force',retry:action==='Retry',progress,onVerified,minimumEnd}));
  s.needsAuth=gsc.errors.some(msg=>/授權|權限|401|403|連線設定|未連線/.test(msg));
  const data=bundle?.data;
  if(data){
    s.download=bundle.ref;
    s.archive={downloadId:bundle.ref.downloadId,day:bundle.ref.day,reused:bundle.reused};
    await save(at('started.json'),{...started,downloadId:bundle.ref.downloadId});
    Object.assign(s.metrics,{end:data.end,webEnd:data.webEnd,aiEnd:data.aiEnd});
    gsc.messages.push((bundle.reused?'沿用':'新增')+'四份 Excel。批次 '+bundle.ref.downloadId+'，共同完整日 '+data.end+'（PT）。');
    if(!data.analysisReady)gsc.warnings.push('部分比較或診斷維度尚未完整，請補查分析。');
    if(!data.coversLastSunday)gsc.warnings.push('未涵蓋上週日 '+data.lastSunday+'，僅供觀察。');
    if(!api)gsc.warnings.push('無法連線，使用已儲存批次續建報告。');
    await save(at('data.json'),data);s.artifacts.push(relative(root,at('data.json')));
  }
  const audit=begin(2);
  const previousIssues=await optional(path.join(folder,'last-issues.json'),[]);
  const site=await guard(audit,()=>auditSite({root,dir,api,progress,data,previousIssues}));
  if(site){
    const warnings=site.issues.filter(i=>i.severity!=='error');
    const problems=site.issues.filter(i=>i.severity==='error');
    const sampled=site.inspections.filter(x=>x.status==='checked').length;
    Object.assign(s.metrics,{issues:problems.length,checked:site.checks.filter(c=>c.status==='checked').length,
      indexWarnings:warnings.filter(i=>/index|google/i.test(i.category)).length});
    const samples=site.inspections.filter(i=>i.reason!=='本次未納入抽查。').length;
    s.site={indexed:sampled,samples,redirects:site.redirects.filter(f=>f.status!=='unchecked').length,
      schemas:site.structuredData.parsedScripts,faqs:site.structuredData.articleFaqs};
    audit.messages.push('已檢查 '+s.metrics.checked+' 個公開網址與 '+sampled+' 個 Google 索引快照。');
    if(!site.checks.length || s.metrics.checked<site.checks.length)audit.errors.push('正式網站頁面未完整取得。');
    if(!sampled||sampled<samples)audit.warnings.push('部分 Google 索引快照待查。');
    for(const i of site.issues) (i.severity==='error'?audit.errors:audit.warnings).push(i.message+' '+(i.url||''));
    fileLink('網站與索引','site-health.html');s.artifacts.push(relative(root,at('site-health.json')));
    await save(path.join(folder,'last-issues.json'),site.issues);
  }
  const estimate=await guard(audit,async()=>{
    const {checkEstimates}=await import('./curtain-estimate.mjs');
    return checkEstimates({root,dir,progress});
  });
  if(estimate){
    fileLink('估價器互動驗收','estimates.html');
    s.artifacts.push(relative(root,at('estimates.json')));
    if(!estimate.ok)audit.errors.push(...(estimate.issues.length?estimate.issues:['估價器互動待核對。']));
    else audit.messages.push('估價器跨尺寸互動 '+estimate.runs.length+' 組通過。');
  }
  const analyze=begin(3);
  const insights=await guard(analyze,()=>buildInsights({root,dir,api,data,site,estimate,clock,progress}));
  if(insights){
    fileLink('關鍵字、詢價與發布追蹤','insights.html');s.artifacts.push(relative(root,at('insights.json')));
    s.metrics.watch=insights.watchCount;
    analyze.warnings.push(...(insights.warnings??[]));
    analyze.messages.push('已核對主攻頁、觀察資產及到期固定窗。');
  }
  const compare=begin(4);
  const inbox=await guard(compare,()=>collectInbox({root,api,bundle,progress}));
  if(inbox)compare.warnings.push(...inbox.warnings);
  const proof=await guard(compare,()=>boundProof(root,bundle));
  if(proof){
    s.comparison='本批獨立對帳 '+proof.matches+' / 70 筆相符';
    s.proofHash=proof.proofHash;
    log('本批四檔對帳',proof.file);
    compare.messages.push(s.comparison);
    if(!proof.passed)compare.errors.push('本批有差異或缺失，不可採用搜尋建議。');
  }else if(data){
    compare.warnings.push('獨立四檔待補。請以 GSC 介面匯出截至 '+data.end+'（PT）的四份官方報表。');
  }
  let flow=null;
  if(data && legacy){
    const ready=eligibility({mode,data,online:!!api,legacy,errors:s.steps.flatMap(x=>x.errors).length,conflict:!inbox||!!inbox.warnings.length});
    flow=await guard(analyze,async()=>{
      const {prepareWorkflow}=await import('./curtain-workflow.mjs');
      return prepareWorkflow({root,dir,data,mode,ready,progress,downloadId:data.downloadId,legacy});
    });
    if(flow){
      await save(at('workflow.json'),flow);
      s.artifacts.push(relative(root,at('workflow.json')));
      if(flow.report)log('SEO／GEO 行動報告',flow.report);
      if(flow.manifest)s.artifacts.push(flow.manifest);
      analyze.messages.push(flow.reason||'候選分析完成。');
      if(flow.canAdopt && ready && flow.candidates?.length)s.pending={count:flow.candidates.length,hash:flow.sha256};
    }
  }else analyze.warnings.push('下載或工作封存尚待查核，保留舊的搜尋分析。');
  const test=begin(5);
  const last=await optional(path.join(folder,'auto.json'));
  const validation=await guard(test,()=>regression({root,dir,mode,progress,last}));
  if(validation){
    await save(at('qa.json'),validation);fileLink('隔離測試紀錄','qa.json');
    if(!validation.reused)s.artifacts.push(relative(root,at('regression.log')));
    if(validation.version!==version)test.errors.push('執行期間程式或設定有更新，請重跑新版。');
    if(validation.passed)test.messages.push((validation.reused?'沿用相同版本的測試結果 ':'本次隔離測試 ')+validation.pass+' / '+validation.total+' 通過。');
    else test.errors.push('隔離回歸未通過，請檢查 regression.log。');
  }
  const final=begin(6);
  final.messages.push('下載批次和巡檢批次分開保存，未自動採用、修改或發布網站。');
  const summarize=()=>{
    const errors=s.steps.flatMap(x=>x.errors),warnings=s.steps.flatMap(x=>x.warnings);
    s.level=errors.length?'error':warnings.length?'warning':'ok';
    s.errors=errors.length;s.warnings=warnings.length;
    s.attention=[...errors,...warnings];s.finishedAt=new Date().toISOString();
    s.message=s.errors?'本次有異常，請查看完整報告。':s.warnings?'巡檢完成，有待複核或待補項目。':'巡檢完成。';
    if(!s.errors && s.pending && (!proof||proof.passed) && inbox&&!inbox.warnings.length){
      s.candidate={status:'pending',count:s.pending.count,plan:digest([runId,s.pending.hash,s.proofHash??null,s.download])};
    }else delete s.candidate;
  };
  await writeHistory(root);
  const generate=async()=>{
    summarize();
    await atomic(at('index.html'),renderOverview(root,dir,s,data,flow,legacy));
    await save(at('summary.json'),s);
  };
  await generate();
  const details=s.links.filter(l=>l.path.endsWith('.html')).map(l=>path.join(root,l.path));
  const view=await guard(test,()=>layout(root,at('index.html'),[...details,path.join(root,'Weekly SOP/history/v2/index.html')]));
  if(view){
    await save(at('layout.json'),view);s.artifacts.push(relative(root,at('layout.json')));
    test.messages.push('報告連結 '+view.links+' 筆通過，390／1440 px 無整頁溢出。');
  }
  await generate();
  const ref=await makeManifest(root,dir,s);
  const runs=await optional(path.join(folder,'runs.json'),{});
  runs[runId]=ref;
  await save(path.join(folder,'runs.json'),runs);
  await save(path.join(folder,'auto.json'),ref);
  if(!s.errors && data && data.analysisReady && data.coversLastSunday && api && flow?.paired===true){
    await save(path.join(folder,'good.json'),ref);
    if(mode===28&&flow.effectiveMode==='monthly'&&!inbox?.warnings.length)await save(path.join(folder,'extended.json'),{day:dayCycle.day,due:dayCycle.due,runId});
  }
  await writeHistory(root);
  return s;
}
