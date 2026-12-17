import { setTimeout as wait } from 'node:timers/promises';
import registry from '../config/target-registry.json' with { type: 'json' };
import {
  consistentDailyOverlap, dimensionsByKind, findDataset, isoDate, labels, lastSundayFor, property, ptDate, reports, sameCounts, shiftDate,
  totalFromDates, urlInProperty, webDiagnosticDimensions, windowFor,
} from './weekly-gsc-data.mjs';

export { archive, importReports } from './weekly-gsc-xlsx.mjs';
export { lastSundayFor, property, ptDate, taipeiDate } from './weekly-gsc-data.mjs';

const rowLimit = 25_000;
const truncationThreshold = 50_000;
const earliestAiDate = '2026-05-18';
const targetQueries = new Set([
  ...registry.targets.filter(target => target.status === 'active').flatMap(target => [target.primaryKeyword, ...target.variants]),
  ...registry.monitorOnlyAssets.flatMap(asset => asset.monitoringTerms),
].filter(Boolean));
const foldedTargetQueries = new Set([...targetQueries].map(query => query.toLowerCase()));
const targetExpression = `^(?:${[...targetQueries].map(query => query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`;
const taiwan = { dimension: 'country', operator: 'equals', expression: 'twn' };
const importantQuery = { dimension: 'query', operator: 'includingRegex', expression: targetExpression };
const scopes = {
  world: [],
  taiwan: [taiwan],
  mobileTW: [taiwan, { dimension: 'device', operator: 'equals', expression: 'MOBILE' }],
  targetWorld: [importantQuery],
  targetTaiwan: [taiwan, importantQuery],
};

class QueryError extends Error {}

function httpStatus(error) {
  return Number(error?.status ?? error?.statusCode ?? error?.response?.status ?? error?.code);
}

function isTransient(error) {
  const status = httpStatus(error);
  return status === 429 || (status >= 500 && status <= 599) || error?.retryable === true ||
    ['AbortError', 'TimeoutError'].includes(error?.name) ||
    ['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EAI_AGAIN', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT']
      .includes(error?.code ?? error?.cause?.code) || (error instanceof TypeError && error.message === 'fetch failed');
}

function queryMessage(error) {
  if (error instanceof QueryError) return error.message;
  const status = httpStatus(error);
  if (status === 401) return 'GSC 授權失效。請在「設定與維護」重新連線 GSC。';
  if (status === 403) return 'GSC 回傳 HTTP 403，請確認本站網址前置字元資源的讀取權限、API 啟用及使用額度。';
  const retry = error?.attempts > 1 ? `，已重試 ${error.attempts - 1} 次` : '';
  if (status === 429) return `GSC 暫時限流（HTTP 429）${retry}，請稍後重新抓取。`;
  if (Number.isInteger(status) && status >= 400 && status <= 599) return `GSC 查詢失敗（HTTP ${status}）${retry}。`;
  return isTransient(error) ? 'GSC 連線中斷或逾時，請稍後重新抓取。' : 'GSC 查詢失敗，請檢查連線與授權。';
}

function cachedQuery(query, sleep) {
  const cache = new Map();
  return body => {
    const key = JSON.stringify(body);
    if (!cache.has(key)) cache.set(key, requestWithRetry(query, body, sleep));
    return cache.get(key);
  };
}

async function requestWithRetry(query, body, sleep) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const result = await query(body);
      if (!result || typeof result !== 'object' || Array.isArray(result)) throw new QueryError('GSC 回應格式無效。');
      if (result.error) throw Object.assign(new Error(), { status: result.error.code });
      return result;
    } catch (error) {
      // A connected client already has its own retry budget. Never multiply the two.
      if (error?.retryExhausted || !isTransient(error)) throw error;
      if (attempt === 3) throw Object.assign(new Error(), {status:httpStatus(error), attempts:4, retryable:true});
      await sleep(Math.min(30_000, Math.max(750 * 2 ** attempt, Number(error.retryAfter) || 0)));
    }
  }
}

