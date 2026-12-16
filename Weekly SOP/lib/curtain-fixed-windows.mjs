import { isoDate, property, ptDate, shiftDate, urlInProperty } from './weekly-gsc-data.mjs';
import {
  equals, exactSet, fixedQuery, fixedSource, getCoverage, getPages, listDates, pageAddress, summarize, verifiedDates,
} from './curtain-fixed-gsc.mjs';
import { crawlFor, earlierChanges, legacyReleases, publishedInfo, trackPage, windowsFor } from './curtain-fixed-releases.mjs';

const appearanceMethod = 'https://developers.google.com/webmaster-tools/v1/how-tos/all-your-data#getting-search-appearance-data';
const taiwanCurtain = [equals('country', 'twn'), equals('query', '窗簾')];
const resultStatus = reason => reason ? '待補' : '已取數';

function compareProductGroups(pages) {
  return Object.fromEntries(['changed', 'reference'].map(role => {
    const group = pages.filter(page => page.role === role);
    const webRows = group.map(page => page.summary).filter(row => row.impressions !== null);
    const snippetRows = group.map(page => page.appearance).filter(Boolean);
    const unknownWebPages = group.filter(page => page.summary.partial).map(page => page.url);
    const unknownAppearancePages = group.filter(page => !page.appearance).map(page => page.url);
    return [role, {
      pageCount: group.length,
      web: summarize(webRows, !!unknownWebPages.length),
      appearance: summarize(snippetRows, !!unknownAppearancePages.length),
      unknownWebPages, unknownAppearancePages,
    }];
  }));
}

export const productSnippetHistory8d = {
  source: 'Weekly SOP/2026-12-10-seo-geo-execution-plan.md',
  before: { start: '2026-11-19', end: '2026-11-26', siteWeb: { clicks: 94, impressions: 5537 },
    appearance: { clicks: 19, impressions: 1223 }, changedPagesWeb: { clicks: 31, impressions: 2736 },
    referencePageWeb: { clicks: 12, impressions: 287 } },
  after: { start: '2026-11-28', end: '2026-12-05', siteWeb: { clicks: 93, impressions: 5174 },
    appearance: { clicks: 1, impressions: 82 }, changedPagesWeb: { clicks: 29, impressions: 2414 },
    referencePageWeb: { clicks: 16, impressions: 244 }, referencePageAppearance: null },
};

async function productAppearance(query, start, end, pages, snapshot) {
  // Reuse the audit's discovery and period aggregates when it queried this exact fixed window.
  const auditedType = snapshot?.status === 'checked' && snapshot.total
    ? snapshot.availableTypes?.find(item => /^PRODUCT_SNIPPETS?$/i.test(item)) : null;
  const types = auditedType ? null : await query(start, end, ['searchAppearance'], [], 'auto');
  const availableTypes = auditedType ? snapshot.availableTypes : types.rows.map(row => row.keys[0]);
  const type = availableTypes.find(item => /^PRODUCT_SNIPPETS?$/i.test(item));
  const byUrl = new Map();
  if (!type) return { status: '待補', availableTypes, total: null, method: appearanceMethod,
    byUrl, reason: types?.reason ?? 'API 未列產品摘要搜尋外觀，維持未知。' };
  const filters = [equals('searchAppearance', type), exactSet('page', pages.map(pageAddress))];
  const [detail, aggregate] = await Promise.all([
    query(start, end, ['date', 'page'], filters, 'byPage'),
    auditedType ? null : query(start, end, ['page'], filters, 'byPage'),
  ]);
  const totals = auditedType ? snapshot.pages : aggregate.rows.map(row => ({ url: row.keys[0], ...summarize([row]) }));
  for (const item of totals.filter(row => Number.isSafeInteger(row.impressions))) {
    const { clicks, impressions, ctr, position } = item;
    byUrl.set(item.url, { clicks, impressions, ctr, position });
  }
  const reason = detail.reason ?? aggregate?.reason;
  return { status: resultStatus(reason), type, availableTypes, method: appearanceMethod, byUrl, daily: detail.rows,
    total: auditedType ? snapshot.total : summarize(types.rows.filter(row => row.keys[0] === type)),
    reason: reason ?? '缺少的產品摘要日列與頁面列維持未知。' };
}

