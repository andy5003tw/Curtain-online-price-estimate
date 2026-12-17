import path from 'node:path';
import fs from 'node:fs/promises';
import {optional} from './curtain-store.mjs';
import {addVerifiedPublications,incomingRelease} from './curtain-fixed-releases.mjs';
import {fixedObservations} from './curtain-fixed-windows.mjs';
import {publishedReleases} from './curtain-workflow-observation.mjs';

const base='Weekly SOP';
const rootUrl='https://online.hong-sen.com/';
const list=async folder=>(await fs.readdir(folder,{withFileTypes:true}).catch(e=>e.code==='ENOENT'?[]:Promise.reject(e))).filter(x=>x.isFile()&&x.name.endsWith('.json')).map(x=>x.name).sort();
const band=p=>p>0&&p<=3?'1–3':p<=7?'4–7':p<=10?'8–10':p<=15?'11–15':p<=20?'16–20':p<=30?'21–30':'31+';
export function ctrBands(rows=[]) {
 return ['1–3','4–7','8–10','11–15','16–20','21–30','31+'].map(name=>{
  const group=rows.filter(r=>Number.isFinite(r.position)&&r.position>0&&band(r.position)===name&&Number.isFinite(r.impressions)&&Number.isFinite(r.clicks));
  const impressions=group.reduce((a,r)=>a+r.impressions,0),clicks=group.reduce((a,r)=>a+r.clicks,0),p=impressions?clicks/impressions:null;
  const margin=impressions>=100?1.96*Math.sqrt(p*(1-p)/impressions):null;
  return {band:name,sample:group.length,impressions,clicks,ctr:p,lower:margin===null?null:Math.max(0,p-margin),upper:margin===null?null:Math.min(1,p+margin),eligible:margin!==null};
 });
}
function leadRecord(obj,data) {
 const expectedEnd=data?.end, windows=new Set((data?.datasets??[]).filter(x=>x.kind==='web'&&!x.prior&&(x.days===7||x.days===28)&&x.end===expectedEnd).map(x=>`${x.start}/${x.end}`));
 if(obj?.site!==rootUrl||!windows.has(`${obj.start}/${obj.end}`))return null;
 const validMetric=v=>v&&Number.isSafeInteger(v.events)&&v.events>=0&&Number.isSafeInteger(v.users)&&v.users>=0;
 const sources={};
 for(const scope of ['all_sources','google_organic']){
  const value=obj.ga4?.[scope];if(!value||!['calculator_estimate','line_click','phone_click'].every(k=>validMetric(value[k])))return null;
  sources[scope]=Object.fromEntries(['calculator_estimate','line_click','phone_click'].map(k=>[k,{events:value[k].events,users:value[k].users}]));
 }
 const inquiries=obj.business_confirmed_deduplicated_inquiries;
 if(inquiries!==null&&(!Number.isSafeInteger(inquiries)||inquiries<0))return null;
 return {site:rootUrl,start:obj.start,end:obj.end,ga4:sources,business_confirmed_deduplicated_inquiries:inquiries,source:typeof obj.source==='string'?obj.source.slice(0,200):null};
}
export async function context({root,data,api,site,clock=new Date(),progress=()=>{}}){
 progress('核對發布後固定觀察窗');
 const registry=await optional(path.join(root,base,'config/target-registry.json'));
 const geo=[];
 for(const date of ['2026-12-02','2026-12-16']){
  const folder=path.join(root,base,'execution',date+'-geo-three-question');
  const review=await optional(path.join(folder,'ai-assisted-review.json'));
  if(!review){geo.push({date,status:'待補'});continue;}
  const rawPath=review.source_observation?.path;
  const raw=typeof rawPath==='string'&&!rawPath.includes('..')&&!path.isAbsolute(rawPath)?await optional(path.join(folder,rawPath)):null;
  geo.push({date,reviewer:review.reviewer,scope:review.review_scope,model:raw?.model??null,engine:raw?.engine??null,observations:raw?.observations??[],reviews:review.reviews??[],source:review.source_observation,status:raw?'已收件':'原回答待補'});
 }
 const questions=await optional(path.join(root,base,'config/ai-visibility-question-set.json'));
 const monthlyDir=path.join(root,base,'history/curtain-online/ai-visibility/monthly');
 const monthly=[];for(const name of await list(monthlyDir)){const value=await optional(path.join(monthlyDir,name));if(value)monthly.push(value);}
 const historical=await optional(path.join(root,base,'execution/2026-12-10-followup/report-readback.json'));
 const supplemental=await optional(path.join(root,base,'execution/2026-12-10-closeout/supplement-status.json'));
 const inbox={leads:[],releases:[]};
 for (const type of ['leads','releases']) {
  const folder=path.join(root,base,'inbox',type);
  for (const name of await list(folder)) {
   try {
    const obj=await optional(path.join(folder,name));
    if (type==='releases') inbox.releases.push(incomingRelease(obj,name));
    else {
     const record=leadRecord(obj,data);
     inbox.leads.push(record?{file:name,status:'已讀入，來源待核對',record}
      :{file:name,status:'待人工核對',reason:'站點、期間或彙總欄位不符；不納入'});
    }
   } catch {
    inbox[type].push({file:name,status:'讀取失敗'});
   }
  }
 }
 try {
  addVerifiedPublications(inbox.releases,publishedReleases(root));
 } catch {
  inbox.releases.push({status:'待人工核對',reason:'已驗證發布觀察帳本讀取未完成，請查核封存證據。'});
 }
 const observation=await fixedObservations({data,api,site,registry,records:inbox.releases,clock});
 return {...observation,geo,monthly,questions:questions?.questions??[],historicalGa4:historical?.ga4??null,supplemental,inbox,inspections:site?.inspections??null,
  estimate:{status:'待補',checks:['五種選款情境與案例至預選試算','320／390／1440 px 的 150 × 150 公分算例','地區參數與車資提示','雙窗整案最低施工費僅一次'],note:'本次未操作估價與送出詢價'},
  top10:{status:'待補',reason:'須兩個完整相鄰 28 天台灣精確詞均排名 ≤10，另需兩日固定地區與裝置自然結果樣本；不可用全球排名代替。'}};
}
