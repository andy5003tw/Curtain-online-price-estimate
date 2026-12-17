import fs from 'node:fs/promises';
import path from 'node:path';
import {page,card,badge,table,list,h,fmt,pct,link,tw} from './curtain-view.mjs';
import {state,historyDir,reportDir,inside,optional,relative,unseal,checkFile,sha,atomic,sealed} from './curtain-store.mjs';
import {loadDownload} from './curtain-download.mjs';
import {reports,labels,findDataset} from './weekly-gsc-data.mjs';

export function metricsTable(data){
  const rows=[];
  for(const r of reports){
    const {kind,days}=r;
    for(const prior of [false,true]){
      const t=findDataset(data.datasets,{kind,days,prior,dimensions:[]});
      const m=t?.status==='complete'?t.rows[0]:null;
      rows.push([h(labels[kind])+' '+days+' 天',prior?'前期':'本期',t?h(t.start)+' ～ '+h(t.end):'未取得',
        fmt(m?.clicks),fmt(m?.impressions),pct(m?.ctr),kind==='web'?fmt(m?.position):'不適用']);
    }
  }
  return table(['範圍','期別','日期（PT）','點擊','曝光','CTR','平均排名'],rows);
}
export function renderQueue(flow,legacy) {
  const names={live_verified:'已上線驗收',observing_7d:'7 天觀察中',active:'進行中',local_validated:'本機已驗收',completed:'已結案',observation_only:'只供觀察',empty:'尚無工作'};
  const rows=(flow?.candidates||[]).map(x=>[h(x.round),h(x.page),h(x.keyword),h(x.action),h(x.reason),h(x.owner)]);
  const diffs=legacy?.differences??[];
  return `<section id="queue"><h2>工作佇列與待採用建議</h2>
  <p>已採用工作　${badge(names[legacy?.status]??legacy?.status)}　${h(legacy?.queueId)}</p>
  <p>本次分析　${h(flow?.queueId)}　·　${fmt(flow?.rounds)} 輪　·　${fmt(flow?.optional?.length)} 項小幅建議</p>
  <p>${h(flow?.reason||'資料尚未齊備，未建立可採用的工作。')}</p>
  ${rows.length?table(['輪次','網址','主攻詞','行動','依據','登記群組'],rows):''}
  <p>技術檢查由 seo_technical 負責，詞頁與案例由 content_geo 負責，結構化資料交給 schema_specialist。seo_qa 獨立複核。</p>
  <details><summary>技術檢查及觀察清單</summary>
  ${table(['順序','檢查','條件'],(flow?.technical||[]).map(t=>[fmt(t.priority),h(t.title),h(t.scope)]))}
  ${table(['關鍵字','頁面','冷卻至','原因'],(flow?.observations||[]).map(t=>[h(t.primary_keyword),h(t.page),h(t.cooldown_until),h(t.reason)]))}</details>
  <details><summary>舊工作封存與差異　·　${fmt(legacy?.count)} 檔案，${fmt(legacy?.references)} 條引用</summary>
  ${table(['來源','後續發布','原始版本核對'],diffs.map(d=>[h(d.path),h(d.release),d.reproduced?badge('可重現'):badge('待複核','warning')]),'未列來源差異')}
  <p>原始版本核對供追溯使用。已上線的工作不會因重新分析而再次派發。</p></details></section>`;
}
export function renderOverview(root,dir,summary,data,flow,legacy){
  const s=summary, m=s.metrics, a=s.archive;
  const links=s.links.map(item=>link(dir,path.join(root,item.path),item.label)).join('');
  const details=s.steps.map((step,i)=>`<details ${step.errors.length?'open':''}><summary>0${i+1}　${h(step.title)}　${step.errors.length?badge('異常','error'):step.warnings.length?badge('提醒','warning'):badge('完成')}</summary>${list([...step.errors,...step.warnings,...step.messages])}</details>`).join('');
  const cards=[
    card('網站異常',fmt(m.issues),fmt(m.checked)+' 個公開網址'),
    card('重要提醒',s.warnings+' 項',fmt(m.indexWarnings)+' 項索引提醒'),
    card('持續觀察',fmt(m.watch),'觀察資產與待複查頁'),
    card('待採用建議',s.candidate?.count??0,s.mode===7?'7 天巡檢':'28 天重點優化')
  ].join('');
  const prompt=s.attention.length?list(s.attention):'<p>本批沒有需要補查的項目。</p>';
  const stats=data?`<section><h2>Google 搜尋成效</h2>
    <p>Web 已結算 ${h(data.webEnd)}　·　AI 已結算 ${h(data.aiEnd)}　·　共同截止日 ${h(data.end)}（PT）</p>
    <p>${a?'四檔讀回通過　·　'+(a.reused?'沿用':'新下載')+' '+h(a.downloadId)+'　·　歸檔日 '+h(a.day)+'　·　':''}${h(s.comparison||'獨立四檔待補')}</p>
    ${metricsTable(data)}
    <small>全球、全部裝置、網頁文字搜尋。一般搜尋已包含 AI，兩者分開比較。未提供與無法計算的指標顯示「—」。</small>
    <details><summary>資料範圍及限制</summary>${list(data.notes)}</details></section>`:'';
  const tech=s.site?`<section><h2>網站與 Google 索引</h2><div class="cards">${card('索引已查核',fmt(s.site.indexed)+' / '+fmt(s.site.samples),'已取得網址審查結果')+card('舊網址導向',fmt(s.site.redirects),'已查核')+card('結構化資料',fmt(s.site.schemas),'JSON-LD 已解析')+card('文章 FAQ',fmt(s.site.faqs),'與可見文字一致')}</div>
    <p>正式 HTTP、本機輸出與 Google 快照分開核對，未執行的外部工具列為待查。</p></section>`:'';
  return page('窗簾估價站｜'+s.mode+' 天'+(s.mode===7?'巡檢':'重點優化'),
    `台灣時間 ${tw(s.startedAt)}　·　巡檢批次 ${s.runId}　·　${s.message}`,
    `<div class="cards">${cards}</div><section><h2>目前需要處理的事項</h2>${prompt}</section>${stats}${tech}
    ${renderQueue(flow,legacy)}<section><h2>七階段執行紀錄</h2>${details}</section>`,
    links+'<a href="#queue">工作佇列</a>'+link(dir,path.join(root,historyDir,'index.html'),'歷史紀錄'));
}
export async function makeManifest(root,dir,s) {
  const refs=[];
  for(const name of new Set([relative(root,path.join(dir,'index.html')),relative(root,path.join(dir,'summary.json')),
    ...s.links.map(x=>x.path),...s.artifacts])){
    const file=await inside(root,name);
    if(!(await fs.stat(file)).isFile())throw Error('報告連結缺少檔案 '+name);
    refs.push({path:name,sha256:sha(await fs.readFile(file))});
  }
  const manifest={runId:s.runId,download:s.download,startedAt:s.startedAt,level:s.level,files:refs};
  const ref=await sealed(root,path.join(dir,'manifest.json'),manifest);
  return {...ref,runId:s.runId};
}
export async function verifyReport(root,ref,deep=true){
  const folder=reportDir(ref.runId);
  if(ref.path!==folder+'/manifest.json')throw Error('報告位置不符。');
  const manifest=await unseal(root,ref);
  if(manifest.runId!==ref.runId)throw Error('報告批次不相符。');
  const summary=manifest.files.find(file=>file.path===folder+'/summary.json');
  if(!summary||!manifest.files.some(file=>file.path===folder+'/index.html'))throw Error('缺少必要報告檔案。');
  const s=await unseal(root,summary);
  if(s.runId!==ref.runId)throw Error('摘要批次不符。');
  if(deep) {
    for(const f of manifest.files)await checkFile(root,f);
    if(manifest.download)await loadDownload(root,manifest.download);
  }
  return s;
}
export async function writeHistory(root) {
  const history=path.join(root,historyDir),folder=path.join(root,'Weekly SOP/reports');
  const log=await optional(path.join(root,state,'runs.json'),{});
  const names=(await fs.readdir(folder).catch(()=>[])).filter(n=>/^auto-[a-f0-9]{8}$/.test(n));
  const records=[];
  for(const name of names){
    const runId=name.slice(-8), dir=path.join(folder,name);
    try {
      const ref=log[runId];
      if(!ref){
        const info=await optional(path.join(dir,'started.json'),{});
        records.push({runId,startedAt:info.startedAt,downloadId:info.downloadId,interrupted:true});continue;
      }
      const s=await verifyReport(root,ref);
      records.push({runId,startedAt:s.startedAt,downloadId:s.download?.downloadId,level:s.level,
        message:s.message,end:s.metrics.end,view:path.join(dir,'index.html')});
    } catch {records.push({runId,broken:true});}
  }
  records.sort((a,b)=>String(b.startedAt||'').localeCompare(a.startedAt||''));
  const rows=records.map(r=>{
    const successor=r.interrupted&&r.downloadId&&records.findLast(x=>x.view&&x.level!=='error'&&x.downloadId===r.downloadId&&x.startedAt>r.startedAt);
    const title=r.broken?'檔案異常':successor?'後續已接續':r.interrupted?'執行中斷':r.level==='error'?'有異常':r.level==='warning'?'有提醒':'已完成';
    const file=successor?.view??r.view;
    return [h(tw(r.startedAt)),h(r.runId),h(r.downloadId),h(r.end),badge(title,r.broken?'error':r.level),file?link(history,file,successor?'查看接續結果':r.message):'無可驗證報告'];
  });
  const compare=[], receipts=new Map();
  for(const folder of ['comparisons','comparison-log']){
    const base=path.join(root,state,folder);
    for(const name of await fs.readdir(base).catch(()=>[])){
      if(!name.endsWith('.json'))continue;
      const ptr=await optional(path.join(base,name)).catch(()=>null);
      if(ptr?.path)receipts.set(ptr.path,ptr);
    }
  }
  for(const name of (await fs.readdir(history).catch(()=>[])).filter(n=>/^compare-\d{4}-\d\d-\d\d-[a-f0-9]{8}$/.test(n)).sort().reverse()){
    try{
      const ptr=receipts.get(historyDir+'/'+name+'/comparison.json');
      if(!ptr||ptr.html?.path!==historyDir+'/'+name+'/index.html')throw Error('缺少對帳收據');
      const d=await unseal(root,ptr);
      await checkFile(root,ptr.html);
      compare.push([h(d.end),h(d.downloadId??'歷史重查'),h(tw(d.at)),link(history,path.join(history,name,'index.html'),d.matches+' / 70 筆相符')]);
    }catch{compare.push([h(name),'—','—','對帳紀錄異常']);}
  }
  await atomic(path.join(history,'index.html'),page('巡檢與對帳歷史','同一組四份 Excel 可以產生多次網站檢查。各列按巡檢批次計算。',
    '<section><h2>巡檢報告</h2>'+table(['台灣開始時間','巡檢','下載','截止日','狀態','詳細資料'],rows)+'</section>'+
    '<section><h2>獨立四檔對帳</h2>'+table(['截止日','下載批次','對帳時間','結果'],compare)+'</section>'));
  return historyDir+'/index.html';
}
