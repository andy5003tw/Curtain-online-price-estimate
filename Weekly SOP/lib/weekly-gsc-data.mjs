import site from '../config/site-config.json' with { type: 'json' };

export const property = 'https://online.hong-sen.com/';
if (site.gscProperty !== property || site.siteUrl !== property) {
  throw new Error('GSC 設定必須使用本站固定的網址前置字元資源。');
}
export const labels = { web: '一般搜尋', ai: '生成式 AI' };

export const dimensionsByKind = {
  web: [[], ['date'], ['query'], ['page'], ['country'], ['device'], ['searchAppearance'], ['query', 'page']],
  ai: [[], ['date'], ['page'], ['country'], ['device']],
};

export const webDiagnosticDimensions = [
  ['date'], ['date', 'page'], ['date', 'device', 'page'], ['date', 'country', 'page'], ['date', 'device', 'query'],
];

export const reports = [
  { kind: 'web', days: 7 }, { kind: 'web', days: 28 }, { kind: 'ai', days: 7 }, { kind: 'ai', days: 28 },
];

export function isoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value ? value : null;
}

export function shiftDate(date, days) {
  const time = new Date(date + 'T00:00:00.000Z');
  time.setUTCDate(time.getUTCDate() + days);
  return time.toISOString().slice(0, 10);
}

function dateAt(clock, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone })
    .formatToParts(clock);
  const value = part => parts.find(item => item.type === part).value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export const ptDate = clock => dateAt(clock, 'America/Los_Angeles');
export const taipeiDate = clock => dateAt(clock, 'Asia/Taipei');

export function lastSundayFor(clock) {
  const date = taipeiDate(clock);
  const weekday = new Date(date + 'T00:00:00.000Z').getUTCDay();
  return shiftDate(date, -(weekday || 7));
}

export function windowFor(end, days, prior = false) {
  const last = prior ? shiftDate(end, -days) : end;
  return { days, prior, start: shiftDate(last, 1 - days), end: last };
}

export function totalFromDates(rows) {
  const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
  const clicks = rows.some(row => row.clicks == null) ? null : rows.reduce((sum, row) => sum + row.clicks, 0);
  if (!Number.isSafeInteger(impressions) || (clicks !== null && !Number.isSafeInteger(clicks))) {
    throw new Error('每日指標加總超過可安全計算的範圍。');
  }
  return { keys: [], clicks, impressions, ctr: impressions && clicks !== null ? clicks / impressions : null, position: null };
}

export function sameCounts(first, second) {
  return first.clicks === second.clicks && first.impressions === second.impressions;
}

export function consistentDailyOverlap(short, long) {
  const within = rows => rows.filter(row => row.keys[0] >= short.start && row.keys[0] <= short.end && row.impressions > 0);
  const first = within(short.rows);
  const second = new Map(within(long.rows).map(row => [row.keys[0], row]));
  return first.length === second.size && first.every(row => {
    const other = second.get(row.keys[0]);
    return other && row.impressions === other.impressions &&
      (row.clicks === null || other.clicks === null || row.clicks === other.clicks);
  });
}

export function findDataset(datasets, { kind, days, prior = false, scope = 'world', dimensions }) {
  return datasets.find(data => data.kind === kind && data.scope === scope && data.days === days &&
    data.prior === prior && data.dimensions.join(',') === dimensions.join(','));
}

export function urlInProperty(value) {
  if (typeof value !== 'string' || !value.startsWith(property) || /[\s\\]/u.test(value)) return false;
  try {
    const url = new URL(value);
    return url.origin === new URL(property).origin;
  } catch {
    return false;
  }
}
