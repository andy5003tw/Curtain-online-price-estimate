import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { load } from 'cheerio';
import sharp from 'sharp';
import { baseline, baselinePaths, priceGuide, productPaths } from './curtain-audit-baseline.mjs';
import { normalizedPath, pageEvidence, robotsRules, sameOrigin } from './curtain-audit-page.mjs';
import { validDate } from './curtain-audit-schema.mjs';
import { checkAppearance, inspectPages } from './curtain-audit-google.mjs';
import { renderSiteHealth } from './curtain-audit-report.mjs';

const production = 'https://online.hong-sen.com/';
const sitemapPath = '/sitemap.xml';
const invalidPath = '/__curtain-weekly-sop-not-found__/';
const allowedPublicPath = url => !/^\/(?:private|admin|api|download)(?:\/|$)/i.test(url.pathname)
  && !/\.php(?:\/|$)/i.test(url.pathname);

async function mapLimit(items, limit, run) {
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await run(items[index]);
    }
  }));
  return results;
}

async function requestOnce(url, { body = 'text', limit = 4_000_000, timeout = 10000 } = {}) {
  try {
    const response = await fetch(url, {
      method: body === 'none' ? 'HEAD' : 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeout),
    });
    const { status, headers } = response;
    if (body === 'none' || (status !== 200 && status !== 404) || !response.body) {
      await response.body?.cancel();
      return { status, headers };
    }
    let size = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > limit) return { status, headers, error: '回應超過巡檢讀取上限。' };
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks, size);
    return { status, headers, body: body === 'bytes' ? buffer : buffer.toString('utf8') };
  } catch {
    return { status: null, error: 'HTTP 請求失敗或逾時。' };
  }
}

async function request(url, options) {
  const first = await requestOnce(url, options);
  if (first.status !== null && first.status !== 429 && first.status < 500) return first;
  return requestOnce(url, { ...options, timeout: 6000 });
}

function parseSitemap(xml, sitemapUrl, add, source) {
  const $ = load(xml, { xml: true });
  if ($('urlset').length !== 1 || !$('urlset > url').length) {
    add('error', 'sitemap', 'sitemap 缺少有效的 urlset 或網址項目。', sitemapUrl, source);
    return [];
  }
  const today = new Date().toISOString().slice(0, 10);
  const seen = new Set();
  const entries = [];
  for (const el of $('urlset > url').toArray()) {
    const loc = $(el).children('loc').text().trim();
    const url = /^https?:\/\//i.test(loc) ? sameOrigin(loc, sitemapUrl) : null;
    if (!url || url.search || url.hash || !allowedPublicPath(url) || !/^\/(?:[a-z0-9-]+\/)*$/.test(url.pathname)) {
      add('error', 'sitemap', 'sitemap 含非正式頁路徑「' + loc + '」。', sitemapUrl, source);
      continue;
    }
    if (seen.has(url.href)) {
      add('error', 'sitemap', 'sitemap 重複列出網址。', url.href, source);
      continue;
    }
    seen.add(url.href);
    const lastmod = $(el).children('lastmod').text().trim();
    if (!validDate(lastmod) || lastmod.slice(0, 10) > today) {
      add('warning', 'sitemap', 'lastmod 缺失、日期無效或超前。', url.href, source);
    }
    entries.push({ url: url.href, lastmod: lastmod || null });
  }
  return entries;
}

function auditRobots(response, url, sitemapUrl, add, source) {
  if (response.status !== 200 || !response.body) {
    add('error', 'robots', 'robots.txt 未取得 HTTP 200 的有效內容。', url, source);
    return null;
  }
  const rules = robotsRules(response.body);
  if (!rules.sitemaps.includes(sitemapUrl)) {
    add('error', 'robots', 'robots.txt 未宣告本站正式 sitemap。', url, source);
  }
  return rules;
}

