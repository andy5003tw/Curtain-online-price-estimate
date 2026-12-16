import test from 'node:test';
import assert from 'node:assert/strict';
import { exactSet, fixedQuery, getCoverage, listDates } from '../lib/curtain-fixed-gsc.mjs';
import { addVerifiedPublications, incomingRelease, legacyReleases, trackPage, windowsFor } from '../lib/curtain-fixed-releases.mjs';
import { fixedObservations } from '../lib/curtain-fixed-windows.mjs';

const property = 'https://online.hong-sen.com/';
const row = (keys, clicks = 1, impressions = 10) => ({ keys, clicks, impressions, position: 7 });

test('缺日僅在同層級獨立總計相符時補零，錯站與錯詞資料無法通過', async () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-03'];
  for (const matches of [true, false]) {
    const query = fixedQuery({ query: body => ({ rows: body.dimensions.length
      ? [row([dates[0]]), row([dates[2]])] : [row([], 2, matches ? 20 : 21)] }) });
    const result = await getCoverage(query, dates, dates[0], dates[2]);
    assert.deepEqual(result.missingDays, matches ? [] : [dates[1]]);
    assert.deepEqual(result.verifiedZeroDays, matches ? [dates[1]] : []);
    if (matches) assert.equal(result.daily[1].impressions, 0);
  }
  const group = exactSet('query', ['a+b', '窗簾']);
  assert.equal(group.expression, '^(?:a\\+b|窗簾)$');
  for (const keys of [
    ['窗簾', 'https://www.hong-sen.com/'], ['窗簾價格', property], ['aab', property],
  ]) {
    const query = fixedQuery({ query: () => ({ rows: [row(keys)] }) });
    const result = await query(dates[0], dates[2], ['query', 'page'], [group], 'byPage');
    assert.equal(result.rows.length, 0);
    assert.match(result.reason, /篩選範圍/);
  }
});

test('固定窗使用獨立 Web 截止日，兩步搜尋外觀篩選同一組真實產品頁', async () => {
  const calls = [];
  const p001 = property + 'products/custom-curtains/';
  const api = { query: body => {
    calls.push(body);
    const filters = body.dimensionFilterGroups?.[0].filters ?? [];
    const dims = body.dimensions.join(',');
    if (dims === 'date') return { rows: listDates(body.startDate, body.endDate).map(date => row([date])) };
    if (dims === 'date,page' && filters.some(filter => filter.dimension === 'page' &&
        (filter.operator === 'equals' ? filter.expression === p001 : new RegExp(filter.expression).test(p001)))) {
      return { rows: listDates(body.startDate, body.endDate).map(date => row([date, p001])) };
    }
    if (dims === 'searchAppearance') return { rows: [row(['PRODUCT_SNIPPETS'])] };
    if (filters.some(filter => filter.dimension === 'searchAppearance')) return { rows: [row([p001])] };
    return {};
  } };
  const result = await fixedObservations({
    api, data: { webEnd: '2026-12-14', end: '2026-12-05' }, records: [], clock: new Date(),
  });
  const post = result.fixed.find(win => win.releaseId === '2026-11-27-snippets' && win.phase === 'after');
  assert.deepEqual([post.start, post.end, post.length], ['2026-11-28', '2026-12-11', 14]);
  assert.deepEqual(post.daysCoverage.missingDays, []);
  assert.equal(post.appearance.type, 'PRODUCT_SNIPPETS');
  assert.equal(post.appearance.daily.length, 14);
  assert.equal(post.pages.find(page => page.address === p001).appearanceDaily.length, 14);
  const group = post.productGroups;
  assert.equal(group.changed.web.clicks, 14);
  assert.equal(group.changed.web.partial, true);
  assert.equal(group.reference.web.impressions, null);
  assert.equal(group.reference.unknownAppearancePages[0], '/products/hospital-curtains/');
  const request = calls.find(body => body.startDate === post.start && body.dimensions.join(',') === 'page' &&
    body.dimensionFilterGroups?.[0].filters.some(filter => filter.dimension === 'searchAppearance'));
  assert.equal(request.scope, 'overall');
  assert.equal(request.dataState, 'final');
  assert.equal(request.aggregationType, 'byPage');
  assert.equal(request.dimensionFilterGroups[0].filters[0].expression, 'PRODUCT_SNIPPETS');
  assert.ok(new RegExp(request.dimensionFilterGroups[0].filters[1].expression).test(p001));
  assert.equal(result.productSnippetHistory8d.after.end, '2026-12-05');
  assert.ok(!calls.some(body => body.endDate > '2026-12-14'));
});

test('搜尋外觀單窗失敗仍保留獨立逐日結果，暫時限流停止新增查詢', async () => {
  let calls = 0;
  const query = fixedQuery({ query: () => {
    calls++;
    throw Object.assign(new Error('secret payload'), { status: 429 });
  } });
  const first = await query('2026-11-13', '2026-11-26', ['searchAppearance'], [], 'auto');
  const next = await query('2026-11-13', '2026-11-26', ['date']);
  assert.equal(calls, 1);
  assert.equal(first.reason, next.reason);
  assert.match(next.reason, /429/);
  assert.doesNotMatch(next.reason, /secret/);
  const result = await fixedObservations({ api: { query: body => {
    if (body.dimensions.join(',') === 'searchAppearance') throw Object.assign(new Error('private'), { status: 500 });
    return { rows: body.dimensions.join(',') === 'date' ? listDates(body.startDate, body.endDate).map(date => row([date])) : [] };
  } }, data: { webEnd: '2026-12-14' }, records: [], clock: new Date() });
  const post = result.fixed.find(win => win.releaseId === '2026-11-27-snippets' && win.phase === 'after');
  assert.equal(post.daily.length, 14);
  assert.equal(post.checksStatus, '部分待補');
  assert.match(post.appearance.reason, /500/);
});

