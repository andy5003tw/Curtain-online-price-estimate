import fs from 'node:fs/promises';
import path from 'node:path';
import {collect,archive,repairAnalysis} from './weekly-gsc.mjs';
import {isoDate,lastSundayFor,property,reports,taipeiDate,windowFor} from './weekly-gsc-data.mjs';
import {state,checkFile,unseal,sealed,save,optional,sha,id,fixedId,relative} from './curtain-store.mjs';

function validate(source, downloadId, end) {
  if (source.runId!==downloadId || source.property!==property || source.end!==end || !isoDate(end) ||
      source.dataState!=='final' || source.searchType!=='web' || source.source!=='api' ||
      !isoDate(source.taipeiDate) || source.files?.length!==4) throw Error('本站下載收據不完整。');
  for (const {kind,days} of reports) {
    const file=source.files.find(f=>f.kind===kind && f.days===days);
    const name='CurtainOnline-'+(kind==='web'?'Web':'AI')+'-'+days+'day-'+downloadId+'.xlsx';
    if(!file?.verified || file.start!==windowFor(end,days).start || file.end!==end ||
       file.path!=='GSC/'+source.taipeiDate+'/'+name || !/^[0-9a-f]{64}$/.test(file.sha256)) throw Error('歸檔路徑或日期不符。');
  }
}
export async function loadDownload(root,ref,withRaw=true) {
  if(!ref)return null;
  const downloadId=fixedId(ref.downloadId);
  const source=await unseal(root,ref.archive);
  validate(source,downloadId,ref.end);
  const files=source.files.map(f=>({...f,path:'GSC/'+ref.day+'/'+path.basename(f.path)}));
  if(!isoDate(ref.day))throw Error('無效的台灣歸檔日。');
  for (let i=0;i<4;i++) {
    await checkFile(root,source.files[i]);
    if(ref.day!==source.taipeiDate)await checkFile(root,files[i]);
  }
  const data=withRaw?await unseal(root,ref.raw):null;
  if(withRaw && (!data.ready || data.downloadId!==downloadId || data.property!==property || data.end!==ref.end ||
    data.source!=='api' || data.dataState!=='final'))throw Error('下載批次與 API 來源無法核對。');
  return {data,source,ref,files};
}
export async function dayFolder(root,day) {
  if(!isoDate(day))throw Error('無效的台灣歸檔日。');
  const base=await fs.realpath(root);
  let folder=base;
  for(const part of ['GSC',day]){
    folder=path.join(folder,part);
    try{await fs.mkdir(folder);}catch(e){if(e.code!=='EEXIST')throw e;}
    const st=await fs.lstat(folder);
    if(st.isSymbolicLink()||!st.isDirectory()||path.relative(folder,await fs.realpath(folder)))throw Error('GSC 歸檔位置異常。');
  }
  return folder;
}
async function mirror(root,source,day) {
  const folder=await dayFolder(root,day);
  if(day===source.taipeiDate)return;
  for(const f of source.files){
    const dest=path.join(folder,path.basename(f.path));
    const bytes=await checkFile(root,f);
    try{ await fs.writeFile(dest,bytes,{flag:'wx'}); }
    catch(e){ if(e.code!=='EEXIST') throw e; }
    await checkFile(root,{path:relative(root,dest),sha256:f.sha256});
  }
}
export async function download({root,clock=new Date(),api,force=false,retry=false,progress=()=>{},onVerified=()=>{},minimumEnd,fetchData=collect}) {
  const day=taipeiDate(clock);
  const folder=path.join(root,state);
  await dayFolder(root,day);
  const index=path.join(folder,'download.json');
  const prev=await optional(index);
  const pending=path.join(folder,'partial.json');
  const stashed=!force&&await optional(pending);
  let resume=stashed?.raw?await unseal(root,stashed.raw):null;
  let complete=null;
  // The XLSX writer may have finished just before an interrupted pointer swap.
  if(resume?.ready && stashed.downloadId!==prev?.downloadId && (!prev||resume.end>=prev.end)) {
    const marker=path.join(folder,'archives',fixedId(stashed.downloadId)+'.json');
    const receipt=await optional(marker);
    if(receipt){
      validate(receipt,stashed.downloadId,resume.end);
      complete={...stashed,end:resume.end,day:receipt.taipeiDate,archive:{path:relative(root,marker),sha256:sha(await fs.readFile(marker))}};
    }
  }
  const available=complete??prev;
  const prior=!force && available?await loadDownload(root,available):null;
  if(!api&&force)throw Error('GSC 未連線，無法重新抓取。');
  if(!api&&!prior)throw Error('GSC 未連線，尚無完整批次可以接續。');
  const probe=(retry&&prior&&!resume || complete || !api)?{unchanged:true,ready:true,end:prior.data.end}:await fetchData({
    query:api.query,clock,progress,previousEnd:resume?undefined:available?.end,force,resume
  });
  const floor=[prev?.end,minimumEnd].filter(Boolean).sort().at(-1);
  if (probe.end && floor && probe.end<floor) throw Error('Google 截止日早於上次有效資料，已保留原批次。');
  if(probe.end&&probe.webEnd&&probe.aiEnd) await save(path.join(folder,'settlement.json'),{
    webEnd:probe.webEnd,aiEnd:probe.aiEnd,end:probe.end,checkedAt:clock.toISOString()
  });
  let ref,data;
  if(probe.unchanged && prior) {
    const {source}=prior;
    progress('核對完整批次 '+available.downloadId+'，沿用已驗證的四份 Excel');
    await mirror(root,source,day);
    data=prior.data;
    data.lastSunday=lastSundayFor(clock);
    data.coversLastSunday=data.end>=data.lastSunday;
    data.webEnd=probe.webEnd??data.webEnd;
    data.aiEnd=probe.aiEnd??data.aiEnd;
    data.notes=[...new Set([...(probe.notes??[]),...data.notes.filter(n=>!/尚未涵蓋上週日|本批採用/.test(n))])];
    const repaired=api?await repairAnalysis({data,query:api.query,progress}):data;
    ref={...available,day,webEnd:data.webEnd,aiEnd:data.aiEnd};
    if(repaired.analysisReady!==data.analysisReady || repaired.datasets!==data.datasets)
      ref.raw=await sealed(root,path.join(folder,'downloads',available.downloadId,'repair-'+id()+'.json'),repaired);
    data=repaired;
    for(const f of source.files)onVerified(f.kind,f.days);
  } else {
    if(!probe.datasets?.length)throw Error(probe.notes?.join(' ')||'找不到可確認的共同完整日。');
    const downloadId=id();
    data={...probe,downloadId};
    const raw=await sealed(root,path.join(folder,'downloads',downloadId,'data.json'),data);
    await save(pending,{downloadId,raw});
    if(!data.ready)throw Error('本批四檔尚未齊全，已保留可續查資料。'+data.notes.join(' '));
    progress('產生四份 Excel 並逐檔讀回核對');
    await archive({root,runId:downloadId,clock,data,onVerified});
    const marker=path.join(folder,'archives',downloadId+'.json');
    ref={downloadId,day,end:data.end,webEnd:data.webEnd,aiEnd:data.aiEnd,raw,
      archive:{path:relative(root,marker),sha256:sha(await fs.readFile(marker))}};
  }
  const verified=await loadDownload(root,ref,false);
  await save(index,ref);
  if(!probe.unchanged || complete || stashed?.downloadId===ref.downloadId)await save(pending,null);
  return {...verified,data,reused:!!probe.unchanged,online:!!api};
}
