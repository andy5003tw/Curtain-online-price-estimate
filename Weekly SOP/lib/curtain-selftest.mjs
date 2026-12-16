import {chromium} from 'playwright-core';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {sha,save,optional,digest,state} from './curtain-store.mjs';
import {load} from 'cheerio';

export async function fingerprint(root){
  const base=path.join(root,'Weekly SOP'), items=[];
  for(const name of ['','lib','tests']){
    const folder=path.join(base,name);
    for(const f of (await fs.readdir(folder)).sort()){
      if(!/\.(ps1|cmd|hta|mjs)$|^package(-lock)?\.json$/i.test(f))continue;
      items.push([name,f,sha(await fs.readFile(path.join(folder,f)))]);
    }
  }
  for(const name of ['scripts','Weekly SOP/config']){
    const dir=path.join(root,name);
    for (const f of (await fs.readdir(dir)).sort()){
      if(!/^(?:(?:test-)?(?:weekly-sop|seo-geo)|(?:write|get|complete|invoke)-seo-geo).*\.(?:ps1|mjs)$|^(?:site-config|target-registry|ai-visibility-question-set)\.json$/.test(f))continue;
      items.push([name,f,sha(await fs.readFile(path.join(dir,f)))]);
    }
  }
  return digest(items);
}
export async function regression({root,dir,mode,progress=()=>{},last}){
  const version=await fingerprint(root);
  const file=path.join(root,state,'selftest.json');
  const prev=await optional(file);
  if(last && prev?.passed && prev.version===version && mode!==28){
    const {verifyReport}=await import('./curtain-report.mjs');
    const result=await verifyReport(root,last).catch(()=>null);
    if(result && !result.errors)return {...prev,reused:true};
  }
  progress('執行隔離回歸及 FAQ 差異測試');
  const cwd=path.join(root,'Weekly SOP');
  const tests=(await fs.readdir(path.join(cwd,'tests'))).filter(n=>n.endsWith('.test.mjs')).sort().map(n=>'tests/'+n);
  if(!tests.length)throw Error('未找到隔離測試。');
  await save(file,{version,passed:false});
  const log=await new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,['--test','--test-reporter=tap','--test-concurrency=2',...tests],
      {cwd,env:{...process.env,WEEKLY_UI:'',CURTAIN_OFFLINE_TEST:'1'},windowsHide:true,timeout:240000});
    let output='';
    for (const pipe of [child.stdout,child.stderr]) pipe.on('data',b=>{output+=b.toString();});
    child.on('error',reject);
    child.on('close',code=>resolve({code,output}));
  });
  const field=name=>Number(new RegExp('^# '+name+' (\\d+)','m').exec(log.output)?.[1]??0);
  const result={version,at:new Date().toISOString(),total:field('tests'),passed:log.code===0 && field('pass')>0 && field('fail')===0,
    pass:field('pass'),failed:field('fail'),skipped:field('skipped'),tests,report:path.basename(dir)};
  await fs.writeFile(path.join(dir,'regression.log'),log.output,'utf8');
  await save(file,result);
  return result;
}
export async function verifyLinks(root,file) {
  const $=load(await fs.readFile(file,'utf8'));
  const refs=$('a[href]').map((_,a)=>$(a).attr('href')).get();
  if(!refs.length)throw Error('綜合報告沒有明細連結。');
  for(const ref of refs){
    if(ref.startsWith('#')){
      if(!$('[id]').toArray().some(a=>$(a).attr('id')===ref.slice(1)))throw Error('無效的報告錨點。');
      continue;
    }
    const resolved=new URL(ref,pathToFileURL(file));
    if(resolved.protocol!=='file:')throw Error('綜合報告應連至本機憑證。');
    const dest=await fs.realpath(fileURLToPath(resolved));
    const rel=path.relative(await fs.realpath(root),dest);
    if(path.isAbsolute(rel)||rel.startsWith('..')||!(await fs.stat(dest)).isFile())throw Error('報告連結失效。');
  }
  return refs.length;
}
export async function layout(root,file,details=[]){
  const links=await verifyLinks(root,file);
  let browser;
  for(const channel of ['msedge','chrome']){
    try{browser=await chromium.launch({channel,headless:true});break;}catch{}
  }
  if(!browser)throw Error('找不到可用的 Edge 或 Chrome，報告版面未驗。');
  try{
    const widths=[];
    const tab=await browser.newPage();
    await tab.route(/^https?:/,route=>route.abort());
    for(const source of [file,...details])for(const width of [390,1440]){
      await tab.setViewportSize({width,height:900});
      await tab.goto(pathToFileURL(source).href);
      const measurement=await tab.evaluate(()=>{
        document.querySelectorAll('details').forEach(d=>{d.open=true;});
        const doc=document.documentElement;
        return {width:doc.clientWidth,content:doc.scrollWidth,hasTitle:!!document.querySelector('h1')};
      });
      widths.push({file:path.relative(root,source).split(path.sep).join('/'),...measurement});
      if(measurement.content>measurement.width+1||!measurement.hasTitle)throw Error(path.basename(source)+' 在 '+width+' px 溢出或缺少標題。');
    }
    return {links,widths,browser:browser.version()};
  } finally{await browser.close();}
}
