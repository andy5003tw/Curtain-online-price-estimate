import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import readXlsxFile, { readSheetNames } from 'read-excel-file/node';
import writeXlsxFile from 'write-excel-file/node';
import {
  consistentDailyOverlap, dimensionsByKind, findDataset, isoDate, labels, property, reports, sameCounts, shiftDate, taipeiDate, totalFromDates,
  urlInProperty, windowFor,
} from './weekly-gsc-data.mjs';

const titles = {
  date: '日期', query: '查詢', page: '網頁', country: '國家地區', device: '裝置', searchAppearance: '搜尋外觀',
  'query,page': '查詢 × 網頁', clicks: '點擊', impressions: '曝光', ctr: '點閱率', position: '平均排名',
};
const columns = {
  date: ['日期', 'date'], query: ['查詢', '熱門查詢項目', '熱門查詢', 'query', 'queries', 'top queries'],
  page: ['網頁', '熱門網頁', '頁面', '網址', 'page', 'pages', 'top pages', 'url'],
  country: ['國家地區', '國家/地區', '國家', 'country', 'countries'], device: ['裝置', 'device', 'devices'],
  searchAppearance: ['搜尋外觀', '搜尋結果呈現方式', 'search appearance'], clicks: ['點擊', '點擊次數', 'clicks'],
  impressions: ['曝光', '曝光次數', 'impressions'], ctr: ['點閱率', '點擊率', 'ctr'],
  position: ['平均排名', '排名', 'position', 'average position'],
};
const dimensionOrder = ['date', 'query', 'page', 'country', 'device', 'searchAppearance'];
const metricOrder = ['clicks', 'impressions', 'ctr', 'position'];
const searchType = '網頁 (文字型)';
const apiSource = 'GSC Search Analytics API';
const summaryNames = ['摘要', 'summary'];
const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
const officialPrefixLabel = property.replace(/[/:]/g, '_');

const clean = value => typeof value === 'string' ? value.normalize('NFKC').trim().toLowerCase() : '';
const identify = value => Object.keys(columns).find(key => columns[key].includes(clean(value)));

function worksheet(sheet, header, rows) {
  return {
    sheet,
    data: [header.map(value => ({ value, fontWeight: 'bold' })), ...rows],
    columns: header.map(value => ({ width: value === titles.page ? 66 : value === '數值' || value === '值' ? 42 : 20 })),
  };
}

function percent(value) {
  return value == null ? '—' : { value, format: '0.00%' };
}

function workbook({ kind, days }, data, runId) {
  const metrics = kind === 'web' ? metricOrder : metricOrder.slice(0, -1);
  const period = windowFor(data.end, days);
  const find = dimensions => {
    const matches = data.datasets.filter(item => item.kind === kind && item.scope === 'world' && item.days === days &&
      item.prior === false && item.dimensions.join(',') === dimensions.join(','));
    if (matches.length !== 1 || matches[0].status !== 'complete' || matches[0].start !== period.start || matches[0].end !== period.end) {
      throw new Error(`${labels[kind]} ${days} 天的 ${dimensions.join(' × ') || '總計'}尚未完整驗證。`);
    }
    return matches[0].rows;
  };
  const total = find([]);
  const daily = find(['date']);
  if (total.length !== 1 || daily.length !== days || !sameCounts(total[0], totalFromDates(daily)) ||
      daily.some((row, index) => row.keys[0] !== shiftDate(period.start, index))) {
    throw new Error(`${labels[kind]} ${days} 天的日期或總計尚未完整驗證。`);
  }
  const periodText = `${period.start} 至 ${period.end}`;
  const summary = [
    ['來源', apiSource], ['資源', property], ['批次', runId], ['報表', labels[kind]], ['期間（PT）', periodText],
    ['資料範圍', kind === 'web' ? 'overall' : 'generativeAi'], ['國家/地區', '全球'], ['裝置', '全部裝置'],
    ['全站點擊', total[0].clicks], ['全站曝光', total[0].impressions], ['全站點閱率', percent(total[0].ctr)],
  ];
  if (kind === 'web') summary.push(['平均排名', total[0].position ?? '—']);
  const tables = dimensionsByKind[kind].filter(dimensions => dimensions.length).map(dimensions =>
    worksheet(titles[dimensions.join(',')], [...dimensions, ...metrics].map(key => titles[key]),
      find(dimensions).map(row => [...row.keys, ...metrics.map(key => key === 'ctr' ? percent(row[key]) : row[key] ?? '—')])));
  return [worksheet('摘要', ['項目', '數值'], summary), ...tables, worksheet('篩選器', ['篩選器', '值'], [
    ['資源', property], ['搜尋類型', searchType], ['資料範圍', kind === 'web' ? 'overall' : 'generativeAi'],
    ['日期', periodText], ['國家/地區', '全球'], ['裝置', '全部裝置'], ['資料狀態', 'final'],
  ])];
}

