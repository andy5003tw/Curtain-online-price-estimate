import { baselinePaths, productPaths, priceGuide } from './curtain-audit-baseline.mjs';
import { isoDate, property, ptDate, shiftDate } from './weekly-gsc-data.mjs';
import { fixedSource, pageAddress, pagePath, summarize } from './curtain-fixed-gsc.mjs';

const products = (...ids) => ids.map(id => productPaths.get(id));
const productList = [...productPaths.values()];
const selection = ['/products/', '/cases/', '/blog/', '/calculator/', '/curtain/living-room/', priceGuide];
const keywordPages = [...selection, '/'];
const imageProduct = productPaths.get('P006');
export const earlierChanges = [
  { id: '2026-11-05-service-fees', label: '11/05 服務費說明', date: '2026-11-05', publishedAt: '2026-11-05T08:03:03.028Z',
    source: 'Weekly SOP/history/curtain-online/manual-deployments/2026-11-05-service-fees.page-classification.json',
    pages: ['/', '/calculator/', ...productList], changeType: 'material' },
  { id: '2026-11-05-brand-identity', label: '11/05 品牌與估價說明', date: '2026-11-05', publishedAt: '2026-11-05T09:29:34.791Z',
    source: 'Weekly SOP/history/curtain-online/manual-deployments/2026-11-05-brand-identity.page-classification.json',
    pages: ['/calculator/', ...products('P003')], changeType: 'material' },
];
export const legacyReleases = [
  { id: '2026-11-18-content', label: '11/18 P001、P003', date: '2026-11-18', publishedAt: '2026-11-18T16:01:01+08:00',
    source: 'Weekly SOP/latest/2026-11-18-deployment-manifest.json', lengths: [28],
    pages: [...products('P001', 'P003'), priceGuide, '/calculator/', '/curtain/living-room/'],
    changedPages: products('P001', 'P003').concat('/products/'), changeType: 'material' },
  { id: '2026-11-27-snippets', label: '11/27 產品摘要修正', date: '2026-11-27', publishedAt: '2026-11-27T18:07:00+08:00',
    source: 'Weekly SOP/2026-11-27-change-log.md', lengths: [14], pages: productList,
    changedPages: productList.filter(url => url !== productPaths.get('P012')), changeType: 'schema', appearance: true },
  { id: '2026-12-01-content', label: '12/01 P005、P009、P010', date: '2026-12-01', publishedAt: '2026-12-01T06:27:52.811Z',
    source: 'Weekly SOP/execution/2026-12-01-p009-p005-evidence-release/deployment-manifest.json', lengths: [28],
    pages: products('P005', 'P009', 'P010'), changeType: 'material' },
  { id: '2026-12-06-content', label: '12/06 選款案例知識', date: '2026-12-06', publishedAt: '2026-12-06T19:14:43.629+08:00',
    publishedDateBasis: 'PT（既有發布紀錄）',
    source: 'Weekly SOP/2026-12-06-change-log.md', version: 'b04ccd7', lengths: [7, 28],
    pages: keywordPages, changedPages: selection, changeType: 'material', exactCurtain: true },
  { id: '2026-12-10-ctr', label: '12/10 P011、P007、P006', date: '2026-12-10', publishedAt: '2026-12-10T00:56:42+08:00',
    source: 'Weekly SOP/latest/seo-geo-live-verification.json', version: 'seo-geo-6918ef753d0242d2',
    lengths: [7, 28], pages: products('P011', 'P007', 'P006'), changeType: 'material' },
  { id: '2026-12-10-images', label: '12/10 圖片及分享圖', date: '2026-12-10', publishedAt: '2026-12-10T01:20:01+08:00',
    source: 'Weekly SOP/execution/2026-12-10-image-release/release-summary.json', lengths: [], pages: [imageProduct],
    changeType: 'image-metadata', note: 'P006 主圖替代文字與圖集圖說有變更。共用分享圖和純資產更新另核對。' },
  { id: '2026-12-10-articles', label: '12/10 文章 Schema', date: '2026-12-10', publishedAt: '2026-12-10T01:30:29.715+08:00',
    source: 'Weekly SOP/execution/2026-12-10-article-schema/release-summary.json', lengths: [],
    pages: baselinePaths.filter(route => route.startsWith('/blog/')),
    changeType: 'schema', note: '共用文章 Schema 涵蓋總覽與十篇文章，逐頁列出現有擷取證據。' },
];

