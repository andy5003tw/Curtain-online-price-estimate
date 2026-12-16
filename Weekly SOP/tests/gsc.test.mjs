import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import readXlsxFile, { readSheetNames } from 'read-excel-file/node';
import writeXlsxFile from 'write-excel-file/node';
import { analysisGaps, archive, collect, importReports, lastSundayFor, ptDate, repairAnalysis, taipeiDate } from '../lib/weekly-gsc.mjs';
import { connect, consentUrl, dpapi, probe, property } from '../lib/weekly-auth.mjs';
import { findDataset, reports, shiftDate, urlInProperty, webDiagnosticDimensions, windowFor } from '../lib/weekly-gsc-data.mjs';

// Model the GSC interface export sheets observed in the saved 12/01, 12/02 and 12/09 URL-prefix files.
async function writeManualReports(directory, end, { fixed = false, legacyAi = false, editChart = ({ rows }) => rows } = {}) {
  await fs.mkdir(directory, { recursive: true });
  const files = [];
  for (const { kind, days } of reports) {
    const { start } = windowFor(end, days);
    const web = kind === 'web';
    const legacy = !web && legacyAi;
    const metrics = legacy ? ['曝光'] : ['點擊', '曝光', '點閱率', ...(web ? ['排名'] : [])];
    const details = [
      ...(web ? [['查詢', '查詢']] : []), ['網頁', '網頁'], ['國家_地區', '國家/地區'], ['裝置', '裝置'],
      ...(web ? [['搜尋外觀', '搜尋外觀']] : []),
    ];
    const rows = Array.from({ length: days }, (_, index) =>
      [shiftDate(start, index), ...(legacy ? [10] : [1, 10, '10%', ...(web ? [5] : [])])]);
    const sheets = [
      { sheet: '圖表', data: [['日期', ...metrics], ...editChart({ kind, days, rows })] },
      ...details.map(([sheet, dimension]) => ({ sheet, data: [[dimension, ...metrics]] })),
      { sheet: '篩選器', data: [['篩選器', '值'], ['搜尋類型', '網頁 (文字型)'],
        ['日期', typeof fixed === 'function' ? fixed(start,end) : fixed ? `${start} 至 ${end}` : `前 ${days} 天`]] },
    ];
    const reportName = web ? 'Search' : 'Search-Generative-AI-Features';
    const file = path.join(directory, `https___online.hong-sen.com_-Performance-on-${reportName}-${end}_${days}day.xlsx`);
    await writeXlsxFile(sheets).toFile(file);
    files.push(file);
  }
  return files;
}

const root = fileURLToPath(new URL('../../', import.meta.url));
const tuesday = new Date('2026-12-15T09:00:00Z');
const wednesday = new Date('2026-12-16T09:00:00Z');
const digest = data => createHash('sha256').update(data).digest('hex');

function makeRow(keys, ai, clicks = 1, impressions = 8) {
  return { keys, clicks, impressions, ctr: impressions ? clicks / impressions : 0, ...(ai ? {} : { position: 8.1234567 }) };
}

function fakeGsc({ webEnd = '2026-12-13', aiEnd = '2026-12-13', noAi = false, metadata = true, override } = {}) {
  const calls = [];
  const query = async body => {
    calls.push(body);
    assert.equal(body.rowLimit, 25_000);
    assert.equal(body.type, 'web');
    assert.ok(['overall', 'generativeAi'].includes(body.scope));
    const ai = body.scope === 'generativeAi';
    if (ai) assert.ok(!body.dimensions.some(key => ['query', 'searchAppearance'].includes(key)));
    const other = await override?.(body, ai);
    if (other) return other;
    const last = ai ? aiEnd : webEnd;
    const days = [];
    const next = shiftDate(last, 1);
    const reportDate = body.dataState === 'all' ? body.endDate : last;
    for (let date = body.startDate; date <= body.endDate && date <= reportDate; date = shiftDate(date, 1)) {
      if (!ai || !noAi) days.push(date);
    }
    const [dimension] = body.dimensions;
    const officialGrouping = body.dimensions.includes('page') || dimension === 'searchAppearance' ? 'byPage' : 'byProperty';
    const rows = body.dimensions.join() === 'date' ? days.map(date => date <= last ? makeRow([date], ai) : makeRow([date], ai, 2, 8)) :
      !dimension && days.length ? [makeRow([], ai, days.length, days.length * 8)] : [];
    return { responseAggregationType: officialGrouping, rows,
      ...(metadata && body.dataState === 'all' && next <= body.endDate ? { metadata: { first_incomplete_date: next } } : {}),
    };
  };
  return { query, calls };
}

async function tempRoot(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'CurtainOnline-gsc-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true, maxRetries: 3 }));
  return directory;
}

test('calculates PT close in both time zones and uses the Taipei week for the Sunday indicator', () => {
  assert.equal(ptDate(new Date('2026-12-14T07:59:59Z')), '2026-12-13');
  assert.equal(ptDate(new Date('2026-12-14T08:00:00Z')), '2026-12-14');
  assert.equal(ptDate(new Date('2026-07-20T06:59:59Z')), '2026-07-19');
  assert.equal(ptDate(new Date('2026-07-20T07:00:00Z')), '2026-07-20');
  assert.equal(taipeiDate(new Date('2026-12-15T16:00:00Z')), '2026-12-16');
  assert.equal(lastSundayFor(wednesday), '2026-12-13');
});