async function checkImage(url, base, rules) {
  const src = sameOrigin(url, base);
  if (!src || !allowedPublicPath(src)) return { url, status: 'unchecked', reason: '本站公開圖片範圍以外。' };
  const response = await request(url, { body: 'bytes', limit: 12_000_000 });
  const http = response.status;
  if (http !== 200 || !response.body) {
    return { url, http, status: 'failed', reason: response.error ?? '圖片未回傳 HTTP 200。' };
  }
  const contentType = response.headers.get('content-type');
  if (!contentType?.startsWith('image/')) return { url, http, status: 'failed', reason: '圖片回應的 Content-Type 不是 image。' };
  if (rules && !rules.allows(url, 'googlebot-image')) return { url, http, status: 'failed', reason: 'Googlebot-Image 被 robots.txt 阻擋。' };
  try {
    const metadata = await sharp(response.body).metadata();
    return {
      url, http, status: 'checked', contentType,
      width: metadata.autoOrient?.width ?? metadata.width ?? null,
      height: metadata.autoOrient?.height ?? metadata.height ?? null,
    };
  } catch {
    return { url, http, status: 'failed', reason: '無法以圖檔格式讀取圖片。' };
  }
}

function pathIssues(checks, liveByPath, add, source) {
  const find = path => liveByPath.get(path)?.page;
  for (const check of checks) {
    const page = check.page;
    if (!page?.links) continue;
    const { url } = check;
    const missing = new Set();
    for (const link of page.links) {
      const target = new URL(link);
      const pathname = normalizedPath(target.pathname);
      const linkedPage = liveByPath.get(pathname);
      if (linkedPage && linkedPage.http != null && linkedPage.http !== 200) missing.add(link);
      if (linkedPage?.page && target.hash && !linkedPage.page.fragments?.includes(safeDecode(target.hash.slice(1)))) missing.add(link);
      if (/^\/products\/P\d{3}\/?$/.test(target.pathname)) {
        add('warning', 'internal-links', '內鏈仍使用產品舊址「' + link + '」。', url, source);
      }
      if (pathname === '/calculator/') {
        const id = target.searchParams.get('product');
        const area = target.searchParams.get('area');
        if ((id && !productPaths.has(id)) || (area && !liveByPath.has('/location/' + area + '/'))) {
          add('error', 'estimate', '估價連結的品項或服務區域參數無效「' + link + '」。', url, source);
        }
      }
    }
    for (const link of missing) add('error', 'internal-links', '站內連結的頁面或錨點無法對應「' + link + '」。', url, source);

    if (page.schema?.article && check.lastmod) {
      const date = page.schema.article.dateModified ?? page.schema.article.datePublished;
      if (date && validDate(date) && date.slice(0, 10) !== check.lastmod.slice(0, 10)) {
        add('warning', 'sitemap', '文章 lastmod 與可見發布或更新日期不一致。', url, source);
      }
    }
  }
  for (const [label, field] of [['Title', 'title'], ['摘要', 'description'], ['H1', 'h1']]) {
    const seen = new Map();
    for (const check of checks.filter(check => check.page?.[field])) {
      const key = check.page[field];
      if (seen.has(key)) add('warning', 'content', label + ' 和 ' + seen.get(key) + ' 重複。', check.url, source);
      else seen.set(key, check.url);
    }
  }

  const blog = find('/blog/');
  const articles = checks.filter(check => check.page?.type === 'article');
  if (!blog) return;
  const blogUrl = liveByPath.get('/blog/').url;
  const seenPosts = new Set();
  const articlesByUrl = new Map(articles.map(check => [check.url, check.page.schema?.article?.id]));
  for (const post of blog.schema?.blogPosts ?? []) {
    if (!post.url || seenPosts.has(post.url) || post.id !== articlesByUrl.get(post.url) || !blog.links.includes(post.url)
      || !['Article', 'BlogPosting'].includes(post.type)) {
      add('error', 'schema-consistency', '知識總覽的文章標記及可見連結未與文章頁一對一「' + (post.url ?? '缺少網址') + '」。', blogUrl, source);
    }
    seenPosts.add(post.url);
  }
  for (const check of articles) {
    if (!seenPosts.has(check.url)) add('error', 'schema-consistency', '知識總覽缺少此文章的 #article 對應。', check.url, source);
  }
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

async function readProjectText(file) {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return null;
    throw error;
  }
}