const validTimestamp = value => typeof value === 'string' && /T.+(?:Z|[+-]\d\d:\d\d)$/.test(value) &&
  Boolean(isoDate(value.slice(0, 10))) && Number.isFinite(Date.parse(value));
const cleanText = (value, limit) => typeof value === 'string' && value.trim() ? value.trim().slice(0, limit) : null;
const validQueue = value => typeof value === 'string' && /^seo-geo-[0-9a-f]{16}$/.test(value);

export function incomingRelease(record, file) {
  const timestamp = record?.publishedAt;
  const pages = Array.isArray(record?.pages) ? [...new Set(record.pages.map(pagePath))] : [];
  const source = cleanText(record?.source, 300);
  if (record?.site !== property || !validTimestamp(timestamp) || !pages.length || pages.includes(null) || !source) {
    return { file, status: '待人工核對', reason: '須提供本站、含時區發布時間、正式頁路徑及來源。' };
  }
  const changeType = ['material', 'asset-only', 'schema', 'image-metadata'].includes(record.changeType) ? record.changeType : 'unknown';
  const changedPages = record.changedPages === undefined ? pages
    : Array.isArray(record.changedPages) ? [...new Set(record.changedPages.map(pagePath))] : [null];
  if (changedPages.some(page => !pages.includes(page))) {
    return { file, status: '待人工核對', reason: '實質變更頁須包含在本次發布頁面範圍。' };
  }
  const version = cleanText(record.version, 200);
  const evidence = Array.isArray(record.googleCrawlEvidence) ? record.googleCrawlEvidence.filter(item =>
    version && item?.version === version && pages.includes(pagePath(item.url)) && validTimestamp(item.crawledAt) &&
    Date.parse(item.crawledAt) >= Date.parse(timestamp) && cleanText(item.source, 300))
    .map(({ url, crawledAt, source }) => ({ url: pagePath(url), crawledAt, source: source.trim().slice(0, 300), version })) : [];
  const date = ptDate(new Date(timestamp));
  return {
    file, id: 'inbox:' + file, status: '已收件，發布及擷取證據待核對', label: file, site: property,
    publishedAt: timestamp, date, publishedPT: date, publishedDateBasis: 'PT',
    ...(validQueue(record.queueId) ? { queueId: record.queueId } : {}),
    source, version, description: cleanText(record.description, 300), pages, changedPages, changeType,
    evidence, crawlEvidence: '待人工核對', lengths: changeType === 'asset-only' ? [] : [7, 28],
  };
}

export function addVerifiedPublications(records, publications) {
  for (const publication of publications.filter(item => item.timezone === 'America/Los_Angeles')) {
    const { queueId, targets, deployedAt, day } = publication;
    const release = incomingRelease({
      site: property, queueId, pages: targets, publishedAt: deployedAt,
      changeType: 'material', source: publication.source?.manifest, version: queueId,
    }, queueId);
    if (!release.id || release.publishedPT !== day) continue;
    const manual = records.filter(item => item.queueId === queueId);
    for (const item of manual) {
      if (Date.parse(item.publishedAt) === Date.parse(deployedAt) &&
          item.pages.length === release.pages.length && item.pages.every(url => release.pages.includes(url))) {
        release.evidence.push(...item.evidence.filter(evidence => evidence.version === release.version));
        records.splice(records.indexOf(item), 1);
      } else {
        records[records.indexOf(item)] = { file: item.file, status: '待人工核對',
          reason: '同一工作編號的收件發布時間或逐頁範圍與驗證收據不符。' };
      }
    }
    release.status = '已核對發布收據，Google 擷取證據另查';
    release.verifiedPublication = true;
    records.push(release);
  }
}

export function windowsFor(release) {
  return release.lengths.flatMap(length => {
    const before = { start: shiftDate(release.date, -length), end: shiftDate(release.date, -1) };
    const after = { start: shiftDate(release.date, 1), end: shiftDate(release.date, length) };
    return [{ release, length, phase: 'before', ...before }, { release, length, phase: 'after', ...after }];
  });
}

export function publishedInfo(release) {
  return { id: release.id, label: release.label, publishedAt: release.publishedAt,
    publishedDate: release.date, publishedDateBasis: release.publishedDateBasis ?? '既有發布門檻（台北日期）',
    source: release.source, version: release.version ?? null, changeType: release.changeType };
}

