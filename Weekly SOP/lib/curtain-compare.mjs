import fs from 'node:fs/promises';
import path from 'node:path';
import { importReports } from './weekly-gsc.mjs';
import { property } from './weekly-gsc-data.mjs';
import { reconcile, compareHistorical } from './curtain-reconcile.mjs';
import { state, historyDir, id, fixedId, optional, sealed, unseal, digest, atomic, save, message, relative, sha, checkFile } from './curtain-store.mjs';
import { page, h, badge, pct, fmt, table, link, tw } from './curtain-view.mjs';

function comparisonHtml(dir,proof) {
  const label=s=>s==='passed'?badge('相符'):s==='mismatch'?badge('不符','error'):badge('缺少點擊','warning');
  const parts=proof.result.map(row=>{
    const content=row.daily.map(d=>{
      const values=obj=>[fmt(obj.clicks),fmt(obj.impressions),pct(obj.impressions&&obj.clicks!==null?obj.clicks/obj.impressions:null)];
      return [h(d.date),...values(d.api),...values(d.official),label(d.status)];
    });
    return `<section><details ${!row.passed?'open':''}><summary>${row.kind==='web'?'一般搜尋':'生成式 AI'} · ${row.days} 天　${h(row.start)} 至 ${h(row.end)}　${label(row.status)}</summary>${table(['PT 日期','API 點擊','API 曝光','API CTR','官方點擊','官方曝光','官方 CTR','結果'],content)}</details></section>`;
  }).join('');
  return page('GSC 四檔逐日對帳',`${proof.matches} / 70 筆相符　·　${proof.downloadId?'下載批次 '+proof.downloadId:'歷史 API 同期重查'}　·　${tw(proof.at)}`,
    '<section>核對全球、全部裝置的網頁文字搜尋。各期間分組計算，CTR 由點擊與曝光重算。未提供的數值顯示「—」。</section>'+parts,
    link(dir,path.join(dir,'comparison.json'),'原始對帳紀錄'));
}
const binding=(root,downloadId)=>path.join(root,state,'comparisons',fixedId(downloadId)+'.json');
export async function boundProof(root,bundle) {
  if(!bundle?.ref)return null;
  const pointer=await optional(binding(root,bundle.ref.downloadId));
  if(!pointer)return null;
  const record=await unseal(root,pointer);
  if(record.downloadId!==bundle.ref.downloadId || record.property!==property || record.end!==bundle.data.end ||
     digest(record.apiFileHashes)!==digest(bundle.source.files.map(f=>f.sha256)))throw Error('對帳收據與下載批次不符。');
  await checkFile(root,pointer.html);
  return {...record,file:pointer.html.path,proofHash:pointer.sha256};
}
export async function compareFiles({root,files,api,bundle,progress=()=>{},historical=false,official,automatic=false}){
  const hashes=bundle?.source.files.map(f=>f.sha256);
  official??=await importReports({files,propertyConfirmed:true,finalConfirmed:true,apiFileHashes:hashes});
  if(!official.ready)throw Error('四份官方資料尚未完整。'+official.notes.join(' '));
  if(!historical && (!bundle||bundle.data.end!==official.end))throw Error('所選期間與本批不同，請使用歷史四檔對帳。');
  const key=digest([...official.fileHashes].sort());
  const previous=historical?await optional(path.join(root,state,'comparisons','historical-'+key+'.json')):null;
  if(automatic && previous) {
    const record=await unseal(root,previous);
    await checkFile(root,previous.html);
    return {...record,file:previous.html.path};
  }
  if(automatic && !historical) {
    const old=await boundProof(root,bundle);
    if(old && digest([...old.officialFileHashes].sort())===key)return old;
  }
  if(historical&&!api)throw Error('歷史四檔需連線至 GSC 才可按指定日期核對。');
  const result=historical?await compareHistorical(official,api.query,progress):reconcile(bundle.data,official,{apiFileHashes:hashes});
  const matches=result.result.flatMap(row=>row.daily).filter(day=>day.status==='passed').length;
  const record={...result,property,end:official.end,downloadId:historical?null:bundle.ref.downloadId,at:new Date().toISOString(),matches};
  const dir=path.join(root,historyDir,'compare-'+official.end+'-'+id());
  const pointer=await sealed(root,path.join(dir,'comparison.json'),record);
  const view=path.join(dir,'index.html');
  await atomic(view,comparisonHtml(dir,record));
  pointer.html={path:relative(root,view),sha256:sha(await fs.readFile(view))};
  await save(path.join(root,state,'comparison-log',path.basename(dir)+'.json'),pointer);
  await save(historical?path.join(root,state,'comparisons','historical-'+key+'.json'):binding(root,record.downloadId),pointer);
  return {...record,file:pointer.html.path,proofHash:pointer.sha256};
}
export async function collectInbox({root,api,bundle,progress}){
  const dir=path.join(root,'Weekly SOP/inbox/gsc/confirmed');
  const warnings=[],results=[];
  await fs.mkdir(dir,{recursive:true});
  const groups=[dir,...(await fs.readdir(dir,{withFileTypes:true})).filter(e=>e.isDirectory()).map(e=>path.join(dir,e.name))];
  const batches=[];
  for (const folder of groups){
    const files=(await fs.readdir(folder,{withFileTypes:true})).filter(e=>e.isFile()&&!e.name.startsWith('~$')&&/\.xlsx$/i.test(e.name)).map(e=>path.join(folder,e.name));
    if(!files.length)continue;
    try{
      const official=await importReports({files,propertyConfirmed:true,finalConfirmed:true,apiFileHashes:bundle?.source.files.map(f=>f.sha256)});
      batches.push({official,files});
    }catch(e){warnings.push('GSC 收件匣待核對。'+message(e));}
  }
  for(const batch of batches){
    const similar=batches.filter(b=>b.official.end===batch.official.end);
    if(similar.length>1 && new Set(similar.map(b=>digest([...b.official.fileHashes].sort()))).size>1){
      warnings.push('同一截止日有不同官方檔案，請逐批核對。');continue;
    }
    try{ results.push(await compareFiles({root,...batch,api,bundle,progress,automatic:true,historical:batch.official.end!==bundle?.data.end})); }
    catch(e){warnings.push('四檔對帳未完成。'+message(e));}
  }
  return {warnings:[...new Set(warnings)],results};
}