async function workbookBytes(file) {
  const maxSize = 25 * 1024 * 1024;
  const info = await fs.lstat(file);
  if (!info.isFile() || info.size > maxSize) throw new Error('僅可讀取 25 MB 以內的一般 Excel 檔案。');
  const bytes = await fs.readFile(file);
  if (bytes.length > maxSize) throw new Error('僅可讀取 25 MB 以內的一般 Excel 檔案。');
  return bytes;
}

async function readWorkbook(bytes) {
  const sheets = await readSheetNames(bytes);
  if (!sheets.length || new Set(sheets).size !== sheets.length || sheets.length > 24) throw new Error('工作表數量或名稱無效。');
  const tables = new Map();
  for (const sheet of sheets) tables.set(sheet, await readXlsxFile(bytes, { sheet }));
  return tables;
}

function expectedTable(worksheet) {
  return worksheet.data.map(row => row.map(cell => cell && typeof cell === 'object' ? cell.value : cell));
}

async function verifyWorkbook(file, worksheets, report, end) {
  const bytes = await workbookBytes(file);
  const tables = await readWorkbook(bytes);
  if (!isDeepStrictEqual([...tables.keys()], worksheets.map(sheet => sheet.sheet))) throw new Error('XLSX 工作表讀回不符。');
  for (const sheet of worksheets) {
    if (!isDeepStrictEqual(tables.get(sheet.sheet), expectedTable(sheet))) throw new Error(`XLSX「${sheet.sheet}」讀回內容不符。`);
  }
  const readBack = parseWorkbook(inspectWorkbook(tables), { own: true });
  if (readBack.kind !== report.kind || readBack.days !== report.days || readBack.end !== end || !readBack.validProperty ||
      !readBack.validFinal || !readBack.complete) throw new Error('XLSX 讀回報表期間或篩選條件不符。');
  return { sha256: sha256(bytes), daily: findDataset(readBack.datasets, { ...report, dimensions: ['date'] }) };
}