test('collects four final windows, previous windows and actual Taiwan mobile filters on Tuesday', async () => {
  const { query, calls } = fakeGsc({ webEnd: '2026-12-14' });
  const updates = [];
  const result = await collect({ query, clock: tuesday, progress: message => updates.push(message) });
  assert.equal(result.ready, true);
  assert.equal(result.end, '2026-12-13');
  assert.equal(result.webEnd, '2026-12-14');
  assert.equal(result.aiEnd, '2026-12-13');
  assert.equal(result.coversLastSunday, true);
  assert.equal(updates.length > 2, true);
  const current = findDataset(result.datasets, { kind: 'ai', days: 28, dimensions: ['date'] });
  const prior = findDataset(result.datasets, { kind: 'web', days: 28, prior: true, scope: 'mobileTW', dimensions: [] });
  assert.equal(current.start, '2026-11-16');
  assert.equal(current.end, '2026-12-13');
  for (const days of [7,28]) for (const dimensions of [[], ['date'], ['page']]) {
    const previous = findDataset(result.datasets, { kind: 'ai', days, prior:true, dimensions });
    assert.equal(previous.end, shiftDate(result.end, -days));
    assert.equal(previous.start, shiftDate(result.end, 1-2*days));
    assert.equal(previous.status, 'complete');
    if (dimensions[0] === 'date') assert.equal(previous.rows.length, days);
  }
  assert.equal(result.analysisReady,true);
  assert.equal(prior.start, '2026-10-19');
  assert.equal(prior.end, '2026-11-15');
  assert.equal(calls.filter(call => call.dataState === 'all').length, 2);
  assert.ok(calls.some(call => call.dimensionFilterGroups?.[0]?.filters?.some(filter => filter.expression === 'MOBILE') &&
    call.dimensionFilterGroups[0].filters.some(filter => filter.expression === 'twn')));
  const targetDevices = findDataset(result.datasets, { kind: 'web', days: 28, scope: 'targetTaiwan', dimensions: ['query', 'device'] });
  assert.equal(targetDevices.status, 'complete');
  assert.ok(calls.some(call => call.dimensions.join(',') === 'query,device' && call.dimensionFilterGroups[0].filters.some(
    filter => filter.dimension === 'query' && filter.operator === 'includingRegex' && new RegExp(filter.expression).test('窗簾') &&
      !new RegExp(filter.expression).test('客製窗簾'))));
  assert.equal(new Set(calls.map(call => JSON.stringify(call))).size, calls.length);
});

test('keeps the lowercase GSC spelling for the S 型窗簾 query returned by the target filter', async () => {
  const {query}=fakeGsc({override:body=>{
    if(body.dimensions.join(',')==='query' && body.dimensionFilterGroups?.some(g=>g.filters.some(f=>f.operator==='includingRegex')))
      return {responseAggregationType:'byProperty',rows:[makeRow(['s型窗簾'],false)]};
  }});
  const result=await collect({query,clock:tuesday});
  assert.deepEqual(analysisGaps(result),[]);
  assert.ok(result.datasets.some(d=>d.queryFilter && d.rows[0]?.keys[0]==='s型窗簾'));
});

test('repairs a failed supplementary request independently of the four verified workbooks',async()=>{
  const failed=fakeGsc({override(body,ai) {
    if(ai && body.dimensions.join()==='page' && body.endDate==='2026-11-15') throw Object.assign(Error(),{status:429});
  }});
  const data=await collect({query:failed.query,clock:tuesday,sleep:async()=>{}});
  assert.equal(data.ready,true);
  assert.equal(data.analysisReady,false);
  assert.match(data.notes.join(' '),/HTTP 429.*已重試 3 次/);
  assert.equal(analysisGaps(data).length,1);
  const retry=fakeGsc();
  const fixed=await repairAnalysis({data,query:retry.query});
  assert.equal(retry.calls.length,1);
  assert.equal(fixed.analysisReady,true);
  assert.doesNotMatch(fixed.notes.join(' '),/HTTP 429/);
  assert.equal(data.analysisReady,false);
  const legacy={...fixed,datasets:fixed.datasets.filter(d=>d.kind!=='ai'||!d.prior)};
  const fill=fakeGsc();
  const upgraded=await repairAnalysis({data:legacy,query:fill.query});
  assert.equal(fill.calls.length,6);
  assert.ok(fill.calls.every(b=>b.scope==='generativeAi' && b.dataState==='final'));
  assert.deepEqual(upgraded.datasets,fixed.datasets);
});

