import { productPaths } from './curtain-audit-baseline.mjs';

const fixedWindows = [
  { name: '發布前', startDate: '2026-11-13', endDate: '2026-11-26' },
  { name: '發布後', startDate: '2026-11-28', endDate: '2026-12-11' },
];

const recentPaths = [
  '/products/aluminum-blinds/', '/products/wooden-blinds/', '/products/soft-sheer-blinds/',
  '/cases/', '/blog/', '/calculator/', '/products/', '/curtain/living-room/',
  '/blog/curtain-price-guide-2026/',
];

export async function inspectPages({ checks, targets, previousIssues, api, add, progress = () => {} }) {
  const known = new Map(checks.map(check => [new URL(check.url).pathname, check]));
  const candidates = new Map();
  function prioritize(path, reason) {
    if (!known.has(path)) return;
    if (!candidates.has(path)) candidates.set(path, []);
    candidates.get(path).push(reason);
  }
  for (const issue of previousIssues) {
    try {
      prioritize(new URL(issue.url, checks[0]?.url).pathname, '上次異常');
    } catch {
      // Prior reports can contain source paths or summary rows without a URL.
    }
  }
  prioritize('/', '主攻頁');
  for (const path of recentPaths) prioritize(path, '近期正式發布');
  const recent = [...checks].filter(check => check.lastmod)
    .sort((a, b) => b.lastmod.localeCompare(a.lastmod)).slice(0, 4);
  for (const check of recent) prioritize(new URL(check.url).pathname, 'sitemap 近期 lastmod');
  for (const target of targets) {
    if (target.status === 'active') prioritize(target.ownerUrl, '主攻頁');
  }

  const selected = new Set([...candidates.keys()].slice(0, 20));
  const inspections = [];
  let unavailable = typeof api?.inspect !== 'function' ? '未連接 Google URL Inspection API。' : null;
  for (const check of checks) {
    const path = new URL(check.url).pathname;
    const reasons = candidates.get(path) ?? [];
    inspections.push({ url: check.url, status: 'unchecked', reasons,
      reason: selected.has(path) ? unavailable : '本次未納入抽查。' });
  }
  const byPath = new Map(inspections.map(item => [new URL(item.url).pathname, item]));
  let completed = 0;
  async function inspect(path) {
    const item = byPath.get(path);
    if (unavailable) {
      item.reason = unavailable;
      return;
    }
    let timer;
    try {
      const response = await Promise.race([
        api.inspect(item.url),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('inspection timeout')), 12000); }),
      ]);
      const inspection = response?.inspectionResult;
      const index = inspection?.indexStatusResult;
      if (!index?.verdict || index.verdict === 'VERDICT_UNSPECIFIED') {
        item.reason = 'Google 回應沒有可核實的索引狀態。';
        return;
      }
      Object.assign(item, {
        status: 'checked', reason: null,
        verdict: index.verdict,
        coverageState: index.coverageState ?? null,
        googleCanonical: index.googleCanonical ?? null,
        userCanonical: index.userCanonical ?? null,
        lastCrawlTime: index.lastCrawlTime ?? null,
        robotsTxtState: index.robotsTxtState ?? null,
        indexingState: index.indexingState ?? null,
        pageFetchState: index.pageFetchState ?? null,
        richResults: inspection.richResultsResult ? {
          verdict: inspection.richResultsResult.verdict ?? null,
          items: (inspection.richResultsResult.detectedItems ?? []).map(item => ({ type: item.richResultType, itemCount: item.items?.length ?? 0 })),
        } : null,
      });
      const mismatch = (item.googleCanonical && item.googleCanonical !== item.url)
        || (item.userCanonical && item.userCanonical !== item.url);
      if (index.verdict !== 'PASS' || mismatch) {
        add('warning', 'google-index', mismatch ? 'Google 已索引版本的 canonical 與巡檢網址不一致。'
          : 'Google 索引狀態待複核「' + (item.coverageState ?? index.verdict) + '」。', item.url, 'google');
      }
    } catch (error) {
      // API failures may carry request headers and tokens. Save status only.
      const code = Number(error?.status ?? error?.statusCode ?? error?.response?.status ?? error?.code);
      item.reason = Number.isInteger(code) && code >= 400 && code <= 599
        ? 'Google URL Inspection 回傳 HTTP ' + code + '。' : 'Google URL Inspection 未完成。';
      if ([401, 403, 429].includes(code) || !Number.isFinite(code)) unavailable = item.reason;
    } finally {
      clearTimeout(timer);
      progress('Google 網址審查 ' + (++completed) + ' / ' + selected.size);
    }
  }
  const queue = [...selected];
  await Promise.all(Array.from({length:3}, async () => {
    while (queue.length) await inspect(queue.shift());
  }));
  return inspections;
}

