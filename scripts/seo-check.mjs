import fs from 'node:fs';
import path from 'node:path';

const SITE_URL = 'https://online.hong-sen.com';
const WEBSITE_ID = `${SITE_URL}/#website`;
const COMPANY_ID = 'https://www.hong-sen.com/#business';
const projectRoot = process.cwd();
const outDir = path.join(projectRoot, 'out');
const errors = [];
const auditedPages = new Map();

const legacyMap = {
  P001: '/products/custom-curtains/',
  P002: '/products/seamless-sheer-curtains/',
  P003: '/products/s-fold-curtains/',
  P004: '/products/roman-shades/',
  P005: '/products/roller-blinds/',
  P006: '/products/aluminum-blinds/',
  P007: '/products/wooden-blinds/',
  P008: '/products/bamboo-blinds/',
  P009: '/products/honeycomb-blinds/',
  P010: '/products/zebra-blinds/',
  P011: '/products/soft-sheer-blinds/',
  P012: '/products/hospital-curtains/',
  P013: '/products/vertical-blinds/',
};

function fail(message) {
  errors.push(message);
}

function readFileSafe(filePath) {
  if (!fs.existsSync(filePath)) {
    fail(`Missing file: ${path.relative(projectRoot, filePath)}`);
    return '';
  }
  return fs.readFileSync(filePath, 'utf8');
}

function routeToOutHtml(route) {
  if (route === '/') {
    return path.join(outDir, 'index.html');
  }

  const clean = route.replace(/^\/+/, '').replace(/\/+$/, '');
  return path.join(outDir, clean, 'index.html');
}

