import { load } from 'cheerio';
import { caseProducts, priceGuide, productPaths } from './curtain-audit-baseline.mjs';
import { auditSchema } from './curtain-audit-schema.mjs';

const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
export const normalizedPath = value => value.endsWith('/') ? value : value + '/';

export function sameOrigin(value, base) {
  try {
    const url = new URL(value, base);
    return url.origin === new URL(base).origin && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function resolveUrl(value, base) {
  if (!value || !value.trim()) return null;
  try {
    const url = new URL(value, base);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function pageType(pathname) {
  if (pathname === '/') return 'home';
  if (/^\/products\/[^/]+\/$/.test(pathname)) return 'product';
  if (/^\/location\/[^/]+\/$/.test(pathname)) return 'geo';
  if (/^\/blog\/[^/]+\/$/.test(pathname)) return 'article';
  if (/^\/curtain\/[^/]+\/$/.test(pathname)) return 'guide';
  return pathname === '/blog/' ? 'blog' : 'page';
}

export function robotsRules(body) {
  const groups = [];
  const sitemaps = [];
  let group;
  for (const line of body.split(/\r?\n/)) {
    const [, field, rawValue] = line.match(/^\s*([\w-]+)\s*:\s*([^#]*)/) ?? [];
    const value = rawValue?.trim();
    if (!value) continue;
    if (field.toLowerCase() === 'sitemap') sitemaps.push(value);
    if (field.toLowerCase() === 'user-agent') {
      if (!group || group.rules.length) {
        group = { agents: [], rules: [] };
        groups.push(group);
      }
      group.agents.push(value.toLowerCase());
    }
    if (group && /^(?:allow|disallow)$/i.test(field) && value.startsWith('/')) {
      const pattern = value.replace(/[$]$/, '').split('*')
        .map(part => part.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&')).join('.*');
      group.rules.push({
        allow: /^allow$/i.test(field),
        length: value.length,
        pattern: new RegExp('^' + pattern + (value.endsWith('$') ? '$' : '')),
      });
    }
  }
  const ruleAllows = (url, agent) => {
    const specific = groups.filter(group => group.agents.includes(agent));
    const applicable = specific.length ? specific : groups.filter(group => group.agents.includes('*'));
    const { pathname, search } = new URL(url);
    const matching = applicable.flatMap(group => group.rules).filter(rule => rule.pattern.test(pathname + search));
    matching.sort((left, right) => right.length - left.length || Number(right.allow) - Number(left.allow));
    return matching[0]?.allow ?? true;
  };
  return { sitemaps, allows: (url, agent = 'googlebot') => ruleAllows(url, agent) };
}

function modelLink(element, $, url) {
  return sameOrigin($(element).attr('href') ?? '_invalid', url);
}

function shareImages($, url, images, add) {
  const origin = new URL(url).origin;
  const descriptors = [];
  for (const type of ['og', 'twitter']) {
    const selector = type === 'og' ? 'property' : 'name';
    const read = field => clean($('meta[' + selector + '="' + type + ':' + field + '" i]').first().attr('content'));
    const source = read('image');
    const absolute = source && resolveUrl(source);
    const width = read('image:width');
    const height = read('image:height');
    if (!absolute || absolute.origin !== origin) {
      add('error', 'images', type + ' 分享圖須使用本站絕對網址。');
      continue;
    }
    if (type === 'og' && (!(Number(width) > 0) || !(Number(height) > 0))) {
      add('warning', 'images', 'OG 分享圖缺少有效的宣告寬高。');
    }
    const item = { url: absolute.href, role: type, width: Number(width) || null, height: Number(height) || null, alt: read('image:alt') };
    descriptors.push(item);
    images.push(item);
  }
  return descriptors;
}

export function pageEvidence(html, url, { indexingHeader = '', expected404 = false, add }) {
  const $ = load(html);
  $('script:not([type="application/ld+json"]), style, template, [hidden], [aria-hidden="true"]').remove();
  const { pathname } = new URL(url);
  const type = pageType(pathname);
  const titles = $('title').map((_, el) => clean($(el).text())).get();
  const h1s = $('h1').map((_, el) => clean($(el).text())).get();
  const canonical = $('link[rel~="canonical" i]').map((_, el) => $(el).attr('href')).get();
  const ogUrl = $('meta[property="og:url" i]').first().attr('content') ?? null;
  const description = clean($('meta[name="description" i]').first().attr('content'));
  const answer = clean($('main [data-ai-answer="true"]').first().text());
  const robots = [
    ...$('meta[name="robots" i],meta[name="googlebot" i]').map((_, el) => clean($(el).attr('content'))).get(),
    indexingHeader,
  ].filter(Boolean);
  const noindex = robots.some(rule => /(?:^|[\s,:])(?:noindex|none)(?:$|[\s,;])/i.test(rule));
  const title = titles[0] ?? '';
  const h1 = h1s[0] ?? '';
  const images = [];
  const socialImages = shareImages($, url, images, add);
  if (expected404) {
    if (!noindex) add('error', 'indexing', '404 錯誤頁缺少 noindex。');
    return { type: '404', title, h1, noindex, canonical, socialImages, images };
  }

  if (noindex) add('error', 'indexing', '可索引頁出現 noindex。');
  if (canonical.length !== 1 || canonical[0] !== url) add('error', 'canonical', 'Canonical 應唯一且指向 ' + url + '。');
  if (ogUrl !== url) add('error', 'canonical', 'og:url 與正式網址不一致。');
  if (titles.length !== 1 || !title || !description || h1s.length !== 1 || !h1) {
    add('error', 'content', '請核對單一且有文字的 Title、頁面摘要與 H1。');
  }
  if (/找不到頁面|page not found|404 not found/i.test(title + ' ' + h1)) {
    add('error', 'content', 'HTTP 200 頁面顯示找不到頁面。');
  }
  if (['home', 'product', 'geo'].includes(type) && !answer) add('warning', 'content', '缺少標記的首屏答案。');
  const content = clean($('main').text());
  if (content.length < 200) add('warning', 'content', '主要內容過短，請複核頁面是否完整。');
  if (!clean($('body').text()).includes('宏森')) add('warning', 'content', '可見頁面缺少宏森品牌名稱。');

  const mainImage = type === 'product' ? $('.product-hero-grid img').first()
    : type === 'article' ? $('article img').first() : $('main img').first();
  const gallery = [];
  const hasMainImage = mainImage.length > 0;
  if (['product', 'article'].includes(type) && !hasMainImage) add('error', 'images', '找不到主圖或文章封面。');
  $('main img').each((_, el) => {
    const img = $(el);
    const src = resolveUrl(img.attr('src'), url);
    const alt = img.attr('alt');
    const galleryItem = img.closest('.gallery-item, figure');
    const role = mainImage.is(el) ? 'main' : galleryItem.length ? 'gallery' : 'inline';
    const caption = galleryItem.length ? clean(galleryItem.find('figcaption, p').last().text()) : null;
    if (!src && role !== 'inline') add('error', 'images', '主圖、封面或圖集缺少可核對的檔案網址。');
    if (alt === undefined || (['main', 'gallery'].includes(role) && !clean(alt))) {
      add('warning', 'images', '圖片缺少 ALT' + (src ? '「' + src.pathname + '」' : '') + '。');
    }
    if (src) images.push({ url: src.href, role, alt, caption });
    if (role === 'gallery') gallery.push({ url: src?.href ?? null, alt: alt ?? null, caption });
  });
  $('main source[srcset], main img[srcset]').each((_, el) => {
    for (const candidate of ($(el).attr('srcset') ?? '').split(',')) {
      const src = resolveUrl(candidate.trim().split(/\s+/)[0], url);
      if (src) images.push({ url: src.href, role: 'responsive' });
    }
  });
  $('main [style*="url("]').each((_, el) => {
    for (const matched of $(el).attr('style').matchAll(/url\(["']?([^)"']+)["']?\)/gi)) {
      const src = resolveUrl(matched[1], url);
      if (src) images.push({ url: src.href, role: 'background' });
    }
  });
  if (pathname === '/products/aluminum-blinds/' && (gallery.length < 4 || gallery.some(item => !item.caption))) {
    add('warning', 'images', 'P006 請複核四張圖集及可見實景說明。');
  }

  const links = $('main a[href]').toArray().map(el => modelLink(el, $, url)).filter(Boolean).map(url => url.href);
  const productId = [...productPaths].find(([, route]) => route === pathname)?.[0];
  const calculate = links.map(link => new URL(link)).filter(link => normalizedPath(link.pathname) === '/calculator/');
  const estimateLinks = [...new Set(calculate.map(link => link.href))];
  if (productId && !calculate.some(link => link.searchParams.get('product') === productId)) {
    add('error', 'estimate', '缺少預選 ' + productId + ' 的估價入口。');
  }
  const area = type === 'geo' ? pathname.split('/')[2] : null;
  if (area && !calculate.some(link => link.searchParams.get('area') === area)) {
    add('warning', 'estimate', '地區頁缺少預選服務區域 ' + area + ' 的估價連結。');
  }

  const linkGroup = el => $(el).find('a[href]').toArray().map(anchor => modelLink(anchor, $, url)).filter(Boolean);
  const scenarios = $('#compare-by-space article').toArray().map(el => {
    const targets = linkGroup(el);
    const productIds = [...productPaths].filter(([, path]) => targets.some(target => target.pathname === path)).map(([id]) => id);
    const estimateIds = targets.filter(target => normalizedPath(target.pathname) === '/calculator/').map(target => target.searchParams.get('product'));
    const features = targets.filter(target => target.pathname === '/cases/').map(target => target.hash.slice(1));
    const name = clean($(el).find('h3').first().text());
    if (!name || productIds.length !== 2 || estimateIds.length !== 2 || productIds.some(id => !estimateIds.includes(id))
      || features.length !== 1 || !productIds.includes(caseProducts.get(features[0]))) {
      add('error', 'estimate', '選款情境缺少對應的兩項款式、預選估價或實景案例「' + name + '」。');
    }
    return { name, productIds, estimateIds, features };
  });
  if (pathname === '/products/' && (scenarios.length !== 5 || !links.includes(new URL(priceGuide + '#same-size-estimate', url).href))) {
    add('error', 'estimate', '產品總覽缺少五種選款情境或同尺寸比較入口。');
  }
  const cases = [];
  if (pathname === '/cases/') {
    for (const [fragment, id] of caseProducts) {
      const item = $('article[id="' + fragment + '"]');
      const targets = linkGroup(item);
      const product = targets.find(link => link.pathname === productPaths.get(id));
      const estimate = targets.find(link => normalizedPath(link.pathname) === '/calculator/' && link.searchParams.get('product') === id);
      if (item.length !== 1 || !product || !estimate) add('error', 'estimate', '精選實景 #' + fragment + ' 缺少同款商品或預選估價。');
      cases.push({ fragment, product: product?.href ?? null, estimate: estimate?.href ?? null });
    }
  }
  const claims = [];
  const candidates = $('main h1, main h2, main h3, main p, main li, main summary, main td')
    .map((_, el) => clean($(el).text())).get();
  for (const phrase of ['防焰', '抗菌', '隔熱', '防水']) {
    const texts = [...new Set(candidates.filter(line => line.includes(phrase)))].slice(0, 2);
    if (texts.length) claims.push({ phrase, evidence: texts.map(line => line.slice(0, 220)) });
  }

  const schema = auditSchema({ $, url, type, title, description, h1, images, add });
  return {
    type, title, description, h1, answer, canonical, ogUrl, noindex, socialImages, robots,
    images, gallery, links: [...new Set(links)], estimateLinks, cases, scenarios, claims, schema,
    fragments: $('main [id]').map((_, el) => $(el).attr('id')).get(), area,
  };
}
