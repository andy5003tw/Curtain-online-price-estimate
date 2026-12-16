import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { card, fmt, h, page, table, list, tw } from './curtain-view.mjs';

const base = 'https://online.hong-sen.com';
const scenarios = [
  { id: 'P003', slug: 's-fold-curtains', anchor: 'sanchong-s-fold', label: '三重蛇形簾' },
  { id: 'P005', slug: 'roller-blinds', anchor: 'banqiao-roller', label: '板橋捲簾' },
  { id: 'P006', slug: 'aluminum-blinds', anchor: 'zhonghe-aluminum', label: '中和鋁百葉' },
];
const spaces = ['客廳落地窗','臥室遮光','西曬窗面','廚房與浴室','租屋與小窗'];
const viewports = [320, 390, 1440];
const blocked = /google|doubleclick|facebook|clarity\.ms|hotjar|analytics|pixel/i;
export function allowedRequest(req){
  const url=new URL(req.url());
  const allowedRead = url.origin === base && req.method() === 'GET' && !blocked.test(url.pathname) &&
    !/^\/(?:api|private|admin|download)(?:\/|$)/i.test(url.pathname) && !/\.php$/i.test(url.pathname);
  const allowedCalc = url.origin === base && url.pathname === '/api/calc.php' && req.method() === 'POST';
  return allowedRead || allowedCalc;
}
export function twoWindows(windows,minimum){
  if(windows.length!==2||!Number.isFinite(minimum)||minimum<0)throw Error('缺少雙窗試算依據');
  const material=windows.reduce((n,x)=>n+x.material_cost,0);
  const installation=windows.reduce((n,x)=>n+x.install_cost,0);
  return {material,installation,minimum,amount:material+Math.max(minimum,installation),automaticMerge:false};
}
async function calculate(tab,id,area){
  const selected=tab.getByLabel('選擇產品');
  await selected.waitFor({state:'visible'});
  const url=new URL(tab.url());
  if(url.searchParams.get('product')!==id || (url.searchParams.get('area')||undefined)!==area ||
    await selected.inputValue()!==id)throw Error('估價器未自動選入指定款式或地區參數不符');
  const width=tab.getByLabel('寬度（公分）'),height=tab.getByLabel('高度（公分）');
  await width.clear();await height.clear();
  const [response]=await Promise.all([
    tab.waitForResponse(r=>{
      if(r.url()!==base+'/api/calc.php'||r.request().method()!=='POST')return false;
      const body=r.request().postDataJSON();
      return body.product_id===id&&Number(body.width_cm)===150&&Number(body.height_cm)===150&&body.area_id===area;
    },{timeout:25000}),
    (async()=>{await width.fill('150');await height.fill('150');})()
  ]);
  const payload=await response.json();
  if(!response.ok()||!payload.ok)throw Error('匿名估價 API 未回傳成功');
  const box=tab.locator('.result-box');
  await box.getByText('本窗總估價').waitFor({state:'visible'});
  const text=await box.innerText();
  const amount=re=>{
    const value=text.match(re)?.[1];
    if(!value)throw Error('估價金額或最低施工費顯示不完整');
    return Number(value.replaceAll(',',''));
  };
  const ui={material_cost:amount(/材料費\s*NT\$\s*([\d,]+)/),install_cost:amount(/基本安裝費\s*NT\$\s*([\d,]+)/),total_price:amount(/本窗總估價\s*NT\$\s*([\d,]+)/)};
  for(const key of Object.keys(ui))if(payload.data?.[key]!==ui[key])throw Error('畫面與本次 API 金額不符 '+key);
  const minimum=amount(/最低總施工費為\s*NT\$\s*([\d,]+)/);
  if(ui.material_cost+ui.install_cost!==ui.total_price || minimum!==1300 || !/兩扇窗一起施工時，先合計施工費/.test(text) ||
     !/同一案只套用一次/.test(text) || !['未含車資','未施工不收車資','市區施工免車資','偏遠地區'].every(x=>text.includes(x)))
    throw Error('單窗金額、雙窗最低施工費或車資條件需複核');
  return {selected_product:id,area,url:tab.url(),http:response.status(),ui,minimum,travel_notice:true,apiMatches:true};
}
async function checkSpaces(tab){
  const rows=[];
  for(const name of spaces){
    const item=tab.locator('#compare-by-space article').filter({has:tab.getByRole('heading',{name,exact:true})});
    const links=await item.locator('a').evaluateAll(as=>as.filter(a=>a.getClientRects().length).map(a=>a.getAttribute('href')));
    const detail=links.filter(s=>s.startsWith('/products/')),estimate=links.filter(s=>s.startsWith('/calculator/?product='));
    const ok=links.some(s=>s.startsWith('/cases/#'))&&new Set(detail).size===2&&new Set(estimate).size===2;
    rows.push({name,links,ok});
  }
  return rows;
}
export async function checkEstimates({dir,progress=()=>{}}){
  const runs=[],issues=[],notes=[],started=new Date().toISOString();
  let browser,spaceChecks=[],district=null,pair=null;
  const open=async width=>{
    const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
    await context.route('**/*',route=>{
      const req=route.request();
      if(!allowedRequest(req)||['image','media','font'].includes(req.resourceType()))return route.abort();
      return route.continue();
    });
    const tab=await context.newPage();
    tab.setDefaultTimeout(15000);
    return tab;
  };
  try{
    browser=await chromium.launch({channel:'msedge',headless:true}).catch(()=>chromium.launch({channel:'chrome',headless:true}));
    for (const viewport of viewports) for (const c of scenarios) {
      progress('估價互動 '+viewport+' px · '+c.label);
      const run={viewport,product_id:c.id,case:c.label,dimensions_cm:{width:150,height:150},steps:[]};
      runs.push(run);
      const tab=await open(viewport);
      try{
        const res=await tab.goto(base+'/products/',{waitUntil:'domcontentloaded',timeout:30000});
        if(res?.status()!==200)throw Error('產品總覽無法開啟');
        if(!spaceChecks.length)spaceChecks=await checkSpaces(tab);
        const follow=async(parent,href)=>{
          await parent.locator('a[href="'+href+'"]:visible').first().click();
          await tab.waitForURL(base+href,{waitUntil:'domcontentloaded'});
          run.steps.push(href);
        };
        await follow(tab.locator('#compare-by-space'),'/cases/#'+c.anchor);
        const article=tab.locator('article#'+c.anchor);
        await article.waitFor({state:'visible'});
        await follow(article,'/products/'+c.slug+'/');
        await follow(tab,'/calculator/?product='+c.id);
        Object.assign(run,await calculate(tab,c.id),{result:'pass'});
      }catch(e){run.result='fail';run.error=e.message.split('\n')[0];issues.push(viewport+' px '+c.id+' '+run.error);}
      finally{await tab.context().close();}
    }
    if(spaceChecks.length!==5||spaceChecks.some(x=>!x.ok))issues.push('五種空間情境的實景、款式或試算連結有缺漏。');
    const rollers=runs.filter(x=>x.result==='pass'&&x.product_id==='P005');
    if(rollers.length>=2)pair=twoWindows(rollers.slice(0,2).map(x=>x.ui),rollers[0].minimum);
    for(const c of scenarios){
      if(new Set(runs.filter(x=>x.product_id===c.id&&x.ui).map(x=>JSON.stringify(x.ui))).size>1)issues.push(c.id+' 跨尺寸試算金額不同。');
    }
    progress('估價器三重區參數與施工費');
    const districtTab=await open(390);
    await districtTab.goto(base+'/calculator/?product=P007&area=sanchong',{waitUntil:'domcontentloaded',timeout:30000});
    district=await calculate(districtTab,'P007','sanchong');
  }catch(e){issues.push('互動驗收未完成。'+e.message.split('\n')[0]);}
  finally{await browser?.close();}
  if(pair)notes.push('兩扇 150 × 150 公分捲簾以兩筆單窗結果推算。材料 '+fmt(pair.material)+' 元，原施工費合計 '+fmt(pair.installation)+' 元，套用一次整案最低施工費 '+fmt(pair.minimum)+' 元後，合計 '+fmt(pair.amount)+' 元。網站提供單窗試算。');
  if(district)notes.push('P007 三重區參數已送達匿名試算，畫面與 API 同為 '+fmt(district.ui.total_price)+' 元。');
  notes.push('以瀏覽器視窗模擬手機尺寸。第三方、分析與聯絡請求均封鎖，僅允許公開頁面及匿名計價。未操作實機 Safari。');
  const ok=!issues.length&&!!pair&&!!district&&runs.length===9;
  const result={checked_at:started,runs,five_scenarios:spaceChecks,district,multi_window:pair,notes,issues,ok};
  await fs.writeFile(path.join(dir, 'estimates.json'),JSON.stringify(result,null,2)+'\n','utf8');
  const rows=runs.map(r=>[h(r.viewport+' px'),h(r.case),h(r.selected_product),fmt(r.ui?.material_cost),fmt(r.ui?.install_cost),fmt(r.ui?.total_price),h(r.error||'與 API 相符')]);
  const body='<section><div class="cards">'+card('案例至試算',runs.filter(r=>r.result==='pass').length+' / 9','三種視窗 × 三個案例')+
    card('選款情境',spaceChecks.filter(x=>x.ok).length+' / 5','每種情境含實景與兩款試算')+card('待查項目',issues.length,'')+'</div>'+list(issues)+'</section>'+
    '<section><h2>150 × 150 公分試算</h2>'+table(['寬度','案例','自動帶入','材料','安裝','本窗總額','檢查'],rows)+list(notes)+'</section>'+
    '<section><h2>五種選款情境</h2>'+table(['情境','產品與估價入口','結果'],spaceChecks.map(x=>[h(x.name),h(x.links.join('、')),x.ok?'齊全':'待查']))+'</section>';
  await fs.writeFile(path.join(dir, 'estimates.html'),page('估價器瀏覽器檢查',tw(started)+'　·　金額單位為新台幣',body),'utf8');
  return result;
}
