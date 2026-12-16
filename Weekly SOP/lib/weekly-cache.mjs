import {isoDate} from './weekly-gsc-data.mjs';

const availabilityNote=note=>/^(?:一般搜尋|生成式 AI)：/.test(note);
const differenceNote=({webEnd,aiEnd,end})=>
    `一般搜尋可證實已結算至 ${webEnd}，生成式 AI 可證實已結算至 ${aiEnd}。本批採用 ${end}（PT）。`;

export function settlement(data) {
    const {webEnd,aiEnd,end}=data??{};
    if(!isoDate(webEnd) || !isoDate(aiEnd) || end!==(webEnd<aiEnd?webEnd:aiEnd)) return null;
    const notes=Array.isArray(data.notes)?data.notes.filter(availabilityNote):[];
    return {webEnd,aiEnd,end,notes};
}

export function sameSettlement(snapshot,probe) {
    return !!snapshot && !!probe && snapshot.end===probe.end &&
        snapshot.webEnd===probe.webEnd && snapshot.aiEnd===probe.aiEnd;
}

// Dates from an earlier probe can be replaced only when the four workbooks
// already cover the proven common period. Keep all dataset and analysis notes.
export function withSettlement(data,probe) {
    if(data?.source!=='api' || !probe || data.end!==probe.end) return data;
    const outdated=new Set([
        differenceNote(data),
        `已結算至 ${data.end}（PT），尚未涵蓋上週日 ${data.lastSunday}。`,
        `尚未涵蓋上週日 ${data.lastSunday}（PT），本批只供觀察。`,
    ]);
    const notes=data.notes.filter(note=>!availabilityNote(note) && !outdated.has(note));
    const dates=probe.webEnd===probe.aiEnd?probe.notes:[...probe.notes,differenceNote(probe)];
    return {...data,webEnd:probe.webEnd,aiEnd:probe.aiEnd,notes:[...dates,...notes]};
}