function normalizeRoute(route) {
  if (route === '/') return '/';
  const withLeadingSlash = route.startsWith('/') ? route : `/${route}`;
  return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertMatch(content, pattern, label, filePath) {
  if (!pattern.test(content)) {
    fail(`${label} not found in ${path.relative(projectRoot, filePath)}`);
  }
}

function assertIncludes(content, snippet, label, filePath) {
  if (!content.includes(snippet)) {
    fail(`${label} not found in ${path.relative(projectRoot, filePath)}`);
  }
}

function decodeHtml(value) {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

function normalizeText(value) {
  return decodeHtml(value.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function getTagTexts(html, tagName) {
  const pattern = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  return [...html.matchAll(pattern)].map(match => normalizeText(match[1] || ''));
}

function getRenderedMarkup(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');
}

function getVisibleText(html) {
  return normalizeText(getRenderedMarkup(html));
}

function collectSchemaNodes(value, nodes = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectSchemaNodes(item, nodes);
    return nodes;
  }
  if (!value || typeof value !== 'object') return nodes;
  if (value['@type']) nodes.push(value);
  if (Array.isArray(value['@graph'])) collectSchemaNodes(value['@graph'], nodes);
  return nodes;
}

function schemaHasType(nodes, type) {
  return nodes.some(node => {
    const nodeType = node['@type'];
    return Array.isArray(nodeType) ? nodeType.includes(type) : nodeType === type;
  });
}

function extractJsonLd(html, htmlPath) {
  const payloads = [];
  const matches = [...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  if (!matches.length) {
    fail(`JSON-LD missing in ${path.relative(projectRoot, htmlPath)}`);
    return payloads;
  }
  for (const match of matches) {
    const payload = match[1]?.trim();
    if (!payload) continue;
    try {
      payloads.push(JSON.parse(payload));
    } catch {
      fail(`Invalid JSON-LD in ${path.relative(projectRoot, htmlPath)}`);
    }
  }
  return payloads;
}

function checkHtmlPage(route) {
  const normalizedRoute = normalizeRoute(route);
  const htmlPath = routeToOutHtml(normalizedRoute);
  const html = readFileSafe(htmlPath);
  if (!html) return;

  assertMatch(html, /<title>[\s\S]*?<\/title>/i, 'title', htmlPath);
  assertMatch(html, /<meta[^>]+name="description"[^>]+content=/i, 'meta description', htmlPath);
  assertMatch(html, /<meta[^>]+property="og:title"[^>]+content=/i, 'og:title', htmlPath);
  assertMatch(html, /<meta[^>]+name="twitter:card"[^>]+content=/i, 'twitter:card', htmlPath);

  const canonical = `${SITE_URL}${normalizedRoute}`;
  const canonicalRegex = new RegExp(
    `<link[^>]+rel="canonical"[^>]+href="${escapeRegex(canonical)}"`,
    'i'
  );
  assertMatch(html, canonicalRegex, `canonical ${canonical}`, htmlPath);

  const titles = getTagTexts(html, 'title');
  const h1s = getTagTexts(html, 'h1');
  if (titles.length !== 1) fail(`Expected exactly one title in ${path.relative(projectRoot, htmlPath)}; found ${titles.length}`);
  if (h1s.length !== 1) fail(`Expected exactly one H1 in ${path.relative(projectRoot, htmlPath)}; found ${h1s.length}`);
  const visibleText = getVisibleText(html);
  if (/找不到頁面|page not found|404 not found/i.test(`${titles[0] || ''} ${h1s[0] || ''}`)) {
    fail(`Soft-404 signal found on sitemap route ${normalizedRoute}`);
  }
  if (visibleText.length < 200) fail(`Thin/soft-404 candidate on ${normalizedRoute}: only ${visibleText.length} visible characters`);

  const schemaPayloads = extractJsonLd(html, htmlPath);
  auditedPages.set(normalizedRoute, {
    route: normalizedRoute,
    htmlPath,
    html,
    title: titles[0] || '',
    h1: h1s[0] || '',
    visibleText,
    schemaPayloads,
    schemaNodes: schemaPayloads.flatMap(payload => collectSchemaNodes(payload)),
  });
}

function checkUniqueTitlesAndH1s() {
  for (const field of ['title', 'h1']) {
    const owners = new Map();
    for (const page of auditedPages.values()) {
      const key = page[field].toLocaleLowerCase('zh-TW');
      if (!key) continue;
      const routes = owners.get(key) || [];
      routes.push(page.route);
      owners.set(key, routes);
    }
    for (const [value, routes] of owners) {
      if (routes.length > 1) fail(`Duplicate ${field} across ${routes.join(', ')}: ${value}`);
    }
  }
}

function checkFaqParity(page) {
  const faqNodes = page.schemaNodes.filter(node => {
    const type = node['@type'];
    return Array.isArray(type) ? type.includes('FAQPage') : type === 'FAQPage';
  });
  for (const faqNode of faqNodes) {
    for (const entity of faqNode.mainEntity || []) {
      const question = normalizeText(String(entity?.name || ''));
      const answer = normalizeText(String(entity?.acceptedAnswer?.text || ''));
      if (!question || !page.visibleText.includes(question)) fail(`FAQ question is not visible on ${page.route}: ${question || '(empty)'}`);
      if (!answer || !page.visibleText.includes(answer)) fail(`FAQ answer is not visible on ${page.route}: ${answer || '(empty)'}`);
    }
  }
}

function checkSchemaContracts() {
  const ownerRoutes = new Set(Object.values(legacyMap));
  for (const page of auditedPages.values()) {
    checkFaqParity(page);
    if (page.route === '/') {
      const website = page.schemaNodes.find(node => node['@type'] === 'WebSite');
      if (website?.['@id'] !== WEBSITE_ID || website.publisher?.['@id'] !== COMPANY_ID) {
        fail('Homepage WebSite must identify the estimate site and reference the shared company');
      }
      const business = page.schemaNodes.find(node => node['@type'] === 'LocalBusiness');
      if (business?.['@id'] !== COMPANY_ID) fail('Homepage schema missing the shared company LocalBusiness');
      if (!page.html.includes('data-ai-answer="true"')) fail('Homepage missing data-ai-answer contract');
    }
    if (ownerRoutes.has(page.route)) {
      const canonical = `${SITE_URL}${page.route}`;
      // Product pages in this catalog are quote-only, custom-order services.
      // Keep their structured entity aligned with the available offer flow.
      const entityId = `${canonical}#service`;
      const pageEntity = page.schemaNodes.find(node => node['@id'] === `${canonical}#webpage`);
      const primaryEntity = page.schemaNodes.find(node => node['@id'] === entityId);
      const breadcrumb = page.schemaNodes.find(node => node['@id'] === `${canonical}#breadcrumb`);
      if (primaryEntity?.['@type'] !== 'Service') fail(`Service schema missing on ${page.route}`);
      if (pageEntity?.['@type'] !== 'WebPage' || pageEntity.isPartOf?.['@id'] !== WEBSITE_ID
        || pageEntity.mainEntity?.['@id'] !== entityId || primaryEntity?.mainEntityOfPage?.['@id'] !== pageEntity['@id']) {
        fail(`Product WebPage and primary entity references do not match on ${page.route}`);
      }
      if (breadcrumb?.['@type'] !== 'BreadcrumbList' || pageEntity?.breadcrumb?.['@id'] !== breadcrumb['@id']
        || breadcrumb.itemListElement?.at(-1)?.item !== canonical) {
        fail(`Product BreadcrumbList does not match the page on ${page.route}`);
      }
      if (!schemaHasType(page.schemaNodes, 'FAQPage')) fail(`Product FAQPage missing on ${page.route}`);
      if (!page.html.includes('data-ai-answer="true"')) fail(`Product AI answer missing on ${page.route}`);
      if (page.schemaNodes.some(node => Object.hasOwn(node, 'offers'))
        || schemaHasType(page.schemaNodes, 'Offer') || schemaHasType(page.schemaNodes, 'AggregateOffer')) {
        fail(`Schema must omit offers for reference budgets on ${page.route}`);
      }
      if (schemaHasType(page.schemaNodes, 'Product') || primaryEntity?.provider?.['@id'] !== COMPANY_ID) {
        fail(`Quote-only curtain service must reference the shared company and omit Product schema on ${page.route}`);
      }
      const faq = page.schemaNodes.find(node => node['@type'] === 'FAQPage');
      const count = Array.isArray(faq?.mainEntity) ? faq.mainEntity.length : 0;
      if (count < 3 || count > 5) fail(`Product FAQ count must be 3-5 on ${page.route}; found ${count}`);
    }
    if (page.route.startsWith('/location/') && page.route !== '/location/') {
      if (!schemaHasType(page.schemaNodes, 'Service')) fail(`Location Service schema missing on ${page.route}`);
      if (!schemaHasType(page.schemaNodes, 'BreadcrumbList')) fail(`Location BreadcrumbList missing on ${page.route}`);
      if (!schemaHasType(page.schemaNodes, 'FAQPage')) fail(`Location FAQPage missing on ${page.route}`);
      const localBusinessCount = page.schemaNodes.filter(node => node['@type'] === 'LocalBusiness').length;
      if (localBusinessCount > 1) fail(`Location route creates a duplicate LocalBusiness entity on ${page.route}`);
      const serviceNode = page.schemaNodes.find(node => node['@type'] === 'Service' && node['@id'] === `${SITE_URL}${page.route}#service`);
      if (serviceNode?.provider?.['@id'] !== COMPANY_ID) fail(`Location Service provider must reference the shared company entity on ${page.route}`);
      const expectedAreaType = ['/location/taipei/', '/location/new-taipei/'].includes(page.route) ? 'City' : 'AdministrativeArea';
      if (serviceNode?.areaServed?.['@type'] !== expectedAreaType) {
        fail(`Location Service areaServed must be ${expectedAreaType} on ${page.route}`);
      }
    }
    if (schemaHasType(page.schemaNodes, 'Review') || schemaHasType(page.schemaNodes, 'AggregateRating')) {
      fail(`Unbound Review/AggregateRating schema is not allowed on ${page.route}`);
    }
    const prohibitedClaims = [
      /1,284\+.*客戶評價/,
      /5,000\+.*安裝案例/,
      /服務萬戶/,
      /消防局認可/,
      /均已通過.*認證/,
      /通過醫院採購評審/,
      /感染風險降低/,
    ];
    for (const pattern of prohibitedClaims) {
      if (pattern.test(page.visibleText)) fail(`Unsupported evidence claim on ${page.route}: ${pattern}`);
    }
  }
}

function checkLocationHubContract(geoRoutes) {
  const cityOverviewRoutes = new Set(['/location/taipei/', '/location/new-taipei/']);
  const administrativeRoutes = geoRoutes.filter(route => !cityOverviewRoutes.has(route));
  if (administrativeRoutes.length !== 29) fail(`Expected 29 administrative location routes; found ${administrativeRoutes.length}`);
  if (geoRoutes.length !== 31) fail(`Expected 31 indexable location routes; found ${geoRoutes.length}`);

  const hub = auditedPages.get('/location/');
  if (!hub) return;
  const itemList = hub.schemaNodes.find(node => node['@type'] === 'ItemList');
  if (!itemList) {
    fail('Location hub schema missing ItemList');
    return;
  }
  if (Number(itemList.numberOfItems) !== geoRoutes.length) {
    fail(`Location hub ItemList count must be ${geoRoutes.length}; found ${itemList.numberOfItems}`);
  }

  const itemRoutes = (itemList.itemListElement || []).map(item => {
    const url = String(item?.url || '');
    if (!url) {
      fail('Location hub ItemList contains an item without a URL');
      return '';
    }
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      fail(`Location hub ItemList URL is invalid: ${url}`);
      return '';
    }
    if (parsed.hash) fail(`Location hub ItemList must not contain fragment URL: ${url}`);
    return normalizeRoute(parsed.pathname);
  }).filter(Boolean);

  const expectedRoutes = new Set(geoRoutes);
  if (itemRoutes.length !== expectedRoutes.size || new Set(itemRoutes).size !== itemRoutes.length) {
    fail('Location hub ItemList must contain each indexable location route exactly once');
  }
  for (const route of expectedRoutes) {
    if (!itemRoutes.includes(route)) fail(`Location hub ItemList missing sitemap location route: ${route}`);
  }
}

function getArticles(html, className) {
  return [...html.matchAll(/<article\b([^>]*)>([\s\S]*?)<\/article>/gi)]
    .filter(([, attributes]) => !className || attributes.match(/\sclass="([^"]*)"/)?.[1].split(/\s+/).includes(className));
}

function getLinkUrls(html, route) {
  const links = [];
  for (const [, href] of html.matchAll(/<a\b[^>]*\shref="([^"]+)"/gi)) {
    try {
      links.push(new URL(decodeHtml(href), `${SITE_URL}${route}`));
    } catch {
      fail(`Invalid link on ${route}: ${href}`);
    }
  }
  return links;
}

function checkItemListParity(page, cards) {
  const lists = page.schemaNodes.filter(node => node['@type'] === 'ItemList');
  const list = lists[0];
  const items = list?.itemListElement;
  if (lists.length !== 1 || !Array.isArray(items)) {
    fail(`Expected one ItemList on ${page.route}`);
    return;
  }
  if (!cards.length || items.length !== cards.length
    || (Object.hasOwn(list, 'numberOfItems') && list.numberOfItems !== cards.length)) {
    fail(`ItemList on ${page.route} has ${items.length} entries for ${cards.length} rendered cards`);
  }
  for (const [index, card] of cards.entries()) {
    const item = items[index];
    if (!card.name || item?.['@type'] !== 'ListItem' || item.position !== index + 1
      || normalizeText(String(item.name ?? '')) !== card.name || (card.url && item.url !== card.url)) {
      fail(`ItemList entry ${index + 1} does not match the rendered card on ${page.route}: ${card.name || '(missing heading)'}`);
    }
  }
}

function countRenderedIds(html, id) {
  const pattern = new RegExp(`<[a-z][^<>]*\\sid="${escapeRegex(id)}"(?=[\\s>])`, 'gi');
  return [...html.matchAll(pattern)].length;
}

function checkCatalogAndCaseContracts() {
  const casesPage = auditedPages.get('/cases/');
  const catalog = auditedPages.get('/products/');
  if (!casesPage || !catalog) return;

  const casesHtml = getRenderedMarkup(casesPage.html);
  const catalogHtml = getRenderedMarkup(catalog.html);
  const galleryCards = getArticles(casesHtml, 'case-card');
  checkItemListParity(casesPage, galleryCards.map(([, , body]) => ({ name: getTagTexts(body, 'h3')[0] })));

  const catalogCards = getArticles(catalogHtml, 'product-card');
  checkItemListParity(catalog, catalogCards.map(([, attributes, body]) => {
    const id = attributes.match(/\sid="([^"]+)"/)?.[1];
    const productRoute = legacyMap[id];
    const url = `${SITE_URL}${productRoute}`;
    if (!productRoute || !getLinkUrls(body, catalog.route).some(link => link.href === url)) {
      fail(`Catalog card ${id || '(missing ID)'} must link to its canonical product page`);
    }
    return { name: getTagTexts(body, 'h3')[0], url };
  }));

  const comparison = catalogHtml.match(/<section\b[^>]*\sid="compare-by-space"[^>]*>([\s\S]*?)<\/section>/i)?.[1] || '';
  const scenarios = getArticles(comparison);
  if (scenarios.length !== 5) fail(`Expected five rendered comparison scenarios on ${catalog.route}; found ${scenarios.length}`);

  // These public fragments are destinations of the comparison links.
  const features = {
    'sanchong-s-fold': 'P003',
    'banqiao-roller': 'P005',
    'zhonghe-aluminum': 'P006',
  };
  const linkedFeatures = new Set();
  for (const [, , body] of scenarios) {
    const links = getLinkUrls(body, catalog.route);
    const name = getTagTexts(body, 'h3')[0] || '(missing heading)';
    const candidateIds = Object.entries(legacyMap)
      .filter(([, productRoute]) => links.some(link => link.href === `${SITE_URL}${productRoute}`))
      .map(([productId]) => productId);
    const estimateIds = links.filter(link => link.origin === SITE_URL && link.pathname === '/calculator/')
      .map(link => link.searchParams.get('product'));
    if (candidateIds.length !== 2 || estimateIds.length !== 2 || candidateIds.some(id => !estimateIds.includes(id))) {
      fail(`Comparison scenario must link to two products and their estimates on ${catalog.route}: ${name}`);
    }

    const caseLinks = links.filter(link => link.origin === SITE_URL && link.pathname === casesPage.route);
    const id = caseLinks[0]?.hash.slice(1);
    if (caseLinks.length !== 1 || !Object.hasOwn(features, id)) {
      fail(`Comparison scenario must link to a featured case on ${catalog.route}: ${name}`);
      continue;
    }
    linkedFeatures.add(id);
    if (!candidateIds.includes(features[id])) {
      fail(`Comparison scenario linked to #${id} must include the featured curtain among its candidates`);
    }
  }
  const caseArticles = getArticles(casesHtml);
  for (const [id, productId] of Object.entries(features)) {
    const feature = caseArticles.find(([, attributes]) => attributes.match(/\sid="([^"]+)"/)?.[1] === id);
    if (!linkedFeatures.has(id) || countRenderedIds(casesHtml, id) !== 1 || !getTagTexts(feature?.[2] || '', 'h3')[0]) {
      fail(`Expected a linked, unique feature article on ${casesPage.route}#${id}`);
      continue;
    }
    const links = getLinkUrls(feature[2], casesPage.route);
    if (!links.some(link => link.href === `${SITE_URL}${legacyMap[productId]}`)
      || !links.some(link => link.origin === SITE_URL && link.pathname === '/calculator/' && link.searchParams.get('product') === productId)) {
      fail(`Feature ${casesPage.route}#${id} must link to the same product detail and estimate`);
    }
  }

  const guideRoute = '/blog/curtain-price-guide-2026/';
  const estimateId = 'same-size-estimate';
  const guideHtml = getRenderedMarkup(auditedPages.get(guideRoute)?.html || '');
  if (!getLinkUrls(comparison, catalog.route).some(link => link.href === `${SITE_URL}${guideRoute}#${estimateId}`)
    || countRenderedIds(guideHtml, estimateId) !== 1) {
    fail(`Comparison must link to a unique ${guideRoute}#${estimateId} destination`);
  }
}

function checkInternalLinksAndOrphans(sitemapRoutes) {
  const sitemapSet = new Set(sitemapRoutes);
  const inbound = new Map(sitemapRoutes.map(route => [route, new Set()]));
  for (const page of auditedPages.values()) {
    for (const match of page.html.matchAll(/<a\b[^>]*href="([^"]+)"/gi)) {
      const href = decodeHtml(match[1] || '').trim();
      if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:)/i.test(href)) continue;
      let parsed;
      try { parsed = new URL(href, `${SITE_URL}${page.route}`); } catch { fail(`Invalid internal link on ${page.route}: ${href}`); continue; }
      if (`${parsed.protocol}//${parsed.host}` !== SITE_URL) continue;
      if (/^\/(?:_next|api)\//.test(parsed.pathname) || /\.[a-z0-9]{2,6}$/i.test(parsed.pathname)) continue;
      const target = normalizeRoute(parsed.pathname || '/');
      if (/^\/products\/P\d{3}\/$/i.test(target)) fail(`Legacy product link remains on ${page.route}: ${href}`);
      const targetHtml = routeToOutHtml(target);
      if (!fs.existsSync(targetHtml)) fail(`Broken internal link on ${page.route}: ${href} -> ${path.relative(projectRoot, targetHtml)}`);
      if (sitemapSet.has(target) && target !== page.route) inbound.get(target)?.add(page.route);
    }
  }
  for (const route of sitemapRoutes) {
    if (route !== '/' && (inbound.get(route)?.size || 0) === 0) fail(`Orphan sitemap route has no inbound link: ${route}`);
  }
}