function makeRequest({ kind, scope, dimensions, start, end }, state) {
  const byPage = dimensions.includes('page');
  const appearance = dimensions.includes('searchAppearance');
  const filters = scopes[scope];
  return {
    startDate: start,
    endDate: end,
    type: 'web',
    scope: kind === 'ai' ? 'generativeAi' : 'overall',
    dataState: state,
    dimensions,
    aggregationType: byPage || appearance ? 'auto' : 'byProperty',
    ...(filters.length ? { dimensionFilterGroups: [{ groupType: 'and', filters }] } : {}),
    rowLimit,
  };
}

function checkAggregation(body, response) {
  const actual = response.responseAggregationType;
  if (actual === 'auto' && body.aggregationType === 'auto' && (response.rows == null || response.rows.length === 0)) return;
  const expected = body.dimensions.includes('page') ? ['byPage'] : body.aggregationType === 'auto'
    ? ['byProperty', 'byPage'] : [body.aggregationType];
  if (actual !== undefined && !expected.includes(actual)) throw new QueryError('GSC 回傳的彙總方式與查詢不符。');
}

function checkKey(dimension, key, task) {
  if (typeof key !== 'string' || !key.trim()) return false;
  if (dimension === 'date') return Boolean(isoDate(key)) && key >= task.start && key <= task.end;
  if (dimension === 'page') return urlInProperty(key);
  // Search Console's regex filter is case insensitive, including PVC/pvc.
  if (dimension === 'query' && task.queryFilter) return foldedTargetQueries.has(key.toLowerCase());
  if (dimension === 'country') return /^[a-z]{3}$/i.test(key) && (task.scope === 'world' || key.toLowerCase() === 'twn');
  if (dimension === 'device') return ['DESKTOP', 'MOBILE', 'TABLET'].includes(key) && (task.scope !== 'mobileTW' || key === 'MOBILE');
  return true;
}

function normalizeRow(row, task) {
  if (!row || typeof row !== 'object') throw new QueryError('GSC 回傳的資料列格式無效。');
  const keys = row.keys ?? [];
  if (!Array.isArray(keys) || keys.length !== task.dimensions.length || !keys.every((key, i) => checkKey(task.dimensions[i], key, task))) {
    throw new QueryError('GSC 回傳的維度、日期或篩選範圍與查詢不符。');
  }
  const { clicks, impressions, ctr, position } = row;
  if (![clicks, impressions].every(value => Number.isSafeInteger(value) && value >= 0) || clicks > impressions) {
    throw new QueryError('GSC 回傳的點擊或曝光格式無效。');
  }
  const ratio = impressions ? clicks / impressions : 0;
  if (!Number.isFinite(ctr) || ctr < 0 || ctr > 1 || Math.abs(ctr - ratio) > 0.000001) {
    throw new QueryError('GSC 回傳的點閱率與點擊、曝光不符。');
  }
  if (task.kind === 'web' && impressions && (!Number.isFinite(position) || position < 1)) {
    throw new QueryError('GSC 回傳的一般搜尋平均排名格式無效。');
  }
  return { keys, clicks, impressions, ctr: impressions ? ratio : null, position: task.kind === 'web' && impressions ? position : null };
}

async function queryDataset(query, task, state = 'final') {
  const body = makeRequest(task, state);
  const rows = [];
  const keys = new Set();
  let incomplete = null;
  try {
    for (let startRow = 0; ; startRow += rowLimit) {
      const response = await query({ ...body, startRow });
      checkAggregation(body, response);
      const batch = response.rows === undefined ? [] : response.rows;
      if (!Array.isArray(batch) || batch.length > rowLimit) throw new QueryError('GSC 回傳的分頁列格式無效。');
      const first = response.metadata?.first_incomplete_date ?? response.metadata?.firstIncompleteDate;
      if (first !== undefined) {
        if (state !== 'all' || !isoDate(first) || first < task.start || first > task.end || (incomplete && first !== incomplete)) {
          throw new QueryError('GSC 回傳的資料完整性日期與查詢不符。');
        }
        incomplete = first;
      }
      for (const item of batch) {
        const row = normalizeRow(item, task);
        const key = JSON.stringify(row.keys.map((key, index) => task.dimensions[index] === 'country' ? key.toLowerCase() : key));
        if (keys.has(key)) throw new QueryError('GSC 分頁回傳重複維度鍵，無法確認資料齊全。');
        keys.add(key);
        rows.push(row);
      }
      if (rows.length >= truncationThreshold && (batch.length < rowLimit || startRow >= truncationThreshold)) {
        throw new QueryError('GSC 細項達 50,000 列，可能受資料上限截斷。');
      }
      if (batch.length < rowLimit) break;
    }
  } catch (error) {
    return { dataset: { ...task, rows, status: 'partial' }, note: queryMessage(error), incomplete: null };
  }
  return { dataset: { ...task, rows, status: 'complete' }, note: null, incomplete };
}

