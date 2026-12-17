import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { taipeiDate, isoDate, shiftDate } from './weekly-gsc-data.mjs';

export const sop = 'Weekly SOP';
export const state = 'Weekly SOP/state';
export const id = () => randomBytes(4).toString('hex');
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const digest = obj => sha(JSON.stringify(obj));
export const relative = (root, file) => path.relative(root, file).split(path.sep).join('/');
export const historyDir = 'Weekly SOP/history/v2';
export const fixedId = value => {
  if (!/^[a-f0-9]{8}$/.test(value)) throw Error('無效的批次編號。');
  return value;
};
export const reportDir = run => 'Weekly SOP/reports/auto-' + fixedId(run);
export const read = async file => JSON.parse((await fs.readFile(file,'utf8')).replace(/^\uFEFF/,''));
export const optional = async (file, fallback=null) => {
  try { return await read(file); } catch(e) { if (e.code === 'ENOENT') return fallback; throw e; }
};
export async function atomic(file, text) {
  await fs.mkdir(path.dirname(file), {recursive:true});
  const temp = file+'.'+id()+'.tmp';
  await fs.writeFile(temp,text,{flag:'wx'});
  try { await fs.rename(temp,file); }
  catch(e){ await fs.unlink(temp).catch(()=>{}); throw e; }
}
export const save = (file, data) => atomic(file, JSON.stringify(data,null,2)+'\n');
export async function sealed(root, file, data) {
  await save(file,data);
  return {path:relative(root,file),sha256:sha(await fs.readFile(file))};
}
export async function inside(root, rel) {
  if (typeof rel!=='string' || !rel || path.isAbsolute(rel) || /[\\:\0]|(^|\/)\.\.?($|\/)/.test(rel)) throw Error('檔案位置超出專案範圍。');
  const base=await fs.realpath(root);
  const full=await fs.realpath(path.resolve(root,rel));
  const check=path.relative(base,full);
  if(!check || check.startsWith('..') || path.isAbsolute(check)) throw Error('檔案位置超出專案範圍。');
  return full;
}
export async function checkFile(root, ref) {
  const bytes = await fs.readFile(await inside(root,ref.path));
  if(sha(bytes)!==ref.sha256) throw Error('檔案已變動，請先核對原件。'+ref.path);
  return bytes;
}
export async function unseal(root,ref) {
  return JSON.parse((await checkFile(root,ref)).toString('utf8').replace(/^\uFEFF/,''));
}
export function cycle(clock, completed) {
  const day=taipeiDate(clock);
  const first='2026-12-23';
  if(day<first) return {day,mode:7,nextExtended:first};
  const periods=Math.floor((Date.parse(day)-Date.parse(first))/(28*86400000));
  const due=shiftDate(first,28*periods);
  const done=completed?.due===due && isoDate(completed.day);
  return {day,due,mode:done&&day!==completed.day?7:28,nextExtended:done?shiftDate(due,28):due};
}
export async function running(folder) {
  const lock=await optional(path.join(folder,'running.json'));
  if(!Number.isSafeInteger(lock?.pid)||lock.pid<1) return null;
  try{ process.kill(lock.pid,0); }catch(e){ if(e.code==='ESRCH')return null; throw e; }
  const progress=await optional(path.join(folder,'progress.json'));
  return progress?.runId===lock.runId?progress:lock;
}
export async function acquire(folder,info) {
  await fs.mkdir(folder,{recursive:true});
  const lock=path.join(folder,'running.json');
  const own=path.join(folder,'lock-'+fixedId(info.runId)+'.tmp');
  await fs.writeFile(own,JSON.stringify(info),{flag:'wx'});
  try {
    try { await fs.link(own,lock); }
    catch(e) {
      if(e.code!=='EEXIST') throw e;
      const old=await read(lock);
      if(await running(folder)) throw Error('已有本站巡檢正在執行，請等候完成。');
      // Keep an abandoned lock by its original id. An exclusive recovery link
      // prevents two simultaneous restarts from claiming the same run.
      const recovered=path.join(folder,'interrupted-'+fixedId(old.runId)+'.json');
      await fs.link(lock,recovered);
      if((await read(lock)).runId!==old.runId) throw Error('另一個工作已接續。');
      await fs.unlink(lock);
      await fs.link(own,lock);
    }
  } finally { await fs.unlink(own); }
  return async()=>{ if((await optional(lock))?.runId===info.runId)await fs.unlink(lock); };
}
export function message(e) {
  const msg=String(e?.message||e);
  if(/access_token|refresh_token|client_secret|bearer\s|code_verifier|authorization:|oauth2\.googleapis\.com/i.test(msg))
    return 'Google 授權檢查未完成，請透過設定與維護重新連線。';
  return msg.replaceAll(/[\r\n]+/g,' ').slice(0,420);
}