function checkSitemapReachability() {
  const sitemapPath = path.join(outDir, 'sitemap.xml');
  const xml = readFileSafe(sitemapPath);
  if (!xml) return [];

  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1].trim());
  if (!urls.length) {
    fail('No <loc> entries found in out/sitemap.xml');
    return [];
  }

  const routes = [];
  for (const url of urls) {
    if (url.includes('/products/P')) {
      fail(`Legacy product URL should not exist in sitemap: ${url}`);
      continue;
    }

    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      fail(`Invalid sitemap URL: ${url}`);
      continue;
    }

    if (`${parsed.protocol}//${parsed.host}` !== SITE_URL) {
      fail(`Unexpected sitemap domain: ${url}`);
      continue;
    }

    const route = normalizeRoute(parsed.pathname || '/');
    const htmlPath = routeToOutHtml(route);
    if (!fs.existsSync(htmlPath)) {
      fail(`Sitemap URL not reachable in out/: ${url} -> ${path.relative(projectRoot, htmlPath)}`);
      continue;
    }

    routes.push(route);
  }

  return routes;
}

function checkRobots() {
  const robotsPath = path.join(outDir, 'robots.txt');
  const robots = readFileSafe(robotsPath);
  if (!robots) return;

  const sitemapLine = `Sitemap: ${SITE_URL}/sitemap.xml`;
  if (!robots.includes(sitemapLine)) {
    fail(`robots.txt missing sitemap line: ${sitemapLine}`);
  }
}