test('retains both windows of five global Web diagnostic cuts and repairs a failed cut without replacing workbooks',async t=>{
  const failed=fakeGsc({override(body){
    if (body.scope==='overall' && !body.dimensionFilterGroups && body.startDate==='2026-11-16' &&
        body.dimensions.join()==='date,device,query') throw Object.assign(Error(),{status:403});
  }});
  const data=await collect({query:failed.query,clock:tuesday});
  assert.equal(data.ready,true);
  assert.equal(data.analysisReady,false);
  const gap={kind:'web',days:28,scope:'world',dimensions:['date','device','query']};
  assert.equal(analysisGaps(data).length,1);
  assert.deepEqual(analysisGaps(data)[0].dimensions,gap.dimensions);
  for (const days of [7,28]) for (const dimensions of webDiagnosticDimensions) {
    const dataset=findDataset(data.datasets,{kind:'web',days,dimensions});
    assert.deepEqual([dataset.start,dataset.end], [windowFor(data.end,days).start,data.end]);
    assert.equal(dataset.status,days===28 && dimensions.join()===gap.dimensions.join()?'partial':'complete');
  }
  const root=await tempRoot(t);
  assert.equal((await archive({root,runId:'47fa0a54',clock:tuesday,data})).length,4);
  const retry=fakeGsc({override(body){
    if(body.dimensions.join()==='date,device,query') {
      return {rows:[makeRow([body.startDate,'MOBILE','窗簾'],false)]};
    }
  }});
  const repaired=await repairAnalysis({data,query:retry.query});
  assert.equal(retry.calls.length,1);
  assert.equal(repaired.analysisReady,true);
  assert.deepEqual(findDataset(repaired.datasets,gap).rows[0].keys,['2026-11-16','MOBILE','窗簾']);
});

test('resumes matching complete datasets after a window failure and rejects cross-property, old and forced resumes',async()=>{
  const fails=fakeGsc({override(body){
    if (body.scope==='generativeAi' && body.startDate==='2026-11-16' &&
        body.dimensions.join()==='device') throw Object.assign(Error(),{status:403});
  }});
  const partial=await collect({query:fails.query,clock:tuesday});
  assert.equal(partial.ready,false);
  const retry=fakeGsc();
  const data=await collect({query:retry.query,clock:tuesday,resume:partial});
  assert.equal(data.ready,true);
  assert.equal(data.analysisReady,true);
  assert.equal(retry.calls.length,5);
  assert.deepEqual(retry.calls.at(-1).dimensions,['device']);
  const fresh=fakeGsc();
  await collect({query:fresh.query,clock:tuesday});
  const invalid=[
    {resume:{...partial,end:'2026-12-12'}},
    {resume:{...partial,property:'https://www.hong-sen.com/'}},
    {resume:{...partial,source:'official-xlsx'}},
    {resume:partial,force:true},
  ];
  for (const args of invalid) {
    const rejected=fakeGsc();
    const result=await collect({...args,query:rejected.query,clock:tuesday});
    assert.equal(result.ready,true);
    assert.deepEqual(rejected.calls,fresh.calls);
  }
});

test('AI previous week must agree with the overlapping 28-day window',async()=>{
  const {query}=fakeGsc({override(body,ai) {
    if(!ai || body.endDate!=='2026-12-06')return;
    if(body.dimensions.join()==='date') return {rows:Array.from({length:7},(_,i)=>makeRow([shiftDate(body.startDate,i)],true,2,8))};
    if(!body.dimensions.length) return {rows:[makeRow([],true,14,56)]};
  }});
  const data=await collect({query,clock:tuesday});
  assert.equal(data.ready,true);
  assert.equal(data.analysisReady,false);
  assert.match(data.notes.join(' '),/前期.*重疊/);
  assert.equal(analysisGaps(data).length,2);
});

test('real client retry budget preserves HTTP 429 and does not multiply retries',async()=>{
  let attempts=0;
  const client=await connect({},async url=>{
    if(url.endsWith('/sites'))return Response.json({siteEntry:[{siteUrl:property,permissionLevel:'siteOwner'}]});
    attempts++;
    return new Response(null,{status:429});
  },'fake',async()=>{});
  const data=await collect({query:client.query,clock:tuesday,sleep:()=>assert.fail('second retry loop')});
  assert.equal(attempts,16); // four availability probes, four requests each
  assert.equal(data.ready,false);
  assert.match(data.notes.join(' '),/HTTP 429.*已重試 3 次/);
});

test('tests the exact URL-prefix permission, checks both API scopes, and refreshes after a rejected token', async () => {
  const foreign = [{ siteUrl: 'sc-domain:hong-sen.com', permissionLevel: 'siteOwner' },
    { siteUrl: 'https://www.hong-sen.com/', permissionLevel: 'siteOwner' }];
  await assert.rejects(connect({}, async () => Response.json({ siteEntry: foreign }), 'expired'), /此帳號無法讀取/);

  const queries = [];
  let refreshes = 0;
  const client = await connect({}, async (url, init) => {
    if (url.endsWith('/token')) {
      refreshes += 1;
      return Response.json({ access_token: 'updated' });
    }
    if (init.headers.Authorization !== 'Bearer updated') return new Response(null, { status: 401 });
    if (url.endsWith('/sites')) return Response.json({ siteEntry: [{ siteUrl: property, permissionLevel: 'siteRestrictedUser' }] });
    assert.ok(url.endsWith(`/sites/${encodeURIComponent(property)}/searchAnalytics/query`));
    queries.push(JSON.parse(init.body));
    return Response.json({ rows: [] });
  }, 'expired');
  await probe(client);
  assert.equal(refreshes, 1);
  assert.deepEqual(queries.map(query => [query.type, query.scope]), [['web', 'overall'], ['web', 'generativeAi']]);
  await assert.rejects(connect({}, async url => {
    assert.ok(url.endsWith('/token'));
    return new Response(null, { status: 400 });
  }), /重新連線 GSC/);
});