export async function checkAppearance({ api, data, base }) {
  const productPages = [...productPaths].map(([id, route]) => ({ id, url: new URL(route, base).href }));
  const result = {
    enhancements: { status: 'unchecked', reason: 'GSC 增強功能總表須由使用者提供快照或到介面查看。' },
    inspection: { status: 'see-url-inspection', reason: '抽樣 Google 索引資料詳列於個別 URL Inspection。' },
    appearance: [],
    method: 'https://developers.google.com/webmaster-tools/v1/how-tos/all-your-data#getting-search-appearance-data',
  };
  for (const window of fixedWindows) {
    const row = {
      ...window, status: 'unchecked', reason: '',
      availableTypes: [], total: null,
      pages: productPages.map(item => ({ ...item, clicks: null, impressions: null, ctr: null, position: null })),
    };
    result.appearance.push(row);
    if (typeof api?.query !== 'function' || !data?.webEnd || data.webEnd < window.endDate) {
      row.reason = '缺少 Web API 或未能證實完整 Web Final 已涵蓋此期間。';
      continue;
    }
    const query = { startDate: window.startDate, endDate: window.endDate, type: 'web', dataState: 'final' };
    try {
      const typesResponse = await api.query({ ...query, dimensions: ['searchAppearance'], rowLimit: 25000 });
      if (!typesResponse || (typesResponse.rows !== undefined && !Array.isArray(typesResponse.rows))) {
        row.reason = 'Search Analytics API 未回傳可核實資料。';
        continue;
      }
      const typeRows = typesResponse.rows ?? [];
      row.availableTypes = typeRows.map(item => item.keys?.[0]).filter(Boolean);
      const type = typeRows.find(item => /^(?:PRODUCT_SNIPPETS?|PRODUCT_RICH_RESULTS?)$/i.test(item.keys?.[0] ?? ''));
      if (!type) {
        row.reason = '第一步未列出產品摘要外觀，保留未知。';
        continue;
      }
      row.total = searchMetrics(type);
      const rowsByUrl = new Map();
      const rowLimit = 25000;
      const dimensionFilterGroups = [{
        filters: [{ dimension: 'searchAppearance', operator: 'equals', expression: type.keys[0] }],
      }];
      let startRow = 0;
      for (;;) {
        const detail = await api.query({ ...query, dimensions: ['page'], dimensionFilterGroups, aggregationType: 'byPage', rowLimit, startRow });
        if (!detail || (detail.rows !== undefined && !Array.isArray(detail.rows))) throw new Error('invalid detail');
        const rows = detail.rows ?? [];
        for (const item of rows) rowsByUrl.set(item.keys?.[0], searchMetrics(item));
        if (rows.length < rowLimit) break;
        startRow += rowLimit;
        if (startRow >= 100000) throw new Error('pagination limit');
      }
      row.pages = row.pages.map(item => ({ ...item, ...rowsByUrl.get(item.url) }));
      row.status = 'checked';
      row.reason = '個別網址缺列維持未知。';
    } catch {
      row.reason = 'Search Analytics API 查詢未完成。';
    }
  }
  return result;
}

function searchMetrics(row) {
  return Object.fromEntries(['clicks', 'impressions', 'ctr', 'position']
    .map(key => [key, Number.isFinite(row[key]) ? row[key] : null]));
}