async function localExport(root, base, add) {
  const sitemap = await readProjectText(path.join(root, 'out', 'sitemap.xml'));
  if (!sitemap) return { status: 'unchecked', reason: '未取得本機 out/sitemap.xml。', checks: [] };
  const url = route => new URL(route, base).href;
  const entries = parseSitemap(sitemap, url(sitemapPath), add, 'local');
  const rules = auditRobots({
    status: 200, body: await readProjectText(path.join(root, 'out', 'robots.txt')),
  }, url('/robots.txt'), url(sitemapPath), add, 'local');
  const checks = await mapLimit(entries, 8, async entry => {
    const u = new URL(entry.url);
    const html = await readProjectText(path.join(root, 'out', u.pathname.slice(1), 'index.html'));
    const issue = (severity, category, message) => add(severity, category, message, entry.url, 'local');
    if (rules && !rules.allows(entry.url)) issue('error', 'robots', 'Googlebot 路徑被本機 robots.txt 阻擋。');
    if (!html) {
      issue('error', 'sitemap', '本機匯出缺少 index.html。');
      return entry;
    }
    return { ...entry, page: pageEvidence(html, entry.url, { add: issue }) };
  });
  pathIssues(checks, new Map(checks.map(check => [new URL(check.url).pathname, check])), add, 'local');
  // Report the local artifact independently of the response returned by production.
  return { status: entries.length ? 'checked' : 'failed', checks: checks.map(({ page, ...entry }) => ({
    ...entry, type: page?.type, canonical: page?.canonical, schema: page?.schema, title: page?.title,
    status: page ? 'checked' : 'failed',
  })) };
}

async function followRedirect({ url, expected }) {
  const chain = [];
  let current = url;
  const seen = new Set();
  for (let hop = 0; hop <= 5; hop++) {
    const response = await request(current, { body: 'none' });
    const location = response.headers?.get('location') ?? null;
    const target = location ? sameOrigin(location, current) : null;
    chain.push({ url: current, http: response.status, location });
    seen.add(current);
    if (![301, 302, 303, 307, 308].includes(response.status) || !target || !allowedPublicPath(target) || seen.has(target.href)) break;
    current = target.href;
  }
  const end = chain.at(-1);
  const status = end.http === null ? 'unchecked'
    : chain.length === 2 && chain[0].http === 301 && end.http === 200 && end.url === expected ? 'checked' : 'failed';
  return { url, expected, status, chain, finalUrl: end.url, finalHttp: end.http };
}