async function safeDirectory(parent, child) {
  const directory = path.join(parent, child);
  try {
    await fs.mkdir(directory);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  const stat = await fs.lstat(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink() || path.relative(directory, await fs.realpath(directory))) {
    throw new Error(`封存目標「${child}」不是專案內的實體目錄。`);
  }
  return directory;
}

const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');
const relativePath = (root, file) => path.relative(root, file).split(path.sep).join('/');

export async function archive({ root = projectRoot, runId, clock = new Date(), data, onVerified = () => {} }) {
  if (typeof runId !== 'string' || !/^[a-f0-9]{8}$/.test(runId)) throw new Error('GSC 批次碼須為八位小寫十六進位字元。');
  if (!(clock instanceof Date) || !Number.isFinite(clock.valueOf())) throw new Error('GSC 執行時間無效。');
  if (!data?.ready || data.source !== 'api' || data.unchanged || !isoDate(data.end) || !Array.isArray(data.datasets)) {
    throw new Error('四份 GSC API 資料尚未完整驗證。');
  }
  if ((data.property !== undefined && data.property !== property) ||
      (data.searchType !== undefined && data.searchType !== 'web') ||
      (data.dataState !== undefined && data.dataState !== 'final')) {
    throw new Error('四檔的資源、搜尋類型或結算狀態與本站 GSC 歸檔規格不符。');
  }
  const files = reports.map(report => ({ ...report,
    name: `CurtainOnline-${report.kind === 'web' ? 'Web' : 'AI'}-${report.days}day-${runId}.xlsx`, sheets: workbook(report, data, runId),
  }));
  const project = await fs.realpath(path.resolve(root));
  const date = taipeiDate(clock);
  const directory = await safeDirectory(await safeDirectory(project, 'GSC'), date);
  const sop = await safeDirectory(project, 'Weekly SOP');
  const state = await safeDirectory(sop, 'state');
  const archives = await safeDirectory(state, 'archives');
  const stage = await fs.mkdtemp(path.join(directory, '.writing-'));
  const published = [];
  try {
    for (const file of files) {
      const staged = path.join(stage, file.name);
      await writeXlsxFile(file.sheets).toFile(staged);
      const { sha256, daily } = await verifyWorkbook(staged, file.sheets, file, data.end);
      Object.assign(file, { sha256, daily });
      onVerified(file.kind,file.days);
    }
    for (const kind of Object.keys(labels)) {
      const [short, long] = files.filter(file => file.kind === kind);
      if (!consistentDailyOverlap(short.daily, long.daily)) {
        throw new Error(`${labels[kind]}的 XLSX 讀回資料在重疊日期的指標不符。`);
      }
    }
    const paths = files.map(file => relativePath(project, path.join(directory, file.name)));
    const manifest = {
      runId, source: 'api', property, searchType: 'web', dataState: 'final', executedAt: clock.toISOString(), taipeiDate: date,
      end: data.end, webEnd: data.webEnd, aiEnd: data.aiEnd, lastSunday: data.lastSunday, coversLastSunday: data.coversLastSunday,
      files: files.map(({ kind, days, sha256 }, index) => ({
        kind, days, start: windowFor(data.end, days).start, end: data.end, path: paths[index], sha256, verified: true,
      })),
    };
    const completion = path.join(stage, 'completion.json');
    await fs.writeFile(completion, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
    for (const file of files) {
      const destination = path.join(directory, file.name);
      await fs.link(path.join(stage, file.name), destination);
      published.push(destination);
    }
    await fs.link(completion, path.join(archives, runId + '.json'));
    return paths;
  } catch (error) {
    const failed = (await Promise.allSettled(published.map(file => fs.unlink(file)))).filter(result => result.status === 'rejected');
    if (failed.length) throw new Error('GSC 封存失敗，本批部分未完成檔案無法清理。', { cause: error });
    throw error;
  } finally {
    await fs.rm(stage, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  }
}

function keyValueTable(rows, expectedHeader) {
  if (!rows?.length || !expectedHeader.includes(clean(rows[0][0])) || rows[0].length !== 2) {
    throw new Error('篩選器或摘要的標題列無效。');
  }
  const values = new Map();
  for (const row of rows.slice(1)) {
    const key = clean(row[0]);
    if (!key || values.has(key) || row.length !== 2 || row[1] == null) throw new Error('篩選器或摘要有重複或缺漏欄位。');
    values.set(key, row[1]);
  }
  return values;
}

function filterInfo(tables) {
  const filterSheets = [...tables].filter(([sheet]) => ['篩選器', 'filters'].includes(clean(sheet)));
  if (filterSheets.length !== 1) throw new Error('需要一張唯一的篩選器工作表。');
  const fields = keyValueTable(filterSheets[0][1], ['篩選器', 'filter', 'filters']);
  const aliases = {
    '搜尋類型': 'type', 'search type': 'type', '日期': 'date', 'date': 'date', '資源': 'property', 'property': 'property',
    '國家/地區': 'country', '國家': 'country', 'country': 'country', '裝置': 'device', 'device': 'device',
    '資料範圍': 'scope', 'scope': 'scope', '資料狀態': 'state', 'data state': 'state',
  };
  const filters = new Map();
  for (const [key, value] of fields) {
    const id = aliases[key];
    if (!id || filters.has(id)) throw new Error(`篩選器含未支援或重複的「${key}」。`);
    filters.set(id, clean(value));
  }
  if (![clean(searchType), 'web', 'web (text)', 'web (text-based)'].includes(filters.get('type'))) {
    throw new Error('搜尋類型須為網頁文字。');
  }
  if (!filters.has('date') || !filters.get('date')) throw new Error('篩選器缺少日期。');
  if ((filters.has('country') && !['全球', '所有國家/地區', 'all countries', 'worldwide'].includes(filters.get('country'))) ||
      (filters.has('device') && !['全部裝置', '所有裝置', 'all devices'].includes(filters.get('device')))) {
    throw new Error('報表須包含全球及全部裝置。');
  }
  if (filters.has('property') && filters.get('property') !== property) {
    throw new Error(`報表資源與 ${property} 不符。`);
  }
  if (filters.has('state') && filters.get('state') !== 'final') throw new Error('報表含尚未結算資料。');
  if (filters.has('scope') && !['overall', 'generativeai'].includes(filters.get('scope'))) throw new Error('資料範圍無法辨認。');
  return filters;
}

function asDate(value) {
  const date = value instanceof Date && Number.isFinite(value.valueOf()) ? value.toISOString().slice(0, 10) : value;
  const normalized = typeof date === 'string' ? clean(date).replace(/[年/月]/g, '-').replace(/日$/, '') : date;
  const parts = typeof normalized === 'string' ? /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(normalized) : null;
  return parts && isoDate(`${parts[1]}-${parts[2].padStart(2, '0')}-${parts[3].padStart(2, '0')}`);
}

function metricsFromRow(values, kind) {
  const numeric = (value, allowPercent = false) => {
    if (value == null || value === '—') return null;
    if (typeof value === 'number') return value;
    if (typeof value !== 'string' || !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?%?$/.test(value.trim())) return NaN;
    const normalized = value.trim().replaceAll(',', '');
    return normalized.endsWith('%') ? (allowPercent ? Number(normalized.slice(0, -1)) / 100 : NaN) : Number(normalized);
  };
  const clicks = numeric(values.clicks);
  const impressions = numeric(values.impressions);
  const ctr = numeric(values.ctr, true);
  const position = numeric(values.position);
  if (!Number.isSafeInteger(impressions) || impressions < 0 || (clicks !== null && (!Number.isSafeInteger(clicks) || clicks < 0 || clicks > impressions)) ||
      (kind === 'web' && clicks === null)) throw new Error('點擊或曝光數值無效。');
  const ratio = impressions && clicks !== null ? clicks / impressions : null;
  if ((ctr !== null && (!Number.isFinite(ctr) || ctr < 0 || ctr > 1 || clicks === null || Math.abs(ctr - (ratio ?? 0)) > 0.000050001)) ||
      (impressions && clicks !== null && ctr === null)) throw new Error('點閱率與點擊、曝光不符。');
  if ((kind === 'ai' && position !== null) || (kind === 'web' && impressions && (!Number.isFinite(position) || position < 1))) {
    throw new Error('平均排名與報表類型不符或缺漏。');
  }
  if (!impressions && position !== null && position !== 0) throw new Error('零曝光列不可有平均排名。');
  return { clicks, impressions, ctr: ratio, position: kind === 'web' && impressions ? position : null };
}

function tableList(tables) {
  const result = new Map();
  for (const [sheet, rows] of tables) {
    if ([...summaryNames, '篩選器', 'filters'].includes(clean(sheet))) continue;
    const headers = rows[0]?.map(identify) ?? [];
    if (!headers.length || headers.includes(undefined) || new Set(headers).size !== headers.length || !headers.includes('impressions')) {
      throw new Error(`工作表「${sheet}」有無法辨認、重複或缺漏的欄位。`);
    }
    const dimensions = dimensionOrder.filter(dimension => headers.includes(dimension));
    const id = dimensions.join(',');
    if (!Object.hasOwn(titles, id) || result.has(id)) throw new Error(`工作表「${sheet}」的維度無法辨認或重複。`);
    result.set(id, { headers, dimensions, rows: rows.slice(1) });
  }
  return result;
}

function datasetRows(table, kind) {
  const seen = new Set();
  return table.rows.map(row => {
    if (row.length !== table.headers.length) throw new Error('資料列欄位數與標題不符。');
    const values = Object.fromEntries(table.headers.map((key, index) => [key, row[index]]));
    const keys = table.dimensions.map(dimension => dimension === 'date' ? asDate(values[dimension]) : values[dimension]);
    if (keys.some((key, index) => typeof key !== 'string' || !key.trim() ||
        (table.dimensions[index] === 'page' && !urlInProperty(key)))) throw new Error('日期、網頁或資料維度無效。');
    const id = JSON.stringify(keys);
    if (seen.has(id)) throw new Error('報表含重複資料鍵。');
    seen.add(id);
    return { keys, ...metricsFromRow(values, kind) };
  });
}

function readPeriod(rows, filter) {
  const dates = rows.map(row => row.keys[0]);
  const relative = /^(?:(?:前|過去|最近)\s*(7|28)\s*天|(?:last|past)\s+(7|28)\s+days)$/.exec(filter);
  if (relative) {
    const days = Number(relative[1] ?? relative[2]);
    const latest = dates.at(-1);
    if (latest && dates[0] < windowFor(latest, days).start) {
      throw new Error('日列超出相對日期篩選器指定的期間。');
    }
    return { days, end: dates.length === days ? latest : undefined };
  }
  const custom = filter.replace(/^(?:自訂期間|自訂日期|自訂|custom date range)\s*:?\s*/, '');
  const range = /^(\d{4}(?:[-/]\d{1,2}[-/]\d{1,2}|年\d{1,2}月\d{1,2}日))\s*(?:至|到|to|–|—|~|-)\s*(?:(\d{4})年)?(\d{1,2}月\d{1,2}日|\d{4}[-/]\d{1,2}[-/]\d{1,2})$/.exec(custom);
  const start = range && asDate(range[1]);
  const end = range && asDate(range[3].includes('月') ? `${range[2] ?? start?.slice(0, 4)}年${range[3]}` : range[3]);
  const days = start && end ? [7, 28].find(length => shiftDate(start, length - 1) === end) : null;
  if (!days || dates.some(date => date < start || date > end)) throw new Error('日期篩選器與日列不符，或期間並非 7／28 天。');
  return { days, end };
}

function inspectWorkbook(tables) {
  const filters = filterInfo(tables);
  const parsed = tableList(tables);
  const daily = parsed.get('date');
  if (!daily) throw new Error('缺少每日圖表。');
  const hasWebColumns = [...parsed.values()].some(table => table.headers.includes('position') ||
    table.dimensions.includes('query') || table.dimensions.includes('searchAppearance'));
  const declared = { overall: 'web', generativeai: 'ai' }[filters.get('scope')];
  const kind = hasWebColumns ? 'web' : 'ai';
  if (declared && declared !== kind) throw new Error('資料範圍與報表欄位不符。');
  const dailyRows = datasetRows(daily, kind).sort((first, second) => first.keys[0].localeCompare(second.keys[0]));
  const period = readPeriod(dailyRows, filters.get('date'));
  return { tables, filters, parsed, daily, dailyRows, kind, period };
}

function parseWorkbook({ tables, filters, parsed, daily, dailyRows, kind, period: declared }, { own = false, end = declared.end } = {}) {
  const period = windowFor(end, declared.days);
  const observedDates = new Set(dailyRows.map(row => row.keys[0]));
  if (dailyRows.some(row => row.keys[0] < period.start || row.keys[0] > period.end)) {
    throw new Error('日期篩選器與日列不符。');
  }
  const missingDates = Array.from({ length: period.days }, (_, index) => shiftDate(period.start, index))
    .filter(date => !observedDates.has(date));
  const notes = [];
  if (missingDates.length) notes.push(`每日圖表缺少 ${missingDates.join('、')}（PT），有待核對，本期間僅供觀察。`);
  const datasets = dimensionsByKind[kind].filter(dimensions => dimensions.length).map(dimensions => {
    const id = dimensions.join(',');
    const table = parsed.get(id);
    if (table && kind === 'web' && !['clicks', 'ctr', 'position'].every(key => table.headers.includes(key))) {
      throw new Error(`一般搜尋「${titles[id]}」缺少必要指標欄。`);
    }
    if (table && kind === 'ai' && table.headers.includes('clicks') !== daily.headers.includes('clicks')) {
      throw new Error('生成式 AI 的日列與細項指標欄不一致。');
    }
    const rows = table ? (id === 'date' ? dailyRows : datasetRows(table, kind)) : [];
    const limit = !own && id !== 'date' && rows.length >= 1_000;
    const status = table && !limit && !missingDates.length ? 'complete' : 'partial';
    if (!table) notes.push(`缺少「${titles[id]}」工作表，相關判讀停用。`);
    if (limit) notes.push(`「${titles[id]}」達官方匯出列數上限，相關判讀須核對。`);
    return { ...period, kind, scope: 'world', prior: false, dimensions, rows, status };
  });
  const dateTotal = totalFromDates(dailyRows);
  if (!daily.headers.includes('clicks')) {
    dateTotal.clicks = null;
    dateTotal.ctr = null;
    notes.push('舊版生成式 AI 只有曝光，點擊與點閱率保留缺值。');
  }
  if (!missingDates.length && !dateTotal.impressions && datasets.some(dataset => dataset.rows.some(row => row.impressions > 0))) {
    throw new Error('日列沒有曝光，但報表細項有曝光。');
  }
  const summaries = [...tables].filter(([sheet]) => summaryNames.includes(clean(sheet)));
  if (summaries.length > 1) throw new Error('摘要工作表重複。');
  const validProperty = filters.has('property');
  const validFinal = filters.get('state') === 'final';
  if (summaries.length && validProperty && validFinal && !missingDates.length) {
    const values = keyValueTable(summaries[0][1], ['項目', 'item']);
    if (values.get('報表') !== labels[kind] || values.get('期間(pt)') !== `${period.start} 至 ${period.end}`) {
      throw new Error('摘要的報表類型或期間與日列、篩選器不符。');
    }
    const official = metricsFromRow({ clicks: values.get('全站點擊'), impressions: values.get('全站曝光'),
      ctr: values.get('全站點閱率'), position: values.get('平均排名') }, kind);
    if (!sameCounts(official, dateTotal)) throw new Error('摘要的總計與每日列不符。');
    dateTotal.position = official.position;
  }
  datasets.unshift({ ...period, kind, scope: 'world', prior: false, dimensions: [], rows: dailyRows.length ? [dateTotal] : [],
    status: missingDates.length ? 'partial' : 'complete' });
  const required = dimensionsByKind[kind].filter(dims => dims.length === 1);
  const complete = !missingDates.length && required.every(dims => parsed.has(dims[0]));
  return { ...period, kind, datasets, notes, validProperty, validFinal, complete };
}

function manualDailyOverlap(short, long) {
  const longByDate = new Map(long.rows.map(row => [row.keys[0], row]));
  return short.rows.every(row => {
    const other = longByDate.get(row.keys[0]);
    return !other || (row.impressions === other.impressions &&
      (row.clicks === null || other.clicks === null || row.clicks === other.clicks));
  });
}

export async function importReports({ files, propertyConfirmed = false, finalConfirmed = false, apiFileHashes = [] }) {
  if (!Array.isArray(files) || files.length !== 4 || files.some(file => typeof file !== 'string' || !/\.xlsx$/i.test(file))) {
    throw new Error(`請選擇 Web 與 AI 各 7 天、28 天，共四份官方 XLSX。目前選取 ${Array.isArray(files) ? files.length : 0} 份。`);
  }
  const inspected = [];
  const seenReports = new Set();
  const fileHashes = new Set();
  const apiHashes = new Set(apiFileHashes);
  for (const file of files) {
    const name = path.basename(file);
    try {
      // A conflicting official filename fails even if the report omits the resource filter.
      const officialLabel = /^(.*?)-performance-on-search-/i.exec(name)?.[1].toLowerCase();
      if (officialLabel && officialLabel !== officialPrefixLabel) {
        throw new Error(`官方檔標示的資源與 ${property} 不符。`);
      }
      const bytes = await workbookBytes(file);
      const hash = sha256(bytes);
      if (apiHashes.has(hash)) throw new Error('所選檔案的 SHA-256 與 API 歸檔相同，請選擇從 GSC 介面匯出的檔案。');
      if (fileHashes.has(hash)) throw new Error('選取的檔案內容重複。');
      const tables = await readWorkbook(bytes);
      if ([...tables].some(([sheet, rows]) => summaryNames.includes(clean(sheet)) &&
          rows.some(row => row.some(cell => clean(cell) === clean(apiSource))))) {
        throw new Error('工作簿摘要標示 API 來源，請選擇從 GSC 介面匯出的檔案。');
      }
      const report = inspectWorkbook(tables);
      // Resaving and deleting the summary changes the hash, but our generated
      // date sheet and API-specific scope/state filters still identify it.
      if (tables.has('日期') && tables.has('國家地區') &&
          ['property', 'scope', 'state', 'country', 'device'].every(field => report.filters.has(field))) {
        throw new Error('工作簿含本站 API 匯出的日期表及篩選器，請使用 GSC 介面獨立匯出檔。');
      }
      const key = `${report.kind}-${report.period.days}`;
      if (seenReports.has(key)) throw new Error('報表類型與期間長度重複。');
      seenReports.add(key);
      fileHashes.add(hash);
      inspected.push({ name, report });
    } catch (error) {
      throw new Error(`「${name}」匯入失敗。${error.message}`, { cause: error });
    }
  }
  const declaredEnds = new Set(inspected.map(({ report }) => report.period.end).filter(Boolean));
  if (declaredEnds.size > 1) {
    const details = inspected.map(({ report }) =>
      `${labels[report.kind]} ${report.period.days} 天 ${report.period.end ?? '待核對'}${report.daily.headers.includes('clicks') ? '' : '（只有曝光，缺少點擊）'}`);
    throw new Error(`四份報表的 PT 截止日不同。${details.join('、')}。`);
  }
  const end = [...declaredEnds][0] ?? inspected.map(({ report }) => report.dailyRows.at(-1)?.keys[0]).filter(Boolean).sort().at(-1);
  if (!end) throw new Error('無法從四份報表核對 PT 截止日。');
  const imported = inspected.map(({ name, report }) => {
    try { return parseWorkbook(report, { end }); }
    catch (error) { throw new Error(`「${name}」匯入失敗。${error.message}`, { cause: error }); }
  });
  const datasets = imported.flatMap(report => report.datasets);
  for (const kind of Object.keys(labels)) {
    const short = findDataset(datasets, { kind, days: 7, dimensions: ['date'] });
    const long = findDataset(datasets, { kind, days: 28, dimensions: ['date'] });
    if (!manualDailyOverlap(short, long)) throw new Error(`${labels[kind]}的 7 天及 28 天日列在重疊日期的指標不符。`);
  }
  const notes = imported.flatMap(report => report.notes.map(note => `${labels[report.kind]} ${report.days} 天：${note}`));
  if (!declaredEnds.size) notes.unshift(`相對日期報表的 PT 截止日待核對，暫以最後可見日 ${end} 顯示。`);
  const propertyVerified = propertyConfirmed === true || imported.every(report => report.validProperty);
  const finalVerified = finalConfirmed === true || imported.every(report => report.validFinal);
  if (!propertyVerified) notes.push(`官方報表未標示網址前置字元資源，請先核對 ${property}。`);
  if (!finalVerified) notes.push('官方報表未標示最終結算，請先核對四份匯出均為已結算資料。');
  const completeMetrics = inspected.every(({ report }) => report.daily.headers.includes('clicks') &&
    report.dailyRows.every(row => row.clicks !== null));
  const ready = propertyVerified && finalVerified && imported.every(report => report.complete);
  return { source: 'official-xlsx', property: propertyVerified ? property : null, searchType: 'web',
    dataState: finalVerified ? 'final' : null, fileHashes: [...fileHashes], end, webEnd: end, aiEnd: end, ready, completeMetrics, notes, datasets };
}
