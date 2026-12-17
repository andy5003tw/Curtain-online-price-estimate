import path from 'node:path';
import {hasAuth} from './weekly-auth.mjs';
import {lastSundayFor,taipeiDate} from './weekly-gsc-data.mjs';
import {state,sop,cycle,optional,digest,running,reportDir,save,message} from './curtain-store.mjs';
import {loadDownload} from './curtain-download.mjs';
import {boundProof} from './curtain-compare.mjs';
import {verifyReport} from './curtain-report.mjs';

const names={live_verified:'已上線驗收',observing_7d:'7 天觀察中',active:'進行中',local_validated:'本機已驗收',completed:'已結案',observation_only:'僅觀察'};
const decisionFile=(root,run)=>path.join(root,state,'decisions',run+'.json');
export function checkDecision(s,ref,proof,clock,plan,prior) {
  const c=s.candidate;
  if(s.mode!==28 || s.errors || !c || c.status!=='pending' || c.plan!==plan || !s.pending?.hash ||
    digest([s.runId,s.pending.hash,s.proofHash??null,s.download])!==plan || prior?.status==='adopted' ||
    (prior && prior.plan!==plan) || digest(s.download)!==digest(ref) || ref.day!==taipeiDate(clock) ||
    ref.end<lastSundayFor(clock) || (s.proofHash??null)!==(proof?.proofHash??null) || (proof&&!proof.passed))
    throw Error('建議、下載或對帳版本已更動，請重新巡檢及檢閱。');
}
export async function decide({root,action,run,plan,confirm,clock}) {
  const folder=path.join(root,state);
  const latest=await optional(path.join(folder,'auto.json'));
  if(!confirm || !run || latest?.runId!==run || !/^[a-f0-9]{64}$/.test(plan))throw Error('請從最新報告確認要處理的建議。');
  const s=await verifyReport(root,latest);
  const {fingerprint}=await import('./curtain-selftest.mjs');
  if(s.version!==await fingerprint(root))throw Error('分析程式或設定已更新，請重新巡檢。');
  const ref=await optional(path.join(folder,'download.json'));
  const bundle=await loadDownload(root,ref);
  const proof=await boundProof(root,bundle);
  const prior=await optional(decisionFile(root,run));
  if(!bundle?.data.analysisReady || await optional(path.join(folder,'partial.json')))throw Error('有未完成的資料批次，請補查。');
  checkDecision(s,ref,proof,clock,plan,prior);
  const decision={run,plan,at:clock.toISOString(),status:action==='Adopt'?'adopted':'deferred'};
  if(action==='Adopt'){
    const {adoptWorkflow}=await import('./curtain-workflow.mjs');
    decision.receipt=await adoptWorkflow({root,dir:path.join(root,reportDir(run)),sha256:s.pending.hash,downloadId:ref.downloadId});
  }
  await save(decisionFile(root,run),decision);
  return action==='Defer'?'已暫緩，保留目前工作和本批建議。':decision.receipt.needsApproval?
    '已採用觀察建議，請在進階介面核准單頁後再建立實作輪次。':'已建立待辦，請在進階介面檢視分輪與驗收。';
}
export async function status(root,clock=new Date()){
  const folder=path.join(root,state);
  const get=name=>optional(path.join(folder,name+'.json'));
  const active=await running(folder);
  const result={authorized:await hasAuth(),level:'ok',message:'已讀取本機狀態。',running:active,cycle:cycle(clock,await get('extended'))};
  if(active)result.message=active.text||'工作執行中，正在接回進度。';
  const queue=await optional(path.join(root,sop,'latest/seo-geo-action-queue-state.json'));
  if(queue)result.queue={status:queue.status,queueId:queue.queue_id,detail:(names[queue.status]||queue.status)+'　'+queue.queue_id+'　已完成 '+(queue.completed_rounds?.length??0)+' 輪。'};
  const current=await get('auto'),good=await get('good');
  const notes=[];
  if(queue?.queue_id)try{
    const {observationStatus}=await import('./curtain-workflow-observation.mjs');
    const observation=observationStatus(root,queue.queue_id);
    if(observation){
      result.queue.observation=observation;
      result.queue.detail+=' '+observation.reason+'。';
    }
  }catch(e){notes.push('發布觀察收據待複核。'+message(e));}
  let s,ref,bundle,proof;
  if(current)try{
    s=await verifyReport(root,current);
    const {runId,mode,level,startedAt,finishedAt,metrics,errors,warnings,attention,message:msg}=s;
    result.auto={runId,mode,level,startedAt,finishedAt,metrics,errors,warnings,message:msg,total:s.steps.length,attention:attention.slice(0,4)};
    result.needsAuth=!!s.needsAuth;
  }catch(e){notes.push('上次報告需複核。'+message(e));}
  if(good)try{
    if(!s||s.runId!==good.runId)await verifyReport(root,good);
    result.latest='auto-'+good.runId;
  }catch(e){notes.push('成功報告需複核。'+message(e));}
  result.settlement=await get('settlement');
  const auth=await get('connection');
  if(auth&&(!s||auth.at>=s.finishedAt))result.needsAuth=auth.needsAuth;
  const sunday=lastSundayFor(clock);
  try {
    ref=await get('download');
    bundle=await loadDownload(root,ref);
    if(bundle){
      const same=s?.download?.downloadId===ref.downloadId;
      result.archive={day:ref.day,downloadId:ref.downloadId,end:ref.end,webEnd:ref.webEnd,aiEnd:ref.aiEnd,sunday,
        covers:ref.end>=sunday,reused:same&&s.archive.reused,analysisReady:bundle.data.analysisReady,
        auditOk:same&&s.site?s.steps[2].errors.length===0:null,issues:same?s.steps[2].warnings.length:0};
      proof=await boundProof(root,bundle);
      if(proof)result.archive.comparison=proof.passed?'passed':'mismatch';
      result.proof=!!proof;
    }
  }catch(e){notes.push('本批資料需複核。'+message(e));}
  const partial=await get('partial');
  if(partial)notes.push('有未完成下載，請執行補查。');
  if(await get('adoption-pending'))notes.push('有未完成的採用作業，請從設定與維護執行補查以復原。');
  if(!active && s?.candidate && !notes.length){
    const prior=await optional(decisionFile(root,s.runId));
    if(prior?.status!=='adopted'){
      try{
        checkDecision(s,ref,proof,clock,s.candidate.plan,prior);
        result.auto.candidate={...s.candidate,status:prior?.status??'pending'};
      }catch{notes.push('建議版本需更新，請重新巡檢。');}
    }
  }
  if(!active&&notes.length){result.level='warning';result.message=notes.join(' ');}
  return result;
}