function latestDate(rows) {
  return rows.map(row => row.keys[0]).sort().at(-1) ?? null;
}

function datesAgree(finalRows, allRows, through) {
  const significant = rows => rows.filter(row => row.keys[0] <= through && (row.clicks || row.impressions));
  const dates = new Map(significant(finalRows).map(row => [row.keys[0], row]));
  const all = significant(allRows);
  return all.length === dates.size && all.every(row => dates.has(row.keys[0]) && sameCounts(row, dates.get(row.keys[0])));
}

async function availability(query, kind, today) {
  const task = { kind, scope: 'world', dimensions: ['date'], start: shiftDate(today, -14), end: today };
  const [final, all] = await Promise.all([queryDataset(query, task), queryDataset(query, task, 'all')]);
  const notes = [final.note, all.note].filter(Boolean);
  if (final.note || all.note) return { end: null, notes };
  const latest = latestDate(final.dataset.rows);
  const bound = all.incomplete ? shiftDate(all.incomplete, -1) : null;
  if ((latest && latest >= today) || (bound && latest && latest > bound) ||
      ((bound || latest) && !datesAgree(final.dataset.rows, all.dataset.rows, bound ?? latest))) {
    return { end: null, notes: [...notes, '已結算日期與完整性回應互相矛盾，請重新抓取。'] };
  }
  const end = bound && bound >= task.start ? bound : latest;
  if (!latest || (bound && bound !== latest)) {
    const total = await queryDataset(query, { ...task, end: end ?? today, dimensions: [] });
    const actual = total.dataset.rows[0] ?? totalFromDates([]);
    if (total.note || !sameCounts(totalFromDates(final.dataset.rows), actual)) {
      return { end: null, notes: [...notes, total.note || '全站總計與已結算日列不符，無法核對日期缺列。'] };
    }
    if (end && !actual.impressions) notes.push('完整性日期及已結算全站總計均已核對，近期無曝光。');
  }
  if (!end) return { end: null, notes: [...notes, '日列及全站總計均無資料，近期沒有可證實的已結算日期。零曝光或仍待結算須再核對。'] };
  if (!bound && kind === 'ai') notes.push('缺少完整性日期。暫採可由已結算日列證實的截止日，後續缺列仍待核對。');
  return { end, notes };
}

function datasetTasks(end) {
  const supplementary = [[], ['date'], ['query'], ['page'], ['query', 'page']];
  return reports.flatMap(({ kind, days }) => {
    const current = dimensionsByKind[kind].map(dimensions => ({ ...windowFor(end, days), kind, scope: 'world', dimensions }));
    if (kind === 'ai') return current.concat([[], ['date'], ['page']].map(dimensions =>
      ({ ...windowFor(end, days, true), kind, scope: 'world', dimensions })));
    const regional = ['world', 'taiwan', 'mobileTW'].flatMap(scope =>
      (scope === 'world' ? [true] : [false, true]).flatMap(prior => supplementary.map(dimensions =>
        ({ ...windowFor(end, days, prior), kind, scope, dimensions }))));
    const targeted = !targetQueries.size ? [] : ['targetWorld', 'targetTaiwan'].flatMap(scope =>
      [false, true].flatMap(prior => [['query'], ['query', 'device'], ['query', 'page']].map(dimensions =>
        ({ ...windowFor(end, days, prior), kind, scope, dimensions, queryFilter: targetExpression }))));
    const diagnostics = webDiagnosticDimensions.slice(1).map(dimensions =>
      ({ ...windowFor(end, days), kind, scope: 'world', dimensions }));
    return current.concat(regional, targeted, diagnostics);
  });
}

