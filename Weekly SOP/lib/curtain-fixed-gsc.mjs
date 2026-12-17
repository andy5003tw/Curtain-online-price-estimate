import { isoDate, property, sameCounts, shiftDate, urlInProperty } from './weekly-gsc-data.mjs';

export const fixedSource = 'GSC Search Analytics API / web / final';
export const equals = (dimension, expression) => ({ dimension, operator: 'equals', expression });
export const listDates = (start, end) => {
  const values = [];
  for (let date = start; date <= end; date = shiftDate(date, 1)) values.push(date);
  return values;
};
const regex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const exactSet = (dimension, values) => values.length === 1
  ? equals(dimension, values[0])
  : { dimension, operator: 'includingRegex', expression: `^(?:${values.map(regex).join('|')})$` };
export const pageAddress = pathname => new URL(pathname, property).href;
export function pagePath(value) {
  if (typeof value !== 'string') return null;
  if (value.startsWith(property)) value = value.slice(property.length - 1);
  return /^\/(?:[a-z0-9-]+\/)*$/.test(value) ? value : null;
}

class InvalidResponse extends Error {}
const rowLimit = 25000;

export function fixedQuery(api) {
  const cache = new Map();
  let active = 0;
  let blocked = null;
  const waiting = [];
  function slot() {
    if (active < 3) {
      active++;
      return Promise.resolve();
    }
    return new Promise(resolve => waiting.push(resolve));
  }
  function release() {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
  return async (start, end, dimensions, filters = [], aggregationType = 'byProperty') => {
    const body = {
      startDate: start, endDate: end, type: 'web', scope: 'overall', dataState: 'final', dimensions,
      aggregationType, rowLimit,
      ...(filters.length ? { dimensionFilterGroups: [{ groupType: 'and', filters }] } : {}),
    };
    const key = JSON.stringify(body);
    if (!cache.has(key)) cache.set(key, (async () => {
      await slot();
      try {
        if (blocked) return { rows: [], reason: blocked };
        return { rows: await readRows(api, body, filters), reason: null };
      } catch (error) {
        const code = Number(error?.status ?? error?.statusCode ?? error?.response?.status ?? error?.code);
        const reason = error instanceof InvalidResponse ? error.message
          : Number.isInteger(code) && code >= 400 && code <= 599
            ? 'GSC 唯讀查詢未完成（HTTP ' + code + '）。'
            : 'GSC 唯讀查詢未完成，請重試。';
        // The authenticated client already retries transient failures. Stop queuing more calls if access or quota is unavailable.
        if ([401, 403, 429].includes(code) || (error?.retryExhausted && !Number.isFinite(code))) blocked = reason;
        return { rows: [], reason };
      } finally {
        release();
      }
    })());
    return cache.get(key);
  };
}

async function readRows(api, body, filters) {
  const rows = [];
  const seen = new Set();
  for (let startRow = 0; startRow < 50000; startRow += rowLimit) {
    const response = await api.query({ ...body, startRow });
    if (response?.error) throw Object.assign(new Error(), { status: response.error.code });
    const batch = response?.rows ?? [];
    const expectedAggregation = body.aggregationType === 'auto' ? ['auto', 'byPage', 'byProperty'] : [body.aggregationType];
    if (!response || typeof response !== 'object' || Array.isArray(response) || !Array.isArray(batch) || batch.length > rowLimit ||
        (response.responseAggregationType && !expectedAggregation.includes(response.responseAggregationType))) {
      throw new InvalidResponse('GSC 回傳格式或彙總範圍與查詢不符。');
    }
    for (const row of batch) {
      const { keys = [], clicks, impressions, position } = row ?? {};
      if (!Array.isArray(keys) || keys.length !== body.dimensions.length ||
          !keys.every((key, i) => validKey(key, body.dimensions[i], body, filters)) ||
          ![clicks, impressions].every(value => Number.isSafeInteger(value) && value >= 0) || clicks > impressions ||
          seen.has(JSON.stringify(keys))) {
        throw new InvalidResponse('GSC 回傳重複、無效或超出篩選範圍的資料列。');
      }
      seen.add(JSON.stringify(keys));
      rows.push({ keys, clicks, impressions, ctr: impressions ? clicks / impressions : null,
        position: impressions && Number.isFinite(position) && position >= 1 ? position : null });
    }
    if (batch.length < rowLimit) return rows;
  }
  throw new InvalidResponse('GSC 細項可能達回傳列數上限，待核對。');
}

function validKey(key, dimension, body, filters) {
  if (typeof key !== 'string' || !key.trim()) return false;
  if (dimension === 'date') return key >= body.startDate && key <= body.endDate && Boolean(isoDate(key));
  if (dimension === 'page' && !urlInProperty(key)) return false;
  if (dimension === 'device' && !['MOBILE', 'DESKTOP', 'TABLET'].includes(key)) return false;
  return filters.filter(filter => filter.dimension === dimension).every(filter => filter.operator === 'equals'
    ? key === filter.expression : new RegExp(filter.expression, 'i').test(key));
}

export function summarize(rows, partial = false) {
  if (!rows.length) return { clicks: null, impressions: null, ctr: null, position: null, partial };
  const clicks = rows.reduce((sum, row) => sum + row.clicks, 0);
  const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
  return {
    clicks, impressions, ctr: impressions ? clicks / impressions : null,
    position: impressions && rows.every(row => !row.impressions || Number.isFinite(row.position))
      ? rows.reduce((sum, row) => sum + (row.position ?? 0) * row.impressions, 0) / impressions : null,
    partial,
  };
}

export function verifiedDates(expected, rows, total) {
  const mapped = new Map(rows.map(row => [row.keys[0], row]));
  // A separate aggregate over the identical range and filters can establish that
  // missing dates contribute no clicks or impressions. Entirely hidden series stay unknown.
  if (total && rows.length && sameCounts(summarize(rows), total)) {
    for (const date of expected) if (!mapped.has(date)) {
      mapped.set(date, { keys: [date], clicks: 0, impressions: 0, ctr: null, position: null, confirmedZero: true });
    }
  }
  return {
    daily: expected.flatMap(date => mapped.has(date) ? [mapped.get(date)] : []),
    missingDays: expected.filter(date => !mapped.has(date)),
    verifiedZeroDays: expected.filter(date => mapped.get(date)?.confirmedZero),
  };
}

export async function getCoverage(query, expected, start, end) {
  const dates = await query(start, end, ['date']);
  if (dates.reason || dates.rows.length === expected.length) return { ...verifiedDates(expected, dates.rows), reason: dates.reason };
  const totals = await query(start, end, []);
  return { ...verifiedDates(expected, dates.rows, totals.rows[0]), reason: totals.reason };
}

export async function getPages(query, expected, start, end, urls) {
  if (!urls.length) return { pages: new Map(), reason: null };
  const filters = [exactSet('page', urls.map(pageAddress))];
  const dates = await query(start, end, ['date', 'page'], filters, 'byPage');
  const rowsByPage = new Map(urls.map(url => [url, []]));
  for (const { keys: [date, url], ...row } of dates.rows) {
    const path = pagePath(url);
    if (rowsByPage.has(path)) rowsByPage.get(path).push({ keys: [date], ...row });
  }
  const totals = !dates.reason && [...rowsByPage.values()].some(rows => rows.length && rows.length < expected.length)
    ? await query(start, end, ['page'], filters, 'byPage') : { rows: [], reason: null };
  const byPage = new Map(totals.rows.map(row => [pagePath(row.keys[0]), row]));
  const pages = new Map(urls.map(url => {
    const verified = verifiedDates(expected, rowsByPage.get(url), byPage.get(url));
    return [url, { ...verified, summary: summarize(verified.daily, verified.missingDays.length > 0) }];
  }));
  return { pages, reason: dates.reason ?? totals.reason };
}
