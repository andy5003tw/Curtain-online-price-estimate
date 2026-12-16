import path from 'node:path';
import {read,save,atomic} from './curtain-store.mjs';
import {metric,fixedView,leadView} from './curtain-insights-view.mjs';
import {h,page,table,fmt,pct,link} from './curtain-view.mjs';
import {context,ctrBands} from './curtain-insights-context.mjs';

export async function buildInsights({root,dir,data,api,site,estimate,clock=new Date(),progress=()=>{}}) {
  progress('彙整主攻詞與觀察資產');
  const registry=await read(path.join(root,'Weekly SOP/config/target-registry.json'));
  const dataset=(n,scope,dims,prior=false)=>data?.datasets?.find(d=>d.days===n&&d.scope===scope&&d.kind==='web'&&d.prior===prior&&d.status==='complete'&&JSON.stringify(d.dimensions)===JSON.stringify(dims));
  const find=(d,keys)=>d?.rows?.find(r=>JSON.stringify(r.keys)===JSON.stringify(keys))??null;
  const make=(t,n,scope='world')=>{
    const query=dataset(n,scope,['query']),qp=dataset(n,scope,['query','page']),pages=dataset(n,scope,['page']);
    const url='https://online.hong-sen.com'+t.ownerUrl;
    const variants=(t.variants||[]).map(term=>({term,row:find(query,[term])})).filter(x=>x.row).sort((a,b)=>b.row.impressions-a.row.impressions);
    const contextTerms=t.clusterId==='product-P003'?['客廳窗簾','落地窗窗簾']:[];
    const terms=new Set([t.primaryKeyword,...(t.variants||[]).filter(v=>!contextTerms.includes(v))]);
    const matching=qp?.rows?.filter(r=>terms.has(r.keys?.[0]))??[];
    const total=matching.reduce((sum,r)=>sum+r.impressions,0),owner=matching.filter(r=>r.keys[1]===url).reduce((sum,r)=>sum+r.impressions,0);
    const prior=find(dataset(n,scope,['page'],true),[url]);const current=find(pages,[url]);
    const landings=qp?.rows?.filter(r=>r.keys[0]===t.primaryKeyword)??[];
    const intentRows=qp?.rows?.filter(r=>contextTerms.includes(r.keys[0]))??[];
    return {keyword:t.primaryKeyword,landings,intentRows,url:t.ownerUrl,page:current,previousPage:prior,exact:find(query,[t.primaryKeyword]),landing:find(qp,[t.primaryKeyword,url]),bestVariant:variants.find(v=>terms.has(v.term))??null,clusterShare:total?owner/total:null,clusterShareNote:'僅已返回查詢×頁面列，非全量曝光',clickDrop:!!(prior&&current&&prior.clicks>=10&&current.clicks<=prior.clicks*.5)};
  };
  const bands=ctrBands(dataset(28,'world',['page'])?.rows);
  const owners=registry.targets.map(t=>({...t,windows:{7:make(t,7),28:make(t,28)},taiwan:{7:make(t,7,'taiwan'),28:make(t,28,'taiwan')}}));
  const pageRows=dataset(28,'world',['page'])?.rows??[];
  for(const owner of owners){
    const row=owner.windows[28].page;
    const peers=pageRows.filter(r=>r!==row&&Number.isFinite(r.position)&&r.position>0&&row&&Math.ceil(r.position)===Math.ceil(row.position));
    const impressions=peers.reduce((n,r)=>n+(r.impressions||0),0),clicks=peers.reduce((n,r)=>n+(r.clicks||0),0);
    owner.ctrAssessment={status:'樣本不足，持續觀察',peerPages:peers.length,peerImpressions:impressions,peerCtr:impressions?clicks/impressions:null,scope:'全球 28 天，同整數排名，排除本頁'};
    if(row&&row.impressions>=100&&peers.length>=2&&impressions>=100){owner.ctrAssessment.status=row.clicks/row.impressions<clicks/impressions?'低於同排名頁面平均，待人工檢查':'未低於同排名頁面平均';}
  }
  const watches=registry.monitorOnlyAssets;
  const extra=await context({root,data,api,site,clock,progress});
  const curtainCurrent=find(dataset(28,'taiwan',['query']),['窗簾']);
  const curtainPrevious=find(dataset(28,'taiwan',['query'],true),['窗簾']);
  extra.top10.current=curtainCurrent;extra.top10.previous=curtainPrevious;
  if(estimate)extra.estimate={...extra.estimate,status:estimate.ok?'估價互動通過':'估價互動待複查',note:estimate.notes.join(' '),issues:estimate.issues};
  const positions=[curtainCurrent?.position,curtainPrevious?.position];
  extra.top10.status=positions.every(Number.isFinite)?(positions.every(n=>n<=10)?'排名達標，兩日自然搜尋樣本待確認':'兩個完整期間尚未同時進入前十'):'精確詞資料待補';
  extra.top10.landing=['/','/products/','/calculator/'].map(route=>({route,...Object.fromEntries([7,28].flatMap(n=>[false,true].map(prior=>[
    (prior?'prior':'current')+n,find(dataset(n,'taiwan',['query','page'],prior),['窗簾','https://online.hong-sen.com'+route])
  ])))}));
  const warnings=[];
  if(extra.fixed.some(x=>x.status!=='已取數'))warnings.push('部分發布後固定窗尚未到期或待補查。');
  if(!extra.inbox.leads.some(x=>x.record))warnings.push('本期詢價未知，可在 inbox/leads/ 補入 GA4 與去重詢價彙總。');
  if(extra.inbox.releases.some(x=>x.reason||x.status==='讀取失敗'))warnings.push('inbox/releases/ 有發布紀錄待核對。');
  const result={generatedAt:clock.toISOString(),dataEnd:data?.end??null,owners,watches,bands,warnings,watchCount:watches.length,...extra};
  const rows=owners.map(o=>{const w=o.windows[28];return [h(o.primaryKeyword),h(o.ownerUrl),h(metric(w.page)),h(metric(w.exact)),h(metric(w.landing)),h(w.bestVariant?`${w.bestVariant.term}：${metric(w.bestVariant.row)}`:'未知'),h(pct(w.clusterShare)),h((w.clickDrop?'點擊較前期減半；':'')+o.ctrAssessment.status)];});
  const twRows=owners.map(o=>[h(o.primaryKeyword),h(metric(o.taiwan[7].exact)),h(metric(o.taiwan[7].landing)),h(metric(o.taiwan[28].exact)),h(metric(o.taiwan[28].landing))]);
  const landingRows=extra.top10.landing.map(item=>[h(item.route),...[item.prior7,item.current7,item.prior28,item.current28].map(r=>h(metric(r)))]);
  const overlap=owners.flatMap(o=>[o.windows[28].landings,o.windows[28].intentRows].flatMap((arr,i)=>arr.map(r=>[h(r.keys[0]),h(o.ownerUrl),h(r.keys[1]),h(metric(r)),i?'情境詞，與產品意圖分開':'精確詞，需核對意圖'])));
  const compareRows=owners.map(o=>[h(o.ownerUrl),...[o.windows[7].previousPage,o.windows[7].page,o.windows[28].previousPage,o.windows[28].page].map(r=>h(metric(r))),
    fmt(o.ctrAssessment.peerPages),pct(o.ctrAssessment.peerCtr),h(o.ctrAssessment.status)]);
  const geoRows=extra.geo.flatMap(g=>(g.reviews||[]).map(r=>[h(g.date),h(g.model),h(r.question_id),h(({partial:'部分正確',correct:'正確',incorrect:'錯誤'})[r.accuracy]||r.accuracy),h(r.brand_mentioned?'是':'否'),h((r.observed_citation_urls||[]).some(u=>{try{return new URL(u).hostname==='online.hong-sen.com';}catch{return false;}})?'是':'否'),h(r.official_evidence_urls?.join('、')),h(r.accuracy_note)]));
  const monthlyRows=extra.monthly.flatMap(m=>(m.snapshots||[]).map(s=>[h(m.month),h(s.observed_at),h(s.engine),h(s.model),h(s.metrics?.sample_size),h(s.metrics?.mention_count),h(s.metrics?.citation_count)]));
  const html=page('搜尋、估價與發布觀察',`資料截止 ${data?.end??'未知'}；僅供觀察`,
    `<section><h2>主攻詞：28 天全球資料</h2><p>欄位為點擊／曝光／CTR／平均排名。詞群占比只涵蓋 Google 回傳的列。未回傳的數值保持未知。</p>${table(['主攻詞','主要頁','整頁','全站精確詞','指定頁精確詞','曝光最高變體','詞群占比','提醒'],rows)}</section>`+
    `<section><h2>整頁前後期與 CTR 同儕</h2><p>同儕採全球 28 天相同整數排名並排除本頁。至少兩個其他頁面，且本頁與同組分別達 100 曝光時才比較。</p>${table(['頁面','前 7 天','近 7 天','前 28 天','近 28 天','同排名頁數','同組 CTR','觀察'],compareRows)}<details><summary>精確詞落點與 P003 情境詞</summary><p>同詞分布多頁時先檢查使用者意圖。P003 的客廳、落地窗情境與蛇形窗簾主詞分開看。</p>${table(['查詢','主攻頁','實際落點','成效','說明'],overlap)}</details></section>`+
    `<section><h2>台灣全裝置精確詞</h2>${table(['主攻詞','7 天全站','7 天指定頁','28 天全站','28 天指定頁'],twRows)}<p>窗簾前期 28 天：${h(metric(curtainPrevious))}；本期 28 天：${h(metric(curtainCurrent))}。${h(extra.top10.status)}。${h(extra.top10.reason)}</p>${table(['「窗簾」落點','前 7 天','近 7 天','前 28 天','近 28 天'],landingRows)}</section>`+
    `<section><h2>CTR 同排名群組</h2><p>全球 28 天頁面樣本；至少 100 曝光才顯示 95% 常態近似範圍，僅供觀察。</p>${table(['排名','頁面數','曝光','點擊','CTR','可信範圍'],bands.map(b=>[h(b.band),h(b.sample),h(b.impressions),h(b.clicks),h(pct(b.ctr)),h(b.eligible?`${pct(b.lower)}–${pct(b.upper)}`:'樣本不足')]))}</section>`+
    `<section><h2>觀察資產</h2>${table(['名稱','網址','觀察詞'],watches.map(x=>[h(x.label),h(x.url),h(x.monitoringTerms.join('、'))]))}</section>`+
    fixedView(extra)+
    leadView(extra)+
    `<section><h2>GEO 三題直接觀測</h2><p>部分正確不計為整題錯誤；原回答與引用保存在 JSON 和原始證據。</p>${table(['日期','模型','題目','正確性','品牌提及','本站被引用','官網證據','審查說明'],geoRows)}<h3>每月六題（獨立題組）</h3><p>${h(extra.questions.length)} 題，歷史 ${h(extra.monthly.length)} 個月份；與三題不混算。</p>${table(['月份','觀測時間','來源','模型','題數','品牌提及','引用'],monthlyRows)}</section>`+
    `<section><h2>待補與限制</h2><p>${h(warnings.join('。')||'無額外提醒')}　Google 最近擷取時間無法單獨證明當時看到的版本。實機 Safari、Bing 後台另行補查。</p></section>`,
    link(dir,path.join(dir,'insights.json'),'原始觀察、日列與引用紀錄'));
  await save(path.join(dir,'insights.json'),result);
  await atomic(path.join(dir,'insights.html'),html);
  return {warnings,watchCount:watches.length,ownerCount:owners.length};
}