function matchingDataset(datasets, task) {
  const existing = findDataset(datasets, task);
  return existing?.status === 'complete' && existing.start === task.start && existing.end === task.end &&
    existing.queryFilter === task.queryFilter && Array.isArray(existing.rows) ? existing : null;
}

async function collectDatasets(query, tasks, progress, resume = []) {
  let index = 0;
  let finished = 0;
  const output = Array(tasks.length);
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (index < tasks.length) {
      const current = index++;
      const task = tasks[current];
      const retained = matchingDataset(resume, task);
      if (retained) output[current] = { dataset: structuredClone(retained), note: null };
      else if (task.kind === 'ai' && task.start < earliestAiDate) {
        output[current] = { dataset: { ...task, rows: [], status: 'unavailable' }, note: '早於可用的生成式 AI 歷史，無法比較。' };
      } else output[current] = await queryDataset(query, task);
      finished += 1;
      if (finished % 5 === 0 || finished === tasks.length) progress(`下載 GSC 已結算資料 ${finished}/${tasks.length}`);
    }
  }));
  return output;
}

function crossCheck(datasets, notes) {
  for (const total of datasets.filter(dataset => dataset.dimensions.length === 0)) {
    const daily = findDataset(datasets, { ...total, dimensions: ['date'] });
    if (total.status !== 'complete' || daily.status !== 'complete') continue;
    const fromDates = totalFromDates(daily.rows);
    const official = total.rows[0] ?? totalFromDates([]);
    if (!sameCounts(fromDates, official)) {
      total.status = daily.status = 'partial';
      notes.push(`${describe(total)}的日列加總與 GSC 全站總計不符。`);
      continue;
    }
    total.rows = [{ ...fromDates, position: official.position }];
    const dateRows = new Map(daily.rows.map(row => [row.keys[0], row]));
    daily.rows = Array.from({ length: daily.days }, (_, index) => {
      const date = shiftDate(daily.start, index);
      return dateRows.get(date) ?? { ...totalFromDates([]), keys: [date] };
    });
    if (!official.impressions && total.scope === 'world' && !total.prior) notes.push(`${describe(total)}已確認無曝光。`);
  }
  for (const short of datasets.filter(data => !data.prior && data.days === 7 && isDaily(data))) {
    const long = findDataset(datasets, { ...short, days: 28 });
    if (short.status !== 'complete' || long.status !== 'complete' || consistentDailyOverlap(short, long)) continue;
    for (const daily of [short, long]) {
      daily.status = 'partial';
      findDataset(datasets, { ...daily, dimensions: [] }).status = 'partial';
    }
    notes.push(`${labels[short.kind]} ${short.scope} 的 7 天及 28 天日列在重疊日期的指標不符。`);
  }
  // The preceding week is entirely inside the current 28 days. A disagreement
  // makes that comparison unreliable without changing the verified workbooks.
  for (const short of datasets.filter(d => d.prior && d.days === 7 && isDaily(d))) {
    const long = findDataset(datasets, { ...short, prior: false, days: 28 });
    if (short.status !== 'complete' || long.status !== 'complete' || consistentDailyOverlap(short, long)) continue;
    short.status = 'partial';
    findDataset(datasets, { ...short, dimensions: [] }).status = 'partial';
    notes.push(`${describe(short)}與本期 28 天重疊的每日資料不符。`);
  }
}

function describe({ kind, scope, days, prior, dimensions }) {
  const place = { world: '全球', taiwan: '台灣', mobileTW: '台灣手機', targetWorld: '全球重點查詢', targetTaiwan: '台灣重點查詢' }[scope];
  return `${labels[kind]} ${days} 天${prior ? '前期' : ''} ${place} ${dimensions.join(' × ') || '總計'}`;
}

const isDaily = task => task.dimensions.length === 1 && task.dimensions[0] === 'date';
const supplementary = task => task.prior || task.scope !== 'world' ||
  (task.dimensions.length > 1 && task.dimensions[0] === 'date');
export function analysisGaps(data) {
  if (data?.source !== 'api' || !data.ready) return [];
  return datasetTasks(data.end).filter(task => supplementary(task) && !matchingDataset(data.datasets, task));
}

