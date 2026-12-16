import {h,table,fmt,pct,list} from './curtain-view.mjs';
export const metric=r=>r&&r.impressions!=null?`${fmt(r.clicks)} / ${fmt(r.impressions)} / ${pct(r.ctr)} / ${fmt(r.position)}${r.partial?'（部分）':''}`:'未知';
const count=r=>r?.impressions!=null?fmt(r.clicks)+' / '+fmt(r.impressions):'未知';
const atPage=rows=>rows?.map(r=>r.keys?.at(-1)+'　'+metric(r)).join('、')||'未知';
const emptyIfFuture=w=>!w.daily?.length;
function details(w){
  const dates=h(w.start+' ～ '+w.end);
  const info='<p>'+h(w.reason)+' '+h(w.release?.source||w.source)+'</p>';
  const title=h(w.label)+'　'+dates+'　'+h(w.checksStatus||w.status);
  const rows=w.pages.map(p=>[h(p.url),h(metric(p.summary)),h(metric(p.appearance)),
    h(emptyIfFuture(w)?'尚未查核':p.missingDays.join('、')||'無'),
    h([p.googleCrawl?.lastCrawlPT,p.googleCrawl?.timing,p.googleCrawl?.versionEvidence?'有版本證據待複核':''].filter(Boolean).join(' ')),
    h([p.cooldownUntil,p.cooldown].filter(Boolean).join(' ')),h(p.interpretation)]);
  const segments=w.pages.flatMap(p=>p.segments?.length>1||p.transitionDays?.length?
    p.segments.map(s=>[h(p.url),h(s.start+' ～ '+s.end),h(s.version),h(metric(s.summary))]):[]);
  const terms=w.queryLandings?.terms||[];
  const termsView=terms.length?table(['精確詞','全站','主要頁','指定頁','已返回落點'],terms.map(t=>[
    h(t.keyword),h(metric(t.total)),h(t.targetPage),h(metric(t.target)),h(atPage(t.landings))])):'';
  return '<details><summary>'+title+'</summary>'+info+
    table(['頁面','Web','產品摘要','缺日期','Google 擷取（PT）','冷卻至','判讀'],rows)+termsView+
    (segments.length?table(['頁面','分段','版本','Web'],segments):'')+'</details>';
}
export function fixedView(extra){
  const windows=[...extra.fixed,...extra.inbox.releases.flatMap(r=>r.windows?.flatMap(p=>[p.before,p.after])||[])];
  const summary=windows.map(w=>[h(w.label),h(w.start+' ～ '+w.end),h(w.status),
    fmt(w.daysCoverage?.returned)+' / '+fmt(w.length),h(w.reason)]);
  const exact=windows.filter(w=>w.exact).map(w=>[h(w.label),h(metric(w.exact.total)),h(atPage(w.landing)),
    h(w.exact.devices.map(r=>r.keys[0]+' '+metric(r)).join('、')||'未知')]);
  const groups=windows.filter(w=>w.productGroups).map(w=>[h(w.label),h(metric(w.appearance?.total)),fmt(w.appearance?.pageRows),
    h(metric(w.productGroups.changed.web)),h(metric(w.productGroups.reference.web))]);
  const eight=extra.productSnippetHistory8d;
  const note=eight?'八天歷史窗的產品摘要點擊／曝光為 '+count(eight.before.appearance)+' → '+count(eight.after.appearance)+'。':'';
  return '<section><h2>發布後固定觀察窗</h2><p>Web 最終資料截至 '+h(extra.fixedWebFinal)+'（PT）。逐頁缺列、未證實的新版本及後續發布會影響判讀。發布日不計入前後窗。</p>'+
    table(['工作','期間（PT）','全站日列','日數','說明'],summary)+
    '<h3>11/27 調整前後，同一組頁面</h3><p>產品摘要是整站搜尋外觀。右兩欄為相同頁面的一般搜尋表現。'+h(note)+'</p>'+
    table(['期間','全站產品摘要','有產品摘要資料的頁數','12 個變更頁 Web','P012 參照頁 Web'],groups)+
    '<h3>12/06 前後，台灣全裝置「窗簾」</h3>'+table(['期間','全站精確詞','落點','裝置'],exact)+
    '<h3>逐頁發布證據與冷卻</h3>'+windows.map(details).join('')+
    '<h3>圖片與文章共用標記</h3>'+table(['工作','頁面','最後擷取（PT）','版本判讀'],(extra.otherReleases||[]).flatMap(r=>(r.pages||[]).map(p=>[
      h(r.label||r.id),h(p.url),h(p.googleCrawl?.lastCrawlPT),h(p.googleCrawl?.timing)])))+
    '<h3>新增發布收件</h3>'+table(['來源','狀態','PT 發布日','版本','說明'],extra.inbox.releases.map(r=>[h(r.file||r.queueId),h(r.status),h(r.publishedPT),h(r.version),h(r.reason||r.description)]),'沒有待處理的發布檔。')+'</section>';
}
export function leadView(extra){
  const history=extra.historicalGa4;
  const entries=extra.inbox.leads.filter(x=>x.record).map(x=>x.record);
  const values=m=>m?fmt(m.events)+' / '+fmt(m.users):'未知';
  const gaRows=(label,obj,organic)=>[['全部來源',obj?.all_sources],[organic,obj?.google_organic??obj?.organic_search]]
    .map(([key,stats])=>[h(label),h(key),values(stats?.calculator_estimate),values(stats?.line_click),values(stats?.phone_click)]);
  const hist=history?gaRows('歷史 12/01 ～ 12/07',history,'自然搜尋（歷史口徑）'):[];
  return '<section><h2>估價與詢價</h2><p>'+h(extra.estimate.status)+'。'+h(extra.estimate.note)+'</p>'+
    '<p>以下事件依序顯示事件次數與使用者數。自然搜尋來源須以原報表的篩選範圍判讀。</p>'+
    table(['期間','來源','試算','LINE 點擊','電話點擊'],[...entries.flatMap(r=>gaRows(r.start+' ～ '+r.end,r.ga4,'Google 自然搜尋')),...hist])+
    '<h3>業務去重後的有效詢價</h3>'+table(['期間','有效詢價','資料來源'],entries.map(r=>[h(r.start+' ～ '+r.end),r.business_confirmed_deduplicated_inquiries===null?'未知':fmt(r.business_confirmed_deduplicated_inquiries),h(r.source)]),'本期未知，等待業務彙總。')+
    list(extra.inbox.leads.filter(x=>!x.record).map(x=>x.file+'　'+(x.reason||x.status)))+'</section>';
}
