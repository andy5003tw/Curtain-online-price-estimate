import path from 'node:path';
export const h = value => String(value??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const pct = n => Number.isFinite(n)?(n*100).toFixed(2)+'%':'—';
export const fmt = n => Number.isFinite(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:2}):'—';
export const tw = time => time?new Intl.DateTimeFormat('zh-TW',{dateStyle:'short',timeStyle:'medium',hourCycle:'h23',timeZone:'Asia/Taipei'}).format(new Date(time)):'—';
export const badge = (value,status='')=>`<span class="badge ${h(status)}">${h(value)}</span>`;
export function link(dir,file,text){
  return `<a href="${h(path.relative(dir,file).split(path.sep).map(encodeURIComponent).join('/'))}">${h(text)}</a>`;
}
export const list=items=>items?.length?'<ul>'+items.map(t=>'<li>'+h(t)+'</li>').join('')+'</ul>':'';
export function table(headers,rows,empty='目前沒有資料'){
  if(!rows.length)return '<p>'+h(empty)+'</p>';
  return '<div class="scroll"><table><thead><tr>'+headers.map(x=>'<th>'+h(x)+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
export const card=(title,value,sub='')=>`<div class="card"><span>${h(title)}</span><b>${h(value)}</b><small>${h(sub)}</small></div>`;
export function page(title,caption,body,nav=''){
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
<title>${h(title)}｜Curtain Online</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f6f5;color:#203c43;font:16px/1.65 "Microsoft JhengHei UI","Microsoft JhengHei",sans-serif;overflow-wrap:anywhere}
main{max-width:1130px;margin:auto;padding:24px}header{background:#123b42;color:white;border-radius:18px;padding:26px 32px}
header small{color:#abdfd0;letter-spacing:.13em;font:bold 12px Arial}header p{margin:0;color:#daefed}
h1{font-size:30px;line-height:1.35;margin:.4em 0}h2{font-size:21px;margin:0 0 12px}h3{font-size:17px}
p{margin:.55em 0}nav{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}a{color:#006861;text-underline-offset:3px}nav a{border-radius:8px;background:#fff;border:1px solid #bdd5d3;padding:.45em .85em;text-decoration:none;font-weight:bold}nav a:hover{background:#d4ebe8}
section,article{background:white;border:1px solid #dbe6e4;border-radius:14px;padding:20px 24px;margin:14px 0}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;margin:14px 0}
.card{background:white;padding:15px;border:1px solid #dbe6e4;border-radius:12px;min-width:0}
.card b{display:block;font-size:23px;color:#075c55;font-variant-numeric:tabular-nums}
.card span,small,footer{font-size:14px;color:#4d686c}
.scroll{max-width:100%;overflow:auto}table{width:100%;border-collapse:collapse;text-align:left;font-size:14px;font-variant-numeric:tabular-nums}
td,th{padding:.58em .75em;border-bottom:1px solid #e3eae8;vertical-align:top}th{background:#eff5f3;white-space:nowrap}td{min-width:5em}td:first-child{min-width:7.5em}tbody tr:hover{background:#f5fbfa}
.badge{display:inline-block;white-space:nowrap;padding:.12em .6em;font-size:.9em;font-weight:bold;background:#e5f4ef;color:#0a6851;border-radius:6px}
.warning{background:#fff3d4;color:#875609}.error{background:#fce8e5;color:#a32f23}
summary{cursor:pointer;font-weight:bold;padding:6px 0}details+details{border-top:1px solid #e0ebe9}ul{padding-left:1.5em}li{margin:.25em 0}
@media(max-width:640px){main{padding:10px}header,section,article{padding:16px}h1{font-size:24px}h2{font-size:19px}.cards{grid-template-columns:repeat(2,minmax(0,1fr))}.card{padding:12px}.card b{font-size:19px}nav a{font-size:14px}}
</style></head><body><main><header><small>CURTAIN ONLINE　 /　 WEEKLY SOP 2.0</small><h1>${h(title)}</h1><p>${h(caption)}</p></header>
<nav>${nav}</nav>${body}<footer>宏森窗簾線上估價　·　online.hong-sen.com　·　本機報告，請勿公開上傳</footer></main></body></html>`;
}