function checkNotFoundMetadata() {
  const htmlPath = path.join(outDir, '404.html');
  const html = readFileSafe(htmlPath);
  if (!html) return;
  assertMatch(html, /<meta[^>]+name="robots"[^>]+content="noindex(?:, nofollow)?"/i, '404 noindex', htmlPath);
  if (/<meta[^>]+name="robots"[^>]+content="index, follow"/i.test(html)) fail('404 page must not inherit index, follow');
  if (/<link[^>]+rel="canonical"/i.test(html)) fail('404 page must not emit a canonical to an indexable route');
}

function checkApacheRouting() {
  const htaccessPath = path.join(outDir, '.htaccess');
  const htaccess = readFileSafe(htaccessPath);
  if (!htaccess) return;
  assertMatch(htaccess, /^[ \t]*ErrorDocument[ \t]+404[ \t]+\/404\.html[ \t]*$/im, 'Apache custom 404 document', htaccessPath);
  if (/^[ \t]*RewriteRule[ \t]+\S+[ \t]+\/index\.html(?:[ \t]|$)/im.test(htaccess)) {
    fail('Apache rules must not rewrite missing URLs to the homepage');
  }

  for (const [legacyId, slugPath] of Object.entries(legacyMap)) {
    const legacyHtmlPath = path.join(outDir, 'products', legacyId, 'index.html');
    const legacyHtml = readFileSafe(legacyHtmlPath);
    if (!legacyHtml) continue;

    const canonical = `${SITE_URL}${slugPath}`;
    const canonicalRegex = new RegExp(
      `<link[^>]+rel="canonical"[^>]+href="${escapeRegex(canonical)}"`,
      'i'
    );
    assertMatch(legacyHtml, canonicalRegex, `legacy canonical for ${legacyId}`, legacyHtmlPath);

    const rewriteRule = `RewriteRule ^products/${legacyId}(?:/index\\.html|/?)$ ${slugPath} [R=301,L]`;
    assertIncludes(htaccess, rewriteRule, `301 explicit-index and directory rule for ${legacyId}`, htaccessPath);
  }
}

