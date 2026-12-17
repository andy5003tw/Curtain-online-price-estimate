import {isoDate, labels, property, reports, sameCounts, shiftDate, totalFromDates, windowFor} from './weekly-gsc-data.mjs';
import {digest} from './curtain-store.mjs';
function validFileHashes(hashes) {
    return Array.isArray(hashes) && hashes.length===reports.length && new Set(hashes).size===reports.length &&
        [...hashes].every(hash=>typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash));
}

function reconcilePeriod(data,{kind,days,start,end},dates) {
    const datasets=data.datasets.filter(item=>item.kind===kind&&item.days===days&&item.scope==='world'&&item.prior===false);
    const find=dimension=>{
        const matches=datasets.filter(item=>item.dimensions.join()===dimension);
        const [match]=matches;
        if(matches.length!==1 || match.start!==start || match.end!==end || match.status!=='complete') {
            throw Error(`${labels[kind]} ${days} 天的日期或總計表期間、狀態不一致。`);
        }
        return match.rows;
    };
    const rows=find('date');
    const byDate=new Map(rows.map(row=>[row.keys[0],row]));
    const count=value=>Number.isSafeInteger(value)&&value>=0;
    const legacyAi=data.source==='official-xlsx'&&kind==='ai';
    if(rows.length!==days || dates.some(date=>!byDate.has(date)) || rows.some(row=>row.keys.length!==1 ||
        !count(row.impressions) || !(legacyAi&&row.clicks===null || count(row.clicks)&&row.clicks<=row.impressions))) {
        throw Error(`${labels[kind]} ${days} 天的日列有缺漏、重複日期或無效指標。`);
    }
    const {clicks,impressions,ctr}=totalFromDates(rows);
    const total={clicks,impressions,ctr};
    const declared=find('');
    if(declared.length!==1 || !sameCounts(declared[0],total)) {
        throw Error(`${labels[kind]} ${days} 天的總計與日列不一致。`);
    }
    return {byDate,total};
}

export function reconcile(api,official,{apiFileHashes}={}) {
    if(api?.source!=='api' || official?.source!=='official-xlsx') throw Error('對帳需分別使用 API 歸檔及 GSC 介面人工匯出檔。');
    if(!validFileHashes(apiFileHashes) || !validFileHashes(official.fileHashes)) throw Error('對帳需驗證兩組各四份來源檔案的 SHA-256。');
    if(official.fileHashes.some(hash=>apiFileHashes.includes(hash))) throw Error('人工報表的 SHA-256 與 API 歸檔相同。');
    if(!api.ready || !official.ready || !isoDate(api.end) || api.end!==official.end || official.property!==property ||
        official.searchType!=='web' || official.dataState!=='final') {
        throw Error('對帳需同一主站資源、截止日及已確認的完整四檔。');
    }
    const result=reports.map(({kind,days})=>{
        const {start,end}=windowFor(api.end,days);
        const dates=Array.from({length:days},(_,i)=>shiftDate(start,i));
        const period={kind,days,start,end};
        const left=reconcilePeriod(api,period,dates),right=reconcilePeriod(official,period,dates);
        const missingClicks=dates.filter(date=>right.byDate.get(date).clicks===null);
        const mismatch=dates.filter(date=>{
            const a=left.byDate.get(date),b=right.byDate.get(date);
            return a.impressions!==b.impressions || (b.clicks!==null && a.clicks!==b.clicks);
        });
        const status=mismatch.length?'mismatch':missingClicks.length?'incomplete':'passed';
        const daily=dates.map(date=>({date,api:left.byDate.get(date),official:right.byDate.get(date),
            status:mismatch.includes(date)?'mismatch':missingClicks.includes(date)?'incomplete':'passed'}));
        return {...period,api:left.total,official:right.total,mismatch,missingClicks,daily,status,passed:status==='passed'};
    });
    const status=result.some(row=>row.status==='mismatch')?'mismatch':result.some(row=>!row.passed)?'incomplete':'passed';
    return {status,passed:status==='passed',apiFileHashes,officialFileHashes:official.fileHashes,result};
}

// Recheck the exact historical dates, independently of the latest rolling report.
// No synthetic XLSX or artificial GSC downloads are created for this operation.
export async function compareHistorical(official,query,progress=()=>{}) {
    if(!official.ready || official.property!==property)throw Error('請先確認四份官方檔案的資源及日期。');
    const datasets=[], apiFileHashes=[];
    for (const {kind,days} of reports){
        const range=windowFor(official.end,days);
        const body={startDate:range.start,endDate:range.end,type:'web',
            scope:kind==='web'?'overall':'generativeAi',dataState:'final',aggregationType:'byProperty'};
        progress('核對 '+kind+' '+days+' 天 '+range.start+' ～ '+range.end);
        const pair=[];
        for (const dimensions of [[],['date']]) {
            const response=await query({...body,dimensions,rowLimit:25000});
            const dataset={...range,kind,dimensions,scope:'world',status:'complete',rows:response.rows||[]};
            pair.push(dataset);
            datasets.push(dataset);
        }
        apiFileHashes.push(digest(pair));
    }
    const api={source:'api',ready:true,end:official.end,datasets};
    const checked=reconcile(api,official,{apiFileHashes});
    delete checked.apiFileHashes;
    return {...checked,source:'API final query',property,apiDatasetHashes:apiFileHashes,datasets};
}