test('台灣精確詞逐日與裝置落點使用相同篩選，首頁、產品與估價落點各自保存', async () => {
  const calls = [];
  const urls = [property, property + 'products/', property + 'calculator/'];
  const api = { query: body => {
    const dims = body.dimensions.join(',');
    const filters = body.dimensionFilterGroups?.[0].filters ?? [];
    if (dims === 'date') return { rows: listDates(body.startDate, body.endDate).map(date => row([date])) };
    if (body.startDate !== '2026-12-07' || !filters.some(filter => filter.dimension === 'country')) return {};
    calls.push({ dims, filters });
    if (dims === '') return { rows: [row([], 1, 20)] };
    if (dims === 'query,page') return { rows: urls.map(url => row(['窗簾', url])) };
    if (dims === 'device') return { rows: [row(['MOBILE'])] };
    if (dims === 'device,page') return { rows: urls.map(url => row(['DESKTOP', url])) };
    if (dims === 'date,page') return { rows: urls.map(url => row(['2026-12-12', url])) };
    return {};
  } };
  const data = await fixedObservations({ api, data: { webEnd: '2026-12-14' }, records: [], clock: new Date() });
  const exact = data.fixed.find(win => win.releaseId === '2026-12-06-content' && win.phase === 'after' && win.length === 7).exact;
  assert.equal(exact.total.impressions, 20);
  assert.deepEqual(exact.landing.map(item => item.keys[1]), urls);
  assert.deepEqual(exact.dailyLandings.map(item => item.keys), urls.map(url => ['2026-12-12', url]));
  assert.deepEqual(exact.deviceLandings.map(item => item.keys), urls.map(url => ['DESKTOP', url]));
  assert.equal(calls.length, 5);
  assert.ok(calls.every(({ filters }) => filters.map(item => item.dimension + '=' + item.expression).join(',') === 'country=twn,query=窗簾'));
});

test('僅逐頁實質變更分段與刷新冷卻，保留發布日與 Google 版本證據', () => {
  const url = '/products/custom-curtains/';
  const base = legacyReleases.find(release => release.id === '2026-11-18-content');
  const create = (date, changeType, file, pages = [url]) => incomingRelease({
    site: property, pages, publishedAt: date + 'T02:00:00+08:00', source: '發布證據', changeType,
  }, file);
  const asset = create('2026-11-26', 'asset-only', 'assets');
  const other = create('2026-11-29', 'material', 'other', ['/products/roller-blinds/']);
  const unknown = create('2026-12-02', 'unknown', 'unknown');
  const material = create('2026-12-04', 'material', 'contents');
  const spec = windowsFor(base).find(win => win.phase === 'after');
  const response = trackPage({ spec, url, page: { missingDays: [], daily: listDates(spec.start, spec.end).map(date => row([date])) },
    releases: [base, asset, other, unknown, material], cutoff: '2026-12-17',
    inspections: new Map([[property + url.slice(1), {
      googleCanonical: property + url.slice(1), verdict: 'PASS', lastCrawlTime: '2026-12-03T12:00:00Z',
    }]]) });
  assert.equal(material.publishedPT, '2026-12-03');
  assert.deepEqual(response.transitionDays, ['2026-12-03']);
  assert.deepEqual(response.segments.map(item => [item.start, item.end]), [
    ['2026-11-19', '2026-12-02'], ['2026-12-04', '2026-12-16'],
  ]);
  assert.equal(response.cooldownUntil, '2026-12-31');
  assert.equal(response.googleCrawl.timing, '發布後擷取，版本未證實');
  assert.equal(response.googleCrawl.versionEvidence, null);
});

test('新版已核驗發布依 PT 與工作綁定自動補查，手動重複項合併', async () => {
  const queueId = 'seo-geo-0123456789abcdef';
  const url = property + 'products/custom-curtains/';
  const released = '2026-07-09T02:00:00+08:00';
  const manual = incomingRelease({ site: property, pages: [url], publishedAt: released, source: '公開取證',
    queueId, changeType: 'material', version: queueId,
    googleCrawlEvidence: [{ url, crawledAt: '2026-07-08T20:00:00Z', version: queueId, source: 'Google 索引版證據' }],
  }, 'published.json');
  const records = [manual];
  addVerifiedPublications(records, [{ queueId, timezone: 'America/Los_Angeles', deployedAt: released, day: '2026-07-08',
    targets: [url], source: { manifest: 'Weekly SOP/state/legacy/abc/manifest.json' } }]);
  assert.equal(records.length, 1);
  assert.equal(records[0].verifiedPublication, true);
  assert.equal(records[0].publishedPT, '2026-07-08');
  await fixedObservations({ data: {}, records, clock: new Date() });
  const window = records[0].windows.find(item => item.length === 7);
  assert.deepEqual([window.before.start, window.before.end, window.after.start, window.after.end],
    ['2026-07-01', '2026-07-07', '2026-07-09', '2026-07-15']);
  assert.equal(window.after.pages[0].address, url);
  assert.equal(window.after.pages[0].googleCrawl.versionEvidence.version, queueId);
});