const appliesTo = (release, url) => (release.changedPages ?? release.pages).includes(url);
const isMaterial = release => ['material', 'image-metadata'].includes(release.changeType);

export function crawlFor(release, url, inspections) {
  const address = pageAddress(url);
  const inspection = inspections.get(address);
  const raw = inspection?.lastCrawlTime;
  const lastCrawlTime = validTimestamp(raw) ? raw : null;
  const evidence = release.evidence?.filter(item => item.url === url).sort((a, b) => b.crawledAt.localeCompare(a.crawledAt))[0] ?? null;
  let timing = lastCrawlTime ? '發布前擷取' : '待查';
  if (lastCrawlTime && Date.parse(lastCrawlTime) >= Date.parse(release.publishedAt)) {
    timing = inspection.googleCanonical === address && inspection.verdict === 'PASS'
      ? '發布後擷取，版本未證實' : '發布後擷取，索引或 canonical 待核對';
  }
  return { timing, lastCrawlTime, lastCrawlPT: lastCrawlTime ? ptDate(new Date(lastCrawlTime)) : null,
    googleCanonical: inspection?.googleCanonical ?? null, indexVerdict: inspection?.verdict ?? null,
    source: lastCrawlTime ? 'Google URL Inspection API' : null, reason: inspection?.reason ?? null, versionEvidence: evidence };
}

export function trackPage({ spec, url, page, releases, inspections, cutoff }) {
  const { release, phase, start, end } = spec;
  const changes = releases.filter(change => change.id !== release.id && appliesTo(change, url))
    .sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));
  const material = changes.filter(isMaterial);
  const sameDay = material.filter(change => change.date === release.date &&
    Date.parse(change.publishedAt) > Date.parse(release.publishedAt));
  const boundaries = new Map();
  for (const change of material.filter(change => change.date >= start && change.date <= end)) boundaries.set(change.date, change);
  const segments = [];
  let cursor = start;
  let version = phase === 'after' && appliesTo(release, url) ? (sameDay.at(-1) ?? release)
    : material.filter(change => change.date < start).at(-1);
  const segment = (from, to, current) => {
    const missingDays = page.missingDays.filter(date => date >= from && date <= to);
    const rows = page.daily.filter(row => row.keys[0] >= from && row.keys[0] <= to);
    return { start: from, end: to, releaseId: current?.id ?? null,
      version: current?.version ?? null, summary: summarize(rows, !!missingDays.length), missingDays };
  };
  for (const [date, change] of [...boundaries].sort(([a], [b]) => a.localeCompare(b))) {
    if (cursor < date) segments.push(segment(cursor, shiftDate(date, -1), version));
    version = change;
    cursor = shiftDate(date, 1);
  }
  if (cursor <= end) segments.push(segment(cursor, end, version));
  const current = [release, ...changes].filter(change => appliesTo(change, url) && isMaterial(change))
    .sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt)).at(-1);
  const cooldownUntil = current ? shiftDate(current.date, 28) : null;
  const afterRowsComplete = phase === 'after' && release.date === current?.date && spec.length === 28 && !page.missingDays.length;
  const cooldown = !cooldownUntil ? '本批無逐頁內容冷卻證據'
    : !cutoff || cutoff < cooldownUntil ? '等待 28 天 Final 門檻'
      : afterRowsComplete ? '28 天窗口齊備，待人工審查' : '日期門檻已到，待核對對應頁完整固定窗';
  const googleCrawl = crawlFor(release, url, inspections);
  const unknown = changes.some(change => change.changeType === 'unknown' && change.date >= start && change.date <= end);
  return { url, address: pageAddress(url), ...page, googleCrawl, cooldown, cooldownUntil,
    role: release.appearance && !appliesTo(release, url) ? 'reference' : appliesTo(release, url) ? 'changed' : 'context',
    source: fixedSource + ' / page + date',
    changes: changes.map(change => ({ ...publishedInfo(change), date: change.date, file: change.file ?? null })),
    segments, transitionDays: [...boundaries.keys()].sort(),
    interpretation: unknown ? '含未分類發布，僅供觀察。' : sameDay.length || boundaries.size
      ? '存在其他逐頁實質發布，按分段閱讀。' : googleCrawl.versionEvidence ? '已有逐頁版本證據，仍須核對同期因素。'
        : '僅供趨勢觀察，Google 擷取版本待核對。',
  };
}