// Only re-query failed or missing analysis dimensions, including pre-upgrade
// batches. The four current global datasets and their Excel files stay intact.
export async function repairAnalysis({data, query, progress = () => {}, sleep = wait}) {
  const gaps = analysisGaps(data);
  if (!gaps.length || !query) return { ...data, analysisReady: gaps.length === 0 };
  progress(`補查 ${gaps.length} 組前期與地區資料`);
  const updates = await collectDatasets(cachedQuery(query, sleep), gaps, progress);
  const retained = data.notes.filter(note => !data.analysisNotes?.includes(note));
  const replacements = updates.map(item => item.dataset);
  const datasets = datasetTasks(data.end).map(task =>
    findDataset(replacements, task) ?? structuredClone(findDataset(data.datasets, task)));
  const analysisNotes = updates.filter(update => update.note).map(({dataset, note}) => `${describe(dataset)}：${note}`);
  crossCheck(datasets, analysisNotes);
  if (datasets.some(d => !supplementary(d) && d.status !== 'complete')) throw Error('本期四檔資料有差異，請重新抓取。');
  return { ...data, datasets, notes: [...new Set([...retained, ...analysisNotes])], analysisNotes,
    analysisReady: datasets.every(d => d.status === 'complete') };
}

export async function collect({ query, clock = new Date(), progress = () => {}, previousEnd, force = false, sleep = wait, resume }) {
  if (!(clock instanceof Date) || !Number.isFinite(clock.valueOf())) throw new Error('GSC 執行時間無效。');
  if (typeof query !== 'function') throw new Error('GSC 查詢函式無效。');
  const today = ptDate(clock);
  const lastSunday = lastSundayFor(clock);
  const fetchPage = cachedQuery(query, sleep);
  progress('查核一般搜尋及生成式 AI 的已結算日期');
  // Keep the four availability requests within the same request budget as the downloads.
  const web = await availability(fetchPage, 'web', today);
  const ai = await availability(fetchPage, 'ai', today);
  const webEnd = web.end;
  const aiEnd = ai.end;
  const end = webEnd && aiEnd ? [webEnd, aiEnd].sort()[0] : null;
  const notes = [...web.notes.map(note => `一般搜尋：${note}`), ...ai.notes.map(note => `生成式 AI：${note}`)];
  const coversLastSunday = Boolean(end && end >= lastSunday);
  const base = { source: 'api', property, searchType: 'web', dataState: 'final', end, webEnd, aiEnd, lastSunday, coversLastSunday, notes };
  if (!end) return { ...base, ready: false, datasets: [] };
  if (webEnd !== aiEnd) notes.push(`一般搜尋可證實已結算至 ${webEnd}，生成式 AI 可證實已結算至 ${aiEnd}。本批採用 ${end}（PT）。`);
  if (!coversLastSunday) notes.push(`已結算至 ${end}（PT），尚未涵蓋上週日 ${lastSunday}。`);
  if (shiftDate(end, -27) < earliestAiDate) {
    notes.push('生成式 AI 尚無可用的完整 28 天歷史。');
    return { ...base, ready: false, datasets: [] };
  }
  if (!force && end === previousEnd) return { ...base, unchanged: true, ready: true, datasets: [] };
  const saved = !force && resume?.source === base.source && resume.property === property &&
    resume.searchType === base.searchType && resume.dataState === base.dataState && resume.end === end &&
    Array.isArray(resume.datasets) ? resume.datasets : [];
  const collected = await collectDatasets(fetchPage, datasetTasks(end), progress, saved);
  const datasets = collected.map(({ dataset }) => dataset);
  const analysisNotes = [];
  for (const { dataset, note } of collected) {
    if (note) (supplementary(dataset) ? analysisNotes : notes).push(`${describe(dataset)}：${note}`);
  }
  const checks = [];
  crossCheck(datasets, checks);
  const ready = datasets.filter(data => !supplementary(data)).every(data => data.status === 'complete');
  (ready ? analysisNotes : notes).push(...checks);
  notes.push(...analysisNotes);
  notes.push('維度細項受 Google 隱私與列數限制；一般搜尋含生成式 AI，兩者不得加總。');
  return { ...base, ready, datasets, analysisNotes, analysisReady: datasets.every(d => d.status === 'complete') };
}