async function exactCurtain(query, start, end) {
  const [landing, overall, devices, landingDevices, dailyLandings] = await Promise.all([
    query(start, end, ['query', 'page'], taiwanCurtain, 'byPage'),
    query(start, end, [], taiwanCurtain),
    query(start, end, ['device'], taiwanCurtain),
    query(start, end, ['device', 'page'], taiwanCurtain, 'byPage'),
    query(start, end, ['date', 'page'], taiwanCurtain, 'byPage'),
  ]);
  return {
    query: '窗簾', country: 'twn', scope: '台灣，全裝置', status: resultStatus(landing.reason ?? overall.reason),
    reason: landing.reason ?? overall.reason ?? (!overall.rows.length ? '全站精確詞未返回指標。' : null),
    landingReason: landing.reason, landing: landing.rows, total: overall.rows[0] ? summarize(overall.rows) : null,
    devices: devices.rows, deviceLandings: landingDevices.rows, deviceReason: devices.reason ?? landingDevices.reason,
    dailyLandings: dailyLandings.rows, dailyLandingReason: dailyLandings.reason,
  };
}

function termsFor(release, targets) {
  const terms = release.pages.flatMap(page => {
    const target = targets.get(page);
    if (!target?.primaryKeyword || release.exactCurtain || release.appearance) return [];
    return [{ keyword: target.primaryKeyword, intent: target.intent ?? null, targetPage: page }];
  });
  if (release.id === '2026-11-18-content') {
    terms.push(
      { keyword: '訂製窗簾價格', intent: '訂製窗簾', targetPage: '/products/custom-curtains/' },
      { keyword: '窗簾價格', intent: '行情與預算', targetPage: '/blog/curtain-price-guide-2026/' },
      { keyword: '窗簾估價', intent: '輸入尺寸試算', targetPage: '/calculator/' },
      { keyword: '蛇形簾', intent: '產品比較', targetPage: '/products/s-fold-curtains/' },
      { keyword: '客廳窗簾', intent: '空間情境', targetPage: '/curtain/living-room/' },
      { keyword: '落地窗窗簾', intent: '空間情境', targetPage: '/curtain/living-room/' },
    );
  }
  return terms;
}

async function trackedTerms(query, start, end, terms) {
  if (!terms.length) return null;
  const filter = exactSet('query', [...new Set(terms.map(term => term.keyword))]);
  const [landing, overall] = await Promise.all([
    query(start, end, ['query', 'page'], [filter], 'byPage'),
    query(start, end, ['query'], [filter]),
  ]);
  const reason = landing.reason ?? overall.reason;
  return { status: resultStatus(reason), reason, scope: '全球，全裝置，逐詞精確比對',
    terms: terms.map(term => {
      const rows = landing.rows.filter(row => row.keys[0] === term.keyword);
      return { ...term, landings: rows, target: rows.find(row => row.keys[1] === pageAddress(term.targetPage)) ?? null,
        total: overall.rows.find(row => row.keys[0] === term.keyword) ?? null };
    }) };
}