export async function auditSite({ root, dir, api, progress = () => {}, base = production, data, previousIssues = [] }) {
  if (!path.isAbsolute(root) || !path.isAbsolute(dir)) throw new TypeError('root 和 dir 必須是絕對路徑。');
  const origin = new URL(base).origin;
  if (origin !== new URL(production).origin && !['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)) {
    throw new TypeError('巡檢網址須為本站正式網域或本機測試站。');
  }
  const live = origin === new URL(production).origin;
  const url = route => new URL(route, origin).href;
  const startedAt = new Date().toISOString();
  const issues = [];
  function add(severity, category, message, url, source = 'public') {
    issues.push({ severity, category, message, url, source });
  }

  progress('讀取正式 sitemap、robots.txt 與本站主攻頁登記。');
  const sitemapUrl = url(sitemapPath);
  const [sitemapResponse, robotsResponse, registryText] = await Promise.all([
    request(sitemapUrl), request(url('/robots.txt')),
    readProjectText(path.join(root, 'Weekly SOP', 'config', 'target-registry.json')),
  ]);
  let targets = [];
  try {
    if (registryText) targets = JSON.parse(registryText).targets ?? [];
    if (!Array.isArray(targets)) throw new Error('targets invalid');
  } catch {
    targets = [];
    add('warning', 'google-index', '主攻頁登記表無法讀取，改依發布路徑和 sitemap 選取。', sitemapUrl, 'local');
  }
  const robots = auditRobots(robotsResponse, url('/robots.txt'), sitemapUrl, add, 'public');
  const entries = sitemapResponse.status === 200 && sitemapResponse.body ? parseSitemap(sitemapResponse.body, sitemapUrl, add, 'public') : [];
  if (sitemapResponse.status !== 200 || !sitemapResponse.body) {
    add('error', 'sitemap', '未取得 HTTP 200 的 sitemap，正式網址檢查將使用可核實的已知路徑。', sitemapUrl);
  }

  const declared = new Map(entries.map(entry => [new URL(entry.url).pathname, entry]));
  const expected = live ? [...new Set([...baselinePaths, ...targets.filter(item => item.status === 'active').map(item => item.ownerUrl)])]
    .filter(route => typeof route === 'string' && /^\/(?:[a-z0-9-]+\/)*$/.test(route)) : [];
  const inventory = new Set([...declared.keys(), ...expected]);
  const added = live && entries.length ? [...declared.keys()].filter(path => !baselinePaths.includes(path)) : [];
  const removed = live && entries.length ? baselinePaths.filter(path => !declared.has(path)) : [];
  for (const path of added) add('warning', 'sitemap', '較 12/10 基準新增，現行 sitemap 已列入，待核對新增原因。', url(path));
  for (const path of removed) add('warning', 'sitemap', '仍在 12/10 基準但現行 sitemap 未列入，待核對下架原因。', url(path));
  const paths = [...inventory].sort((a, b) => (a === productPaths.get('P006') ? -1 : b === productPaths.get('P006') ? 1 : 0));

  progress('檢查正式頁面、導向、HTML 可見問答及 Schema 實體。');
  const checks = await mapLimit(paths, 8, async pathname => {
    const u = url(pathname);
    const issue = (severity, category, message) => add(severity, category, message, u);
    const response = await request(u);
    const robotsAllowed = robots?.allows(u) ?? null;
    const state = { url: u, http: response.status, lastmod: declared.get(pathname)?.lastmod ?? null,
      inSitemap: entries.length ? declared.has(pathname) : null, robotsAllowed, status: 'checked' };
    if (robotsAllowed === false) issue('error', 'robots', 'Googlebot 路徑被 robots.txt 阻擋。');
    if (response.status !== 200 || !response.body) {
      state.status = response.status == null ? 'unchecked' : 'failed';
      const location = response.headers?.get('location');
      if (location) state.location = location;
      issue('error', 'http', response.error ?? ('正式頁應回傳 HTTP 200，實際為 ' + response.status + '。'));
      return state;
    }
    if (!/^text\/html\b|^application\/xhtml\+xml\b/i.test(response.headers.get('content-type') ?? '')) {
      issue('error', 'http', '正式頁回應的 Content-Type 不是 HTML。');
    }
    const page = pageEvidence(response.body, u, { indexingHeader: response.headers.get('x-robots-tag') ?? '', add: issue });
    return { ...state, page };
  });
  const liveByPath = new Map(checks.map(check => [new URL(check.url).pathname, check]));
  pathIssues(checks, liveByPath, add, 'public');

  const invalidUrl = url(invalidPath);
  const invalid = await request(invalidUrl);
  const invalidIssue = (severity, category, message) => add(severity, category, message, invalidUrl);
  if (invalid.status !== 404) invalidIssue('error', 'http', '無效網址應回傳 HTTP 404，實際為 ' + (invalid.status ?? '未取得回應') + '。');
  const errorPage = invalid.body && invalid.status === 404 ? pageEvidence(invalid.body, invalidUrl, {
    expected404: true, indexingHeader: invalid.headers.get('x-robots-tag') ?? '', add: invalidIssue,
  }) : null;
  const missingPage = { url: invalidUrl, http: invalid.status, page: errorPage };

  const redirectPaths = [...productPaths].filter(([, route]) => live || liveByPath.has(route))
    .flatMap(([id, route]) => [
      { url: url('/products/' + id), expected: url(route) },
      { url: url('/products/' + id + '/'), expected: url(route) },
      { url: url('/products/' + id + '/index.html'), expected: url(route) },
      { url: url('/products/' + id + '/?product=' + id), expected: url(route + '?product=' + id) },
    ]);
  const redirects = await mapLimit(redirectPaths, 4, followRedirect);

  progress('比對分享圖尺寸、主圖、圖集及站內估價網址。');
  const imageUsers = new Map();
  for (const check of [...checks, missingPage]) {
    for (const item of check.page?.images ?? []) {
      if (!imageUsers.has(item.url)) imageUsers.set(item.url, []);
      if (!imageUsers.get(item.url).some(ref => ref.pageUrl === check.url && ref.role === item.role)) {
        imageUsers.get(item.url).push({ ...item, pageUrl: check.url });
      }
    }
  }
  const images = await mapLimit([...imageUsers.keys()], 8, async src => ({
    ...await checkImage(src, origin, robots), references: imageUsers.get(src),
  }));
  for (const image of images) {
    for (const item of image.references) {
      if (image.status === 'failed' || (image.status === 'unchecked' && item.role !== 'inline')) {
        add('warning', 'images', image.reason + ' ' + image.url, item.pageUrl);
      }
      if (image.status === 'checked' && (item.width && item.width !== image.width || item.height && item.height !== image.height)) {
        add('error', 'images', item.role + ' 宣告尺寸 ' + item.width + ' × ' + item.height
          + ' 與實檔 ' + image.width + ' × ' + image.height + ' 不一致。', item.pageUrl);
      }
    }
  }

  const estimateLinks = [...new Set(checks.flatMap(check => check.page?.estimateLinks ?? []))];
  const estimates = await mapLimit(estimateLinks, 8, async link => {
    const response = await request(link, { body: 'none' });
    if (response.status === null) add('warning', 'estimate', '請求逾時或失敗，待查公開估價網址。', link);
    else if (response.status !== 200) add('error', 'estimate', '公開估價連結未回傳 HTTP 200。', link);
    return { url: link, http: response.status };
  });
  const local = await localExport(root, origin, add);
  const pending = redirects.filter(row => row.status === 'unchecked');
  if (pending.length) {
    progress('首次未取得結果，分批複查 ' + pending.length + ' 條舊網址導向。');
    await mapLimit(pending, 2, async row => {
      const retry = await followRedirect(row);
      Object.assign(row, retry, { firstAttempt: row.chain });
    });
  }
  for (const redirect of redirects) {
    if (redirect.status === 'unchecked') {
      add('warning', 'redirects', '請求逾時或失敗，待查舊址實際終點。', redirect.url);
    } else if (redirect.status === 'failed') {
      add('error', 'redirects', '舊址未單跳 301 至預期的 HTTP 200 終點 ' + redirect.expected + '。', redirect.url);
    }
  }
  progress('抽查 Google 索引狀態及產品摘要搜尋外觀。');
  const inspections = await inspectPages({ checks, targets, previousIssues: Array.isArray(previousIssues) ? previousIssues : [], api, add, progress });
  const productSnippets = await checkAppearance({ api, data, base: origin });
  const schemaPages = checks.filter(check => check.page?.schema);
  const articles = schemaPages.filter(check => check.page.type === 'article');
  const structuredData = {
    sampledPages: schemaPages.length,
    scripts: schemaPages.reduce((total, check) => total + check.page.schema.scripts, 0),
    parsedScripts: schemaPages.reduce((total, check) => total + check.page.schema.parsed, 0),
    products: schemaPages.filter(check => check.page.type === 'product' && check.page.schema.serviceId).length,
    articles: articles.filter(check => check.page.schema.article).length,
    articleFaqs: articles.reduce((total, check) => total + check.page.schema.faq.matched, 0),
    priceGuideFaqs: liveByPath.get(priceGuide)?.page?.schema?.faq ?? null,
    validators: { schemaOrg: 'unchecked', richResultsTest: 'unchecked' },
  };
  if (live && entries.length) {
    for (const [metric, label] of [['products', '產品 Service'], ['articles', 'Article'], ['articleFaqs', '可見且一致的文章 FAQ']]) {
      if (structuredData[metric] !== baseline[metric]) {
        add('warning', 'schema-consistency', label + '本次 ' + structuredData[metric] + '，12/10 基準 ' + baseline[metric] + '。', sitemapUrl);
      }
    }
  }
  const uniqueIssues = [...new Map(issues.map(issue => [JSON.stringify(issue), issue])).values()].sort((a, b) =>
    a.severity.localeCompare(b.severity) || a.url.localeCompare(b.url) || a.category.localeCompare(b.category) || a.message.localeCompare(b.message));
  const result = {
    base: url('/'), startedAt, completedAt: new Date().toISOString(),
    baseline, sitemap: { url: sitemapUrl, http: sitemapResponse.status, count: entries.length || null, added, removed },
    robots: { url: url('/robots.txt'), http: robotsResponse.status, sitemapDeclared: robots?.sitemaps.includes(sitemapUrl) ?? null },
    checks, issues: uniqueIssues, redirects, missingPage, images, estimates, inspections, structuredData, local, productSnippets,
    manual: { images: '優先看 P006 主圖、圖集、ALT 和實景文案是否相符。', claims: '逐款向業務核對材料、型號、等級與適用條件。',
      estimate: '此批為公開連結的 HTTP 與參數查核。320／390／1440 px 估價互動、150 × 150、雙窗施工費與車資需以瀏覽器另驗。' },
  };
  await mkdir(dir, { recursive: true });
  await Promise.all([
    writeFile(path.join(dir, 'site-health.json'), JSON.stringify(result, null, 2) + '\n', 'utf8'),
    writeFile(path.join(dir, 'site-health.html'), renderSiteHealth(result), 'utf8'),
  ]);
  return result;
}
