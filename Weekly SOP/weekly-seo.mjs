import path from 'node:path';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {sop,state,reportDir,id,optional,save,atomic,relative,inside,acquire,message} from './lib/curtain-store.mjs';
import {status,decide} from './lib/curtain-status.mjs';
import {loadDownload} from './lib/curtain-download.mjs';
import {boundProof,compareFiles} from './lib/curtain-compare.mjs';
import {authorize,connectSaved,probe} from './lib/weekly-auth.mjs';
import {verifyReport,writeHistory,metricsTable} from './lib/curtain-report.mjs';
import {page,h,link,list} from './lib/curtain-view.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const folder=path.join(root,state),weekly=path.join(root,sop);
const clock=new Date(),started=clock.toISOString(),runId=id();
const [action='Status',...args]=process.argv.slice(2);
const files=args.filter(x=>!x.startsWith('--')).map(x=>path.resolve(x));
const arg=name=>args.find(x=>x.startsWith('--'+name+'='))?.slice(name.length+3);
const confirm=args.includes('--confirm');
const at=name=>path.join(folder,name+'.json');
const result=(message,open,level='ok')=>({message,level,open});
const getBundle=async()=>loadDownload(root,await optional(at('download')));
const ps=async(script,dir,extra=[])=>{
  const {stdout}=await promisify(execFile)('pwsh.exe',['-NoLogo','-NoProfile','-NonInteractive','-File',path.join(root,script),'-RuntimeRoot',dir,...extra],
    {cwd:root,windowsHide:true,timeout:120000,maxBuffer:5*1024*1024}).catch(()=>{throw Error('PowerShell 驗證未通過，原有工作已保留。');});
  return stdout.trim();
};
const p={started,runId,action,pid:process.pid,verified:[]};
let serial=Promise.resolve();
function progress(text,stage) {
  p.text=String(text);if(stage)p.stage=stage;
  const snapshot=structuredClone(p);
  serial=serial.then(()=>save(at('progress'),snapshot)).catch(()=>{});
  if(!process.env.WEEKLY_UI)console.error(p.text);
}
function onVerified(kind,days){
  p.verified.push(kind+'-'+days);
  progress('四檔讀回 '+p.verified.length+' / 4');
}
async function openReport(){
  const ref=await optional(at(action==='Latest'?'good':'auto'));
  if(!ref)return result('尚未產生報告，已開啟歷史。',await writeHistory(root),'warning');
  const s=await verifyReport(root,ref);
  const base=reportDir(s.runId);
  const find=file=>s.links.find(l=>l.path.endsWith('/'+file))?.path;
  const view=action==='Tracking'||action==='Observation'?find('insights.html'):
    action==='Latest'?s.links.find(l=>l.label==='SEO／GEO 行動報告')?.path:undefined;
  return result('已讀取 '+s.runId+' 巡檢報告。',view&&/^(Weekly SOP)(\/[a-zA-Z0-9_.-]+)*$/.test(view)?view:base+'/index.html');
}
async function manual(){
  const dir=path.join(weekly,'reports','manual-'+runId);
  await fs.mkdir(dir,{recursive:true});
  if(action==='Audit'){
    const {auditSite}=await import('./lib/curtain-audit.mjs');
    const api=await connectSaved().catch(()=>null);
    const data=(await getBundle().catch(()=>null))?.data;
    const site=await auditSite({root,dir,api,progress,data,previousIssues:await optional(at('last-issues'),[])});
    return result('已執行網站檢查，'+site.issues.length+' 項需核對。',relative(root,path.join(dir,'site-health.html')),
      site.issues.some(i=>i.severity==='error')?'error':site.issues.length?'warning':'ok');
  }
  const view=path.join(dir,'index.html');
  let title,body;
  if(action==='Zip'){
    if(files.length!==1||!files[0].toLowerCase().endsWith('.zip'))throw Error('請選擇一份本站 GSC ZIP。');
    await ps(sop+'/run-weekly-window.ps1',dir,['-InputFile',files[0],'-ImportSource','manual_zip']);
    const html=(await fs.readdir(path.join(dir,'latest'),{recursive:true})).filter(n=>/\.html$/i.test(n));
    if(!html.length)throw Error('未找到可核對的 ZIP 分析。');
    title='GSC ZIP 匯入';
    body=html.map(n=>link(dir,path.join(dir,'latest',n),n)).join(' ');
  }else{
    const {importReports}=await import('./lib/weekly-gsc.mjs');
    const data=await importReports({files,propertyConfirmed:confirm,finalConfirmed:confirm});
    await save(path.join(dir,'data.json'),data);
    title='官方 Excel 匯入';
    body=metricsTable(data)+list(data.notes)+link(dir,path.join(dir,'data.json'),'已驗證維度與原始日列');
  }
  await atomic(view,page(title,'隔離檢視，原有下載與工作不變。','<section>'+body+'</section>'));
  return result(title+'完成，僅供檢視。',relative(root,view));
}
async function dispatch(){
  switch(action){
    case 'AutoRun':case 'Report':case 'Force':case 'Retry':{
      if(action==='Retry'&&await optional(at('adoption-pending'))){
        const {recoverWorkflow}=await import('./lib/curtain-workflow-transaction.mjs');
        progress('核對採用紀錄並復原中斷的變更');
        await recoverWorkflow(root);
      }
      const {autoRun}=await import('./lib/curtain-autorun.mjs');
      const s=await autoRun({root,runId,clock,action,progress,onVerified});
      return result(s.message,undefined,s.level);
    }
    case 'Adopt':case 'Defer':
      return result(await decide({root,clock,action,run:arg('run'),plan:arg('plan'),confirm}));
    case 'Advance':{
      if(confirm&&arg('queue')&&arg('run')&&!arg('round')){
        const {advanceObservation}=await import('./lib/curtain-workflow.mjs');
        const advanced=await advanceObservation({root,queueId:arg('queue'),runId:arg('run'),decision:arg('decision'),summary:arg('summary')});
        return result(advanced.reason||'已記錄發布觀察進度。');
      }
      if(!confirm||!arg('queue')||!arg('round'))throw Error('請先確認已採用的工作編號與輪次，再由進階介面驗收。');
      const view=JSON.parse(await ps('scripts/get-seo-geo-ui-projection.ps1',weekly,['-RepoRoot',root]));
      const q=view.panels?.queue;
      if(!view.consistent||!view.actions?.ADVANCE_ROUND?.enabled||q?.state_snapshot?.queue_id!==arg('queue')||
        String(q.active_round)!==arg('round'))throw Error('工作不符或本輪驗收未通過，未推進。');
      await ps('scripts/write-seo-geo-workflow-transition.ps1',weekly,['-Transition','round_validated','-RepoRoot',root]);
      return result('本輪驗收通過，已更新進度。');
    }
    case 'Inbox':case 'GscInbox':{
      let dir=path.join(weekly,'inbox');
      if(action==='GscInbox')dir=path.join(dir,'gsc','confirmed',(await getBundle())?.data.end||'');
      await fs.mkdir(dir,{recursive:true});
      return result('已開啟資料收件匣。',relative(root,dir));
    }
    case 'Setup':case 'Check':{
      try{
        if(action==='Setup')await authorize(files[0],progress);
        else await probe(await connectSaved());
        await save(at('connection'),{at:new Date().toISOString(),needsAuth:false});
      }catch(e){
        await save(at('connection'),{at:new Date().toISOString(),needsAuth:/授權|連線設定|權限|重新連線|401|403/.test(message(e))});
        throw e;
      }
      return result('本站 Google 唯讀授權、一般搜尋及生成式 AI 試查通過。');
    }
    case 'Import':case 'Zip':case 'Audit':return manual();
    case 'Compare':case 'Historical':{
      if(!confirm)throw Error('請確認四份都是本站同期間的官方匯出。');
      const historical=action==='Historical';
      const api=historical?await connectSaved():null;
      const record=await compareFiles({root,files,historical,api,bundle:historical?null:await getBundle(),progress});
      await writeHistory(root);
      return result('四檔對帳 '+record.matches+' / 70 筆相符。',record.file,record.passed?'ok':'warning');
    }
    case 'Proof':{
      const record=await boundProof(root,await getBundle());
      return record?result('已讀取本批對帳證據。',record.file):result('本批尚無對帳，已開啟對帳歷史。',await writeHistory(root),'warning');
    }
    case 'History':return result('已核對歷史報告。',await writeHistory(root));
    case 'Latest':case 'Overview':case 'Queue':case 'Observation':case 'Tracking':return openReport();
    default:throw Error('不支援此操作。');
  }
}
async function run(){
  if(action==='Status')return status(root,clock);
  if(Number(process.versions.node.split('.')[0])<22)throw Error('需要 Node.js 22 或更新版本。');
  const release=await acquire(folder,p);
  let reply;
  try{
    progress('準備執行');
    reply=await dispatch();
    if(reply.open)await inside(root,reply.open);
  }finally{await serial;await release();}
  return {...await status(root),...reply};
}
const reply=await run().catch(e=>({level:'error',message:message(e)}));
const json=JSON.stringify(reply);
process.stdout.write((process.env.WEEKLY_UI==='1'?Buffer.from(json).toString('base64'):json)+'\n');
if(reply.level==='error'||(['Compare','Historical'].includes(action)&&reply.level==='warning'))process.exitCode=1;