async function collectWindow({ spec, query, api, cutoff, releases, inspections, targets, site }) {
  const { start, end, length, phase, release } = spec;
  const expected = listDates(start, end);
  const label = release.label + '：' + (phase === 'before' ? '前 ' : '後 ') + length + ' 天';
  const value = { label, start, end, length, phase, releaseId: release.id, release: publishedInfo(release),
    status: '待補', checksStatus: '待補', source: fixedSource, reason: null, daysCoverage: null,
    daily: [], landing: [], pages: [], exact: null, queryLandings: null, appearance: null,
    crawlEvidence: '逐頁列示 Google 最後擷取時間與版本證據。', availableAfter: shiftDate(end, 1) };
  let pages;
  if (!api?.query || !cutoff || cutoff < end) {
    value.reason = !api?.query ? '未連接 GSC 唯讀 API。' : 'Web Final 截止日尚未涵蓋此窗。';
    value.daysCoverage = { expected: length, returned: 0, missingDays: expected, verifiedZeroDays: [] };
  } else {
    const coverage = await getCoverage(query, expected, start, end);
    value.daily = coverage.daily;
    value.daysCoverage = { expected: length, returned: coverage.daily.length,
      missingDays: coverage.missingDays, verifiedZeroDays: coverage.verifiedZeroDays };
    value.reason = coverage.reason ?? (coverage.missingDays.length ? 'Final 日列待核對：' + coverage.missingDays.join('、') : null);
    // Even with a coverage gap, keep the independent page observations and mark the window partial.
    const [pageData, exact, terms, appearance] = await Promise.all([
      getPages(query, expected, start, end, release.pages),
      release.exactCurtain && !value.reason ? exactCurtain(query, start, end) : null,
      !value.reason ? trackedTerms(query, start, end, termsFor(release, targets)) : null,
      release.appearance && !value.reason ? productAppearance(query, start, end, release.pages,
        site?.base === property ? site.productSnippets?.appearance?.find(item => item.startDate === start && item.endDate === end) : null) : null,
    ]);
    pages = pageData.pages;
    value.pageQueryReason = pageData.reason;
    value.pageQueryStatus = resultStatus(pageData.reason);
    value.exact = exact;
    value.landing = exact?.landing ?? [];
    value.queryLandings = terms;
    if (appearance) {
      const { byUrl, ...result } = appearance;
      value.appearance = { ...result, pageRows: byUrl.size };
      for (const [url, page] of pages) {
        const address = pageAddress(url);
        page.appearance = byUrl.get(address) ?? null;
        page.appearanceDaily = (result.daily ?? []).filter(row => row.keys[1] === address);
      }
    }
    const primaryReason = value.reason ?? exact?.landingReason ?? (!release.exactCurtain ? pageData.reason : null);
    value.status = resultStatus(primaryReason);
    value.reason = primaryReason ?? '全站 Web Final 日列齊備。指標缺列保留未知。';
    const partial = !!(primaryReason || pageData.reason || exact?.reason || exact?.deviceReason || exact?.dailyLandingReason ||
      terms?.reason || (appearance && appearance.status !== '已取數') || [...pages.values()].some(page => page.missingDays.length));
    value.checksStatus = partial ? '部分待補' : '已取數';
  }
  value.pages = release.pages.map(url => trackPage({ spec, url, releases, inspections, cutoff,
    page: pages?.get(url) ?? { ...verifiedDates(expected, []), summary: summarize([], true) } }));
  if (release.appearance) value.productGroups = compareProductGroups(value.pages);
  return value;
}

function paired(windows) {
  const records = new Map();
  for (const window of windows) {
    const key = window.releaseId + '/' + window.length;
    if (!records.has(key)) records.set(key, { releaseId: window.releaseId, length: window.length });
    records.get(key)[window.phase] = window;
  }
  return [...records.values()];
}

export async function fixedObservations({ data, api, site, registry, records, clock }) {
  const releases = [...legacyReleases, ...records.filter(record => record.id)];
  const inspections = new Map((site?.inspections ?? []).filter(item => urlInProperty(item.url)).map(item => [item.url, item]));
  const targets = new Map((registry?.targets ?? []).filter(item => item.status === 'active').map(item => [item.ownerUrl, item]));
  const query = fixedQuery(api);
  let cutoff = isoDate(data?.webEnd) ?? isoDate(data?.end);
  if (!cutoff && api?.query) {
    const today = ptDate(clock);
    const probe = await query(shiftDate(today, -14), shiftDate(today, -1), ['date']);
    cutoff = probe.rows.map(row => row.keys[0]).sort().at(-1) ?? null;
  }
  const jobs = releases.flatMap(windowsFor);
  const timeline = [...earlierChanges, ...releases];
  const windows = await Promise.all(jobs.map(spec => collectWindow({
    spec, query, api, cutoff, releases: timeline, inspections, targets, site,
  })));
  const fixed = windows.filter(window => !window.releaseId.startsWith('inbox:'));
  const pairs = paired(windows);
  const fixedComparisons = pairs.map(({ before, after, length, releaseId }) => {
    const brief = ({ start, end, status, checksStatus }) => ({ start, end, status, checksStatus });
    return { releaseId, length, before: brief(before), after: brief(after) };
  });
  for (const record of records.filter(record => record.id)) {
    record.windows = pairs.filter(pair => pair.releaseId === record.id).map(({ length, before, after }) => ({ length, before, after }));
  }
  const otherReleases = legacyReleases.filter(release => !release.lengths.length).map(release => ({
    ...publishedInfo(release), status: release.note,
    pages: release.pages.map(url => ({ url, googleCrawl: crawlFor(release, url, inspections) })),
  }));
  return { fixed, fixedComparisons, productSnippetHistory8d, otherReleases, fixedWebFinal: cutoff };
}