function checkGeoFlow(geoRoutes) {
  for (const route of geoRoutes) {
    const areaId = route.replace(/^\/location\//, '').replace(/\/$/, '');
    if (!areaId || areaId === 'location') continue;

    const htmlPath = routeToOutHtml(route);
    const html = readFileSafe(htmlPath);
    if (!html) continue;

    assertMatch(
      html,
      /href="\/location\/"/i,
      `hub backlink for ${route}`,
      htmlPath
    );

    assertMatch(
      html,
      new RegExp(`\\/calculator\\/?\\?[^"<]*area=${escapeRegex(areaId)}`, 'i'),
      `area calculator link for ${route}`,
      htmlPath
    );
  }
}

function checkProductAreaFlow() {
  const productRoutes = [...new Set(Object.values(legacyMap))];
  for (const route of productRoutes) {
    const htmlPath = routeToOutHtml(route);
    const html = readFileSafe(htmlPath);
    if (!html) continue;

    // Flight also exposes React keys. A key derived from href plus an ordinal
    // looks like an extra URL to crawlers even when the rendered href is valid.
    const payloadPath = path.join(path.dirname(htmlPath), 'index.txt');
    for (const [filePath, content] of [[htmlPath, html], [payloadPath, readFileSafe(payloadPath)]]) {
      const flight = content.replaceAll('\\"', '"');
      for (const [, key, href] of flight.matchAll(/\["\$","[^"]+","(\/[^"]+)",\{"href":"([^"]+)"/g)) {
        if (key.startsWith(`${href}-`) && /^\d+$/.test(key.slice(href.length + 1))) {
          fail(`URL-shaped React key ${key} exposed in ${path.relative(projectRoot, filePath)}`);
        }
      }
    }

    assertIncludes(html, '可服務區域快速入口', 'service area quick entry text', htmlPath);
    assertIncludes(html, '直接估價此產品', 'direct product estimate text', htmlPath);
    assertIncludes(html, '前往整體估價頁', 'full calculator text', htmlPath);

    assertMatch(
      html,
      /\/calculator\/?\?[^"<]*product=P\d{3}[^"<]*area=[a-z0-9-]+/i,
      `product+area calculator link for ${route}`,
      htmlPath
    );
  }
}

if (!fs.existsSync(outDir)) {
  fail('out directory not found. Run `npm.cmd run build` first.');
} else {
  const sitemapRoutes = checkSitemapReachability();
  if (!sitemapRoutes.includes('/location/')) {
    fail('sitemap missing /location/ hub route');
  }
  checkRobots();
  checkNotFoundMetadata();
  checkApacheRouting();

  const requiredRoutes = [
    '/',
    '/location/',
    '/products/',
    '/cases/',
    '/products/custom-curtains/',
    '/location/taipei/',
    '/location/sanchong/',
    '/location/xinyi/',
    '/location/banqiao/',
    '/blog/blackout-curtain-guide/',
  ];

  const geoRoutes = sitemapRoutes.filter(
    route => route.startsWith('/location/') && route !== '/location/'
  );
  const productRoutes = sitemapRoutes.filter(
    route => route.startsWith('/products/') && !/^\/products\/P\d{3}\/$/i.test(route)
  );
  const routesToValidate = new Set([...requiredRoutes, ...geoRoutes, ...productRoutes]);
  for (const route of sitemapRoutes) routesToValidate.add(route);
  for (const route of routesToValidate) {
    checkHtmlPage(route);
  }

  checkGeoFlow(geoRoutes);
  checkLocationHubContract(geoRoutes);
  checkProductAreaFlow();
  checkUniqueTitlesAndH1s();
  checkSchemaContracts();
  checkCatalogAndCaseContracts();
  checkInternalLinksAndOrphans(sitemapRoutes);
}

if (errors.length) {
  console.error('SEO check failed:');
  for (const error of errors) {
    console.error(`- ${error}`);
  }
  process.exit(1);
}

console.log('SEO check passed.');