test('consent uses read-only scope, PKCE and account selection without including a client secret', () => {
  const verifier = 'verifier-for-test';
  const consent = new URL(consentUrl({ client_id: 'test-client', client_secret: 'test-secret' }, 'http://127.0.0.1:63222/', 'test-state', verifier));
  assert.equal(consent.searchParams.get('scope'), 'https://www.googleapis.com/auth/webmasters.readonly');
  assert.equal(consent.searchParams.get('code_challenge'), createHash('sha256').update(verifier).digest('base64url'));
  assert.equal(consent.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(consent.searchParams.get('state'), 'test-state');
  assert.match(consent.searchParams.get('prompt'), /select_account/);
  assert.doesNotMatch(consent.href, /test-secret/);
});

test('round-trips synthetic data through Windows user DPAPI', { skip: process.platform !== 'win32' }, () => {
  const bytes = Buffer.from('Windows 本機驗證資料');
  const ciphertext = dpapi(bytes);
  assert.notDeepEqual(ciphertext, bytes);
  assert.deepEqual(dpapi(ciphertext, true), bytes);
});

test('retains a rolling report when Wednesday has no Sunday final and refreshes after settlement', async () => {
  const { query } = fakeGsc({ aiEnd: '2026-12-12' });
  const early = await collect({ query, clock: wednesday });
  assert.equal(early.ready, true);
  assert.equal(early.coversLastSunday, false);
  assert.equal(early.end, '2026-12-12');
  assert.match(early.notes.join('\n'), /尚未涵蓋上週日/);
  const later = await collect({ query: fakeGsc({ aiEnd: '2026-12-14', webEnd: '2026-12-14' }).query,
    clock: new Date('2026-12-17T09:00:00Z'), previousEnd: early.end });
  assert.equal(later.end, '2026-12-14');
  assert.equal(later.coversLastSunday, true);
  const prior = findDataset(later.datasets, { kind: 'web', days: 7, prior: true, dimensions: [] });
  assert.equal(prior.start, '2026-12-01');
  assert.equal(prior.end, '2026-12-07');
});

test('reuses a previously verified settlement date and supports an explicit refresh', async () => {
  const shared = fakeGsc();
  const unchanged = await collect({ query: shared.query, clock: tuesday, previousEnd: '2026-12-13' });
  assert.equal(unchanged.unchanged, true);
  assert.equal(shared.calls.length, 4);
  const refreshed = await collect({ query: shared.query, clock: tuesday, previousEnd: '2026-12-13', force: true });
  assert.equal(refreshed.ready, true);
  assert.ok(refreshed.datasets.length);
});

test('uses completeness metadata and the global cross-check to resolve AI dates with no exposure', async () => {
  const mock = fakeGsc({ noAi: true });
  const result = await collect({ query: mock.query, clock: tuesday });
  assert.equal(result.ready, true);
  const total = findDataset(result.datasets, { kind: 'ai', days: 7, dimensions: [] });
  assert.deepEqual(total.rows, [{ keys: [], clicks: 0, impressions: 0, ctr: null, position: null }]);
  const daily = findDataset(result.datasets, { kind: 'ai', days: 7, dimensions: ['date'] });
  assert.equal(daily.rows.length, 7);
  assert.equal(daily.rows.at(-1).keys[0], '2026-12-13');
  assert.match(result.notes.join('\n'), /近期無曝光/);
  assert.ok(mock.calls.some(body => body.scope === 'generativeAi' && body.startDate === '2026-12-01' && !body.dimensions.length));
  const uncertain = fakeGsc({ noAi: true, metadata: false });
  const pending = await collect({ query: uncertain.query, clock: tuesday });
  assert.equal(pending.ready, false);
  assert.equal(pending.aiEnd, null);
  assert.ok(uncertain.calls.some(body => body.scope === 'generativeAi' && !body.dimensions.length));
  assert.match(pending.notes.join('\n'), /須再核對/);
});

test('backs off on rate limits and transient errors while distinguishing permission failures', async () => {
  const delays = [];
  let failures = 0;
  const mock = fakeGsc({ override(body, ai) {
    if (ai || body.dataState !== 'final' || body.startDate !== '2026-12-01' || failures >= 3) return;
    failures += 1;
    if (failures === 1) throw Object.assign(new Error('rate limited'), { status: 429, retryAfter: 1_200 });
    if (failures === 2) throw Object.assign(new Error('gateway'), { status: 502 });
    throw Object.assign(new Error('connection reset'), { code: 'ECONNRESET' });
  } });
  const result = await collect({ query: mock.query, clock: tuesday, sleep: async delay => { delays.push(delay); } });
  assert.equal(result.ready, true);
  assert.deepEqual(delays, [1_200, 1_500, 3_000]);
  const forbidden = fakeGsc({ override(body, ai) {
    if (ai) throw Object.assign(new Error('secret-response'), { status: 403 });
  } });
  const denied = await collect({ query: forbidden.query, clock: tuesday, sleep: () => assert.fail('403 is not retried') });
  assert.equal(denied.ready, false);
  assert.match(denied.notes.join('\n'), /403.*權限/);
  assert.doesNotMatch(denied.notes.join('\n'), /secret-response/);
  assert.equal(forbidden.calls.filter(body => body.scope === 'generativeAi').length, 2);
  const timedOut = fakeGsc({ override(body, ai) {
    if (ai && body.dataState === 'final') throw Object.assign(new Error('network error'), { name: 'TimeoutError' });
  } });
  const unavailable = await collect({ query: timedOut.query, clock: tuesday, sleep: async () => {} });
  assert.equal(unavailable.ready, false);
  assert.match(unavailable.notes.join('\n'), /連線中斷或逾時/);
  assert.equal(timedOut.calls.filter(body => body.scope === 'generativeAi' && body.dataState === 'final').length, 4);
});

test('flags duplicates, aggregation mismatches, truncation and mismatched totals', async () => {
  const queryPage = body => body.scope === 'overall' && body.startDate === '2026-12-07' && body.endDate === '2026-12-13' &&
    !body.dimensionFilterGroups && body.dimensions.join(',') === 'query,page';
  const makePage = start => Array.from({ length: 25_000 }, (_, index) => makeRow([`query-${start + index}`, 'https://online.hong-sen.com/'], false));
  const duplicate = fakeGsc({ override(body) {
    if (queryPage(body)) return { rows: body.startRow ? [makeRow(['query-0', 'https://online.hong-sen.com/'], false)] : makePage(0) };
  } });
  const data = await collect({ query: duplicate.query, clock: tuesday });
  assert.equal(data.ready, false);
  assert.match(data.notes.join('\n'), /重複維度鍵/);
  assert.deepEqual(duplicate.calls.filter(queryPage).map(call => call.startRow), [0, 25_000]);
  const truncated = fakeGsc({ override(body) {
    if (queryPage(body)) return { rows: body.startRow < 50_000 ? makePage(body.startRow) : [] };
  } });
  const truncatedData = await collect({ query: truncated.query, clock: tuesday });
  assert.equal(truncatedData.ready, false);
  assert.match(truncatedData.notes.join('\n'), /50,000 列/);
  const mismatch = fakeGsc({ override(body, ai) {
    if (queryPage(body)) return { responseAggregationType: 'byProperty', rows: [] };
    if (ai && !body.dimensions.length && body.startDate === '2026-12-07') return { rows: [makeRow([], ai)] };
  } });
  const invalid = await collect({ query: mismatch.query, clock: tuesday });
  assert.equal(invalid.ready, false);
  assert.match(invalid.notes.join('\n'), /彙總方式與查詢不符/);
  assert.match(invalid.notes.join('\n'), /日列加總與 GSC 全站總計不符/);
});

test('archives four verified workbooks in Taipei execution date and publishes a final checksummed manifest', async t => {
  const directory = await tempRoot(t);
  const clock = new Date('2026-12-15T15:59:59Z');
  const data = await collect({ query: fakeGsc({ noAi: true }).query, clock });
  const files = await archive({ root: directory, runId: 'a83c12ef', clock, data });
  assert.deepEqual(files, ['Web-7', 'Web-28', 'AI-7', 'AI-28'].map(name => `GSC/2026-12-15/CurtainOnline-${name}day-a83c12ef.xlsx`));
  const manifest = JSON.parse(await fs.readFile(path.join(directory, 'Weekly SOP/state/archives/a83c12ef.json'), 'utf8'));
  assert.equal(manifest.executedAt, '2026-12-15T15:59:59.000Z');
  assert.equal(manifest.end, '2026-12-13');
  assert.equal(manifest.coversLastSunday, true);
  for (const [index, file] of files.entries()) {
    assert.equal(manifest.files[index].path, file);
    assert.equal(manifest.files[index].verified, true);
    assert.equal(manifest.files[index].sha256, digest(await fs.readFile(path.join(directory, file))));
  }
  assert.deepEqual(await readSheetNames(path.join(directory, files[0])),
    ['摘要', '日期', '查詢', '網頁', '國家地區', '裝置', '搜尋外觀', '查詢 × 網頁', '篩選器']);
  const apiBooks = files.map(file => path.join(directory, file));
  await assert.rejects(importReports({ files: apiBooks }), /工作簿摘要標示 API 來源/);
  const stripped = path.join(directory,'without-summary.xlsx');
  const apiSheets = [];
  for (const sheet of (await readSheetNames(apiBooks[0])).slice(1)) {
    apiSheets.push({sheet, data:await readXlsxFile(apiBooks[0], {sheet})});
  }
  await writeXlsxFile(apiSheets).toFile(stripped);
  await assert.rejects(importReports({files:[stripped,...apiBooks.slice(1)]}), /API 匯出的日期表/);
  const webSummary = new Map((await readXlsxFile(apiBooks[0], { sheet: '摘要' })).slice(1));
  assert.equal(webSummary.get('平均排名'), 8.1234567);
  assert.equal(webSummary.get('全站點閱率'), 0.125);
  const aiSummary = new Map((await readXlsxFile(apiBooks[2], { sheet: '摘要' })).slice(1));
  assert.equal(aiSummary.get('全站點閱率'), '—');
  const aiSheet = await readXlsxFile(path.join(directory, files[2]), { sheet: '日期' });
  assert.deepEqual(aiSheet[0], ['日期', '點擊', '曝光', '點閱率']);
  assert.deepEqual(aiSheet[1], ['2026-12-07', 0, 0, '—']);
  await assert.rejects(archive({ root: directory, runId: 'a83c12ef', clock, data }), { code: 'EEXIST' });
  await archive({ root: directory, runId: 'b83c12ef', clock, data });
  assert.equal((await fs.readdir(path.join(directory, 'GSC/2026-12-15'))).length, 8);
  const afterMidnight = new Date('2026-12-15T16:00:00Z');
  await assert.rejects(archive({ root: directory, runId: 'a83c12ef', clock: afterMidnight, data }), { code: 'EEXIST' });
  assert.deepEqual(await fs.readdir(path.join(directory, 'GSC/2026-12-16')), []);
  assert.equal((await fs.readdir(path.join(directory, 'GSC/2026-12-15'))).length, 8);
});

test('Windows exclusive Excel lock keeps originals intact on a second same-day archive', {skip:process.platform!=='win32'}, async t=>{
  const directory=await tempRoot(t);
  const data=await collect({query:fakeGsc().query,clock:tuesday});
  const write=runId=>archive({root:directory,runId,clock:tuesday,data});
  const first=await write('00000001'), locked=path.join(directory,first[0]);
  const before=digest(await fs.readFile(locked));
  const child=spawn('pwsh.exe',['-NoProfile','-NonInteractive','-Command',
    '$f=[IO.File]::Open($env:SOP_LOCK_TEST,"Open","Read","None");try{[Console]::WriteLine("locked");[void][Console]::ReadLine()}finally{$f.Dispose()}'],
    {windowsHide:true,env:{...process.env,SOP_LOCK_TEST:locked}});
  const closed=new Promise(resolve=>child.once('close',resolve));
  try{
    await new Promise((resolve,reject)=>{
      child.once('error',reject);
      child.once('exit',()=>reject(Error('lock failed')));
      child.stdout.once('data',data=>String(data).includes('locked')?resolve():reject(Error('lock failed')));
    });
    await assert.rejects(fs.readFile(locked));
    const second=await write('00000002');
    assert.equal(new Set([...first,...second]).size,8);
    assert.equal((await fs.readdir(path.dirname(locked))).length,8);
  }finally{child.stdin.end('\n');await closed;}
  assert.equal(digest(await fs.readFile(locked)),before);
});

test('publishes no workbooks when read-back identifies invalid report metrics', async t => {
  const directory = await tempRoot(t);
  const data = await collect({ query: fakeGsc().query, clock: tuesday });
  const total = findDataset(data.datasets, { kind: 'ai', days: 28, dimensions: [] });
  total.rows[0].ctr = 0.8;
  await assert.rejects(archive({ root: directory, runId: 'a83c12ef', clock: tuesday, data }), /點閱率與點擊、曝光不符/);
  assert.deepEqual(await fs.readdir(path.join(directory, 'GSC/2026-12-15')), []);
  assert.deepEqual(await fs.readdir(path.join(directory, 'Weekly SOP/state/archives')), []);
});

test('publishes no workbooks when individually valid reads disagree across overlapping dates', async t => {
  const directory = await tempRoot(t);
  const data = await collect({ query: fakeGsc().query, clock: tuesday });
  const day = findDataset(data.datasets, { kind: 'ai', days: 7, dimensions: ['date'] }).rows[0];
  const total = findDataset(data.datasets, { kind: 'ai', days: 7, dimensions: [] }).rows[0];
  for (const row of [day, total]) {
    row.clicks += 1;
    row.ctr = row.clicks / row.impressions;
  }
  await assert.rejects(archive({ root: directory, runId: 'a83c12ef', clock: tuesday, data }), /XLSX 讀回資料在重疊日期的指標不符/);
  assert.deepEqual(await fs.readdir(path.join(directory, 'GSC/2026-12-15')), []);
  assert.deepEqual(await fs.readdir(path.join(directory, 'Weekly SOP/state/archives')), []);
});

test('rolls back only links created by the current batch when a destination already exists', async t => {
  const directory = await tempRoot(t);
  const data = await collect({ query: fakeGsc().query, clock: tuesday });
  const date = path.join(directory, 'GSC/2026-12-15');
  const locked = 'CurtainOnline-AI-7day-a83c12ef.xlsx';
  const history = 'official-history.xlsx';
  await fs.mkdir(date, { recursive: true });
  await fs.writeFile(path.join(date, history), 'history');
  await fs.writeFile(path.join(date, locked), 'held by another process');
  await assert.rejects(archive({ root: directory, runId: 'a83c12ef', clock: tuesday, data }), { code: 'EEXIST' });
  assert.deepEqual((await fs.readdir(date)).sort(), [locked, history].sort());
  assert.equal(await fs.readFile(path.join(date, locked), 'utf8'), 'held by another process');
  assert.deepEqual(await fs.readdir(path.join(directory, 'Weekly SOP/state/archives')), []);
});

test('validates archive paths and keeps a concurrent same-batch archive intact', async t => {
  const directory = await tempRoot(t);
  const other = await tempRoot(t);
  const data = await collect({ query: fakeGsc().query, clock: tuesday });
  await assert.rejects(archive({ root: directory, runId: '../escape', clock: tuesday, data }), /批次碼/);
  await assert.rejects(archive({ root: directory, runId: 'a83c12ef', clock: tuesday,
    data: {...data, property:'https://www.hong-sen.com/'} }), /資源.*不符/);
  await fs.symlink(other, path.join(directory, 'GSC'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(archive({ root: directory, runId: 'a83c12ef', clock: tuesday, data }), /實體目錄/);
  assert.deepEqual(await fs.readdir(other), []);
  const fresh = await tempRoot(t);
  const results = await Promise.allSettled([1, 2].map(() => archive({ root: fresh, runId: 'a83c12ef', clock: tuesday, data })));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.find(result => result.status === 'rejected').reason.code, 'EEXIST');
  assert.equal((await fs.readdir(path.join(fresh, 'GSC/2026-12-15'))).length, 4);
});

test('reads legacy AI impressions without manufacturing clicks', async t => {
  const directory = await tempRoot(t);
  const files = await writeManualReports(directory, '2026-11-29', { legacyAi: true });
  const data = await importReports({ files, propertyConfirmed: true, finalConfirmed: true });
  assert.equal(data.ready, true);
  assert.equal(data.completeMetrics, false);
  const ai = findDataset(data.datasets, { kind: 'ai', days: 7, dimensions: [] });
  assert.equal(ai.rows[0].clicks, null);
  assert.equal(ai.rows[0].ctr, null);
  assert.equal(ai.rows[0].impressions, 70);
});

test('reads a Chinese custom date range across the year boundary',async t=>{
  const directory=await tempRoot(t);
  const date=value=>{
    const [year,month,day]=value.split('-');
    return `${year}年${Number(month)}月${Number(day)}日`;
  };
  const files=await writeManualReports(directory,'2027-01-03',{
    fixed:(start,end)=>`自訂期間：${date(start)} 至 ${date(end)}`,
    editChart:({rows})=>rows.map(([day,...metrics])=>[date(day),...metrics]),
  });
  const official=await importReports({files,propertyConfirmed:true,finalConfirmed:true});
  assert.equal(official.ready,true);
  assert.equal(official.completeMetrics,true);
  assert.equal(official.end,'2027-01-03');
});

test('checks the saved Curtain Online official reports when they are available locally',async t=>{
  const local=async date=>{
    const directory=path.join(root,'GSC',date);
    const entries=await fs.readdir(directory).catch(error=>{
      if(error.code==='ENOENT') return [];
      throw error;
    });
    return entries.filter(name=>/^https___online\.hong-sen\.com_.*\.xlsx$/.test(name))
      .map(name=>path.join(directory,name));
  };
  const [mismatched,incomplete,complete]=await Promise.all(['2026-12-01','2026-12-02','2026-12-09'].map(local));
  if(!mismatched.length || !incomplete.length || !complete.length) return t.skip('Official archives are stored outside Git.');
  const options={propertyConfirmed:true,finalConfirmed:true};
  await assert.rejects(importReports({files:mismatched,...options}),/PT 截止日不同.*2026-11-29.*2026-11-28.*只有曝光/);
  await assert.rejects(importReports({files:incomplete,...options}),/目前選取 3 份/);
  const official=await importReports({files:complete,...options});
  assert.equal(official.end,'2026-12-07');
  assert.equal(official.ready,true);
  assert.equal(official.completeMetrics,true);
  const baseline=[[87,4770],[350,19587],[38,1041],[137,3729]];
  reports.forEach(({kind,days},index)=>{
    const date=findDataset(official.datasets,{kind,days,dimensions:['date']});
    const total=findDataset(official.datasets,{kind,days,dimensions:[]}).rows[0];
    assert.equal(date.rows.length,days);
    assert.deepEqual([total.clicks,total.impressions],baseline[index]);
  });
});

test('retains URL parameters and rejects cross-site resources, rows and duplicate files', async t => {
  assert.equal(urlInProperty(`${property}prod/29?q=1`), true);
  for (const invalid of ['https://hong-sen.com/', 'http://online.hong-sen.com/', 'https://www.hong-sen.com/',
    'https://online.hong-sen.com.evil.example/', 'https://online.hong-sen.com@evil.example/', 'https://online.hong-sen.com:443/']) {
    assert.equal(urlInProperty(invalid), false);
  }
  const directory = await tempRoot(t);
  const files = await writeManualReports(directory, '2026-12-13');
  const options = { propertyConfirmed: true, finalConfirmed: true };
  await assert.rejects(importReports({ ...options, files: [files[0], files[0], ...files.slice(2)] }), /檔案內容重複/);
  const foreign = path.join(directory, path.basename(files[0]).replace('online.hong-sen.com', 'www.hong-sen.com'));
  await fs.copyFile(files[0], foreign);
  await assert.rejects(importReports({ ...options, files: [foreign, ...files.slice(1)] }), /標示的資源.*不符/);

  const sheets = [];
  for (const sheet of await readSheetNames(files[0])) sheets.push({ sheet, data: await readXlsxFile(files[0], { sheet }) });
  const pages = sheets.find(sheet => sheet.sheet === '網頁');
  pages.data.push(['https://www.hong-sen.com/', 1, 10, '10%', 5]);
  await writeXlsxFile(sheets).toFile(files[0]);
  await assert.rejects(importReports({ ...options, files }), /網頁或資料維度無效/);
  pages.data[1][0] = `${property}prod/29?q=1`;
  const filters = sheets.find(sheet => sheet.sheet === '篩選器');
  filters.data.push(['資源', 'sc-domain:hong-sen.com']);
  await writeXlsxFile(sheets).toFile(files[0]);
  await assert.rejects(importReports({ ...options, files }), /報表資源.*不符/);
});

test('derives dates from workbook content and rejects changed filters or conflicting dates', async t => {
  const directory = await tempRoot(t);
  const originals = await writeManualReports(path.join(directory, 'original'), '2026-11-29');
  const copies = [];
  for (let index = 0; index < originals.length; index += 1) {
    const target = path.join(directory, `report-2025-01-01-${index}-90day.xlsx`);
    await fs.copyFile(originals[index], target);
    copies.push(target);
  }
  const options = { files: copies, propertyConfirmed: true, finalConfirmed: true };
  const data = await importReports(options);
  assert.equal(data.ready, true);
  assert.equal(data.end, '2026-11-29');
  const sheets = [];
  for (const sheet of await readSheetNames(copies[0])) sheets.push({ sheet, data: await readXlsxFile(copies[0], { sheet }) });
  const filters = sheets.find(sheet => sheet.sheet === '篩選器');
  filters.data.push(['國家/地區', '台灣']);
  await writeXlsxFile(sheets).toFile(copies[0]);
  await assert.rejects(importReports(options), /全球及全部裝置/);
  filters.data.pop();
  filters.data.find(row => row[0] === '日期')[1] = '2000-01-01 至 2000-01-07';
  await writeXlsxFile(sheets).toFile(copies[0]);
  await assert.rejects(importReports(options), /日期篩選器與日列不符/);
});

test('fixed and relative manual dates flag missing first, middle and last rows for review', async t => {
  const directory = await tempRoot(t);
  const end = '2026-12-13';
  for (const fixed of [true, false]) for (const omit of [0, 16, 27]) {
    const files = await writeManualReports(path.join(directory, `${fixed}-${omit}`), end, {
      fixed,
      editChart: ({ kind, days, rows }) => kind === 'web' && days === 28 ? rows.filter((_, index) => index !== omit) : rows,
    });
    const result = await importReports({ files, propertyConfirmed: true, finalConfirmed: true });
    assert.equal(result.ready, false);
    assert.equal(result.end, end);
    const missing = shiftDate(end, omit - 27);
    const daily = findDataset(result.datasets, { kind: 'web', days: 28, dimensions: ['date'] });
    const total = findDataset(result.datasets, { kind: 'web', days: 28, dimensions: [] });
    assert.equal(daily.status, 'partial');
    assert.equal(daily.rows.length, 27);
    assert.ok(daily.rows.every(row => row.keys[0] !== missing));
    assert.equal(total.status, 'partial');
    assert.match(result.notes.join('\n'), new RegExp(`每日圖表缺少 ${missing}.*待核對`));
  }
});

test('manual overlap accepts an explicit zero day and rejects conflicting counts on the same day', async t => {
  const directory = await tempRoot(t);
  const end = '2026-12-13';
  const editChart = ({ kind, rows }) => {
    if (kind === 'web') rows[rows.length - 1] = [end, 0, 0, '0%', 0];
    return rows;
  };
  const options = { propertyConfirmed: true, finalConfirmed: true };
  const files = await writeManualReports(path.join(directory, 'zero'), end, { editChart });
  assert.equal((await importReports({ ...options, files })).ready, true);
  const conflicting = await writeManualReports(path.join(directory, 'conflict'), end, {
    editChart: chart => chart.days === 7 ? editChart(chart) : chart.rows,
  });
  await assert.rejects(importReports({ ...options, files: conflicting }), /重疊日期的指標不符/);
});

test('manual relative dates are provisional when none of the four charts is complete', async t => {
  const directory = await tempRoot(t);
  const files = await writeManualReports(directory, '2026-12-13', { editChart: ({ rows }) => rows.slice(0, -1) });
  const result = await importReports({ files, propertyConfirmed: true, finalConfirmed: true });
  assert.equal(result.end, '2026-12-12');
  assert.equal(result.ready, false);
  assert.match(result.notes[0], /PT 截止日待核對/);
});
