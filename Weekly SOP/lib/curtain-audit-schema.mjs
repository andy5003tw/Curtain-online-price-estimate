import { load } from 'cheerio';
import { companyId, priceGuide } from './curtain-audit-baseline.mjs';

const types = node => [node?.['@type']].flat().filter(Boolean);
const id = node => typeof node === 'string' ? node : node?.['@id'];
const list = value => value == null ? [] : [value].flat();
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const faqText = value => clean(value).replace(/^[QA]\s*[:：]\s*/i, '');
const normalized = value => clean(value).normalize('NFC');

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}.*)?$/.test(value)) return false;
  const day = new Date(value.slice(0, 10));
  return Number.isFinite(day.getTime()) && day.toISOString().startsWith(value.slice(0, 10))
    && Number.isFinite(Date.parse(value));
}

function visibleFaq($, type) {
  const pairs = $('main details:has(> summary)').toArray().map(el => {
    const item = $(el);
    return [item.children('summary').text(), item.children().not('summary').text()];
  });
  for (const el of $('.about-faq__item, .products-faq__item, .calculator-faq-item').toArray()) {
    pairs.push([$(el).find('h3').first().text(), $(el).find('p').first().text()]);
  }
  if (type === 'article' || type === 'guide') {
    const questions = type === 'article'
      ? $('article h4').filter((_, el) => /^Q\s*[:：]/.test(clean($(el).text())))
      : $('main section').filter((_, el) => $(el).find('h2').first().text().includes('常見')).find('h3');
    for (const el of questions) {
      const heading = $(el).clone();
      heading.children('span').filter((_, badge) => clean($(badge).text()) === 'Q').remove();
      pairs.push([heading.text(), $(el).next('p').text()]);
    }
  }
  return pairs.map(([q, a]) => [faqText(q), faqText(a)]).filter(([q]) => q);
}

function* nodes(value) {
  for (const item of list(value)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    if (item['@type'] || item['@id']) yield item;
    for (const child of Object.values(item)) yield* nodes(child);
  }
}

function primaryNodes(value) {
  return list(value).flatMap(item => item?.['@graph'] ? primaryNodes(item['@graph']) : [item]);
}

function auditFaq($, type, faq, pathname, add) {
  const visible = visibleFaq($, type);
  const questions = faq.flatMap(node => list(node.mainEntity));
  const marked = new Map();
  for (const question of questions) {
    const name = faqText(question?.name);
    const answer = typeof question?.acceptedAnswer?.text === 'string'
      ? faqText(load(question.acceptedAnswer.text, {}, false).root().text()) : '';
    if (!name || !answer || !types(question).includes('Question') || !types(question?.acceptedAnswer).includes('Answer')) {
      add('error', 'schema-vocabulary', 'FAQPage 的 Question／Answer 缺少有效題目或答案。');
      continue;
    }
    if (marked.has(name)) add('error', 'schema-consistency', 'FAQ 標記題目重複「' + name + '」。');
    marked.set(name, answer);
  }
  for (const [name, answer] of marked) {
    if (!visible.some(([q, a]) => q === name && a === answer)) {
      add('error', 'schema-consistency', 'FAQ 可見問答和 JSON-LD 不一致「' + name + '」。');
    }
  }
  for (const [name] of visible) {
    if (!marked.has(name)) add('error', 'schema-consistency', '可見 FAQ 缺少題目的 JSON-LD「' + name + '」。');
  }
  if (pathname === priceGuide && visible.length !== 9) {
    add('warning', 'schema-consistency', '價格指南 FAQ 現有 ' + visible.length + ' 題，12/10 基準為九題。');
  }
  return { visible: visible.length, marked: questions.length, matched: visible.filter(([q, a]) => marked.get(q) === a).length };
}

export function auditSchema({ $, url, type, title, description, h1, images, add }) {
  const page = new URL(url);
  const roots = [];
  let scripts = 0;
  let parsed = 0;
  for (const el of $('script[type="application/ld+json" i]').toArray()) {
    scripts += 1;
    try {
      const payload = JSON.parse($(el).text());
      parsed += 1;
      const entries = list(payload);
      if (!entries.length || entries.some(item => !item || typeof item !== 'object' || Array.isArray(item))) {
        add('error', 'schema-vocabulary', 'JSON-LD 根節點須是實體、@graph 或實體陣列。');
        continue;
      }
      if (entries.some(item => !list(item['@context']).some(context => /^https?:\/\/schema\.org\/?$/.test(String(context))))) {
        add('error', 'schema-vocabulary', 'JSON-LD 缺少 Schema.org @context。');
      }
      roots.push(...primaryNodes(entries));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      add('error', 'schema-syntax', '第 ' + scripts + ' 段 JSON-LD 無法解析。');
    }
  }
  if (!scripts) add('error', 'schema-syntax', '找不到 JSON-LD。');

  const all = [...nodes(roots)];
  const ofType = name => roots.filter(node => types(node).includes(name));
  const find = (name, entityId) => ofType(name).find(node => !entityId || id(node) === entityId);
  const vocabulary = [...new Set(all.flatMap(types))].sort();
  const definitions = new Map();
  for (const node of roots.filter(node => node?.['@id'] && node?.['@type'])) {
    if (definitions.has(id(node))) add('error', 'schema-consistency', '同頁重複定義實體 ' + id(node) + '。');
    definitions.set(id(node), node);
  }
  for (const node of all) {
    const identifier = node['@id'];
    if (identifier && identifier !== companyId && !absoluteProjectUrl(identifier, page.origin)) {
      add('error', 'schema-vocabulary', 'JSON-LD @id 必須為正式站 URL 或既有宏森公司 @id「' + identifier + '」。');
    }
    if (node.url && types(node).some(name => ['Service', 'WebPage', 'Article', 'Blog', 'BlogPosting', 'WebSite'].includes(name))
      && !absoluteProjectUrl(node.url, page.origin)) {
      add('error', 'schema-vocabulary', 'JSON-LD 實體 url 未使用正式站絕對網址。');
    }
    for (const value of [...list(node.image), ...list(node.contentUrl).filter(() => types(node).includes('ImageObject'))]) {
      const image = typeof value === 'string' ? value : value?.contentUrl ?? value?.url;
      if (!image || !absoluteProjectUrl(image, page.origin)) {
        add('error', 'schema-vocabulary', 'JSON-LD 圖片須使用正式站絕對網址。');
      } else {
        images.push({ url: new URL(image).href, role: 'schema' });
      }
    }
  }
  const faq = auditFaq($, type, ofType('FAQPage'), page.pathname, add);
  const bread = find('BreadcrumbList');
  if (bread) {
    const crumbs = list(bread.itemListElement);
    if (crumbs.length < 2 || crumbs.some((item, i) => item.position !== i + 1 || !types(item).includes('ListItem')
      || !absoluteProjectUrl(id(item.item), page.origin)) || id(crumbs.at(-1)?.item) !== url) {
      add('error', 'schema-consistency', 'BreadcrumbList 順序、網址或目前頁面不一致。');
    }
  }

  const company = find('LocalBusiness', companyId) ?? find('Organization', companyId);
  if (!company || !String(company.name ?? '').includes('宏森')) {
    add('error', 'schema-consistency', '同頁缺少以共用 @id 宣告的宏森公司實體。');
  }
  if (type === 'home') {
    const website = find('WebSite', url + '#website');
    if (!website || website.url !== url || id(website.publisher) !== companyId) {
      add('error', 'schema-consistency', '首頁 WebSite 識別碼、網址或公司引用不一致。');
    }
  }

  const service = find('Service', url + '#service');
  if (type === 'product' || type === 'geo') {
    const pageServices = ofType('Service').filter(node => node.url === url || id(node) === url + '#service');
    if (!service || pageServices.length !== 1 || service.url !== url || id(service.provider) !== companyId
      || !service.name || !service.description || !service.image || !bread) {
      add('error', 'schema-consistency', 'Service 的 #service、網址、服務說明、圖片、公司引用或麵包屑不一致。');
    }
    if (!find('FAQPage')) add('error', 'schema-vocabulary', '款式及地區頁須有與可見問答對應的 FAQPage。');
    if (type === 'product') {
      const webPage = find('WebPage', url + '#webpage');
      if (!webPage || webPage.url !== url || id(webPage.isPartOf) !== page.origin + '/#website'
        || id(webPage.mainEntity) !== url + '#service' || id(service?.mainEntityOfPage) !== url + '#webpage'
        || id(bread) !== url + '#breadcrumb' || id(webPage.breadcrumb) !== id(bread) || normalized(webPage.name) !== normalized(h1)) {
        add('error', 'schema-consistency', '產品 WebPage、Service、WebSite、H1 或 BreadcrumbList 關聯不一致。');
      }
      const image = typeof service?.image === 'string' ? service.image : service?.image?.url;
      if (!absoluteProjectUrl(image, page.origin) || !images.some(item => item.role === 'main' && item.url === new URL(image).href)) {
        add('error', 'schema-consistency', 'Service 圖片應對應頁面顯示的主圖。');
      }
    } else {
      const expected = /^\/location\/(taipei|new-taipei)\/$/.test(page.pathname) ? 'City' : 'AdministrativeArea';
      const area = service?.areaServed;
      if (!types(area).includes(expected) || !area?.name || !h1?.includes(area.name)) {
        add('error', 'schema-consistency', 'Service.areaServed 類型或地區名稱與 H1 不一致。');
      }
    }
  }
  if (['product', 'geo'].includes(type) && all.some(node => types(node).some(name => ['Product', 'Offer', 'AggregateOffer'].includes(name))
    || ['offers', 'price', 'availability'].some(key => Object.hasOwn(node, key)))) {
    add('error', 'schema-eligibility', '依丈量報價的服務出現 Product、固定報價或庫存標記。');
  }
  if (all.some(node => types(node).some(name => ['Review', 'AggregateRating'].includes(name))
    || ['review', 'aggregateRating'].some(key => Object.hasOwn(node, key)))) {
    add('error', 'schema-eligibility', '出現未附本站可核實來源的評價標記。');
  }

  const article = find('Article', url + '#article');
  if (type === 'article') {
    const dates = $('main time[datetime]').map((_, el) => $(el).attr('datetime')).get();
    if (!article || ofType('Article').length !== 1 || article.url !== url || id(article.mainEntityOfPage) !== url
      || id(article.publisher) !== companyId || !bread) {
      add('error', 'schema-consistency', 'Article 的 #article、頁面網址、麵包屑或發布者引用不一致。');
    }
    if (article) {
      if (!validDate(article.datePublished) || (article.dateModified && !validDate(article.dateModified))
        || article.datePublished !== dates[0] || (article.dateModified ?? null) !== (dates[1] ?? null)
        || (article.dateModified && Date.parse(article.dateModified) < Date.parse(article.datePublished))) {
        add('error', 'schema-consistency', '文章的 Schema 發布及更新日期和可見日期不一致。');
      }
      if (normalized(article.headline) !== normalized(h1) || normalized(article.description) !== normalized(description)
        || !clean(title).includes(clean(article.headline))) {
        add('error', 'schema-consistency', 'Article 標題或摘要和頁面資料不一致。');
      }
      if (!images.some(item => item.role === 'main' && item.url === article.image)) {
        add('error', 'schema-consistency', 'Article 圖片和可見封面不一致。');
      }
    }
  }
  const blog = find('Blog');
  if (type === 'blog' && blog?.url !== url) add('error', 'schema-consistency', '知識總覽缺少 Blog 或正式網址不一致。');

  return {
    scripts, parsed, types: vocabulary, faq,
    serviceId: service ? id(service) : null,
    article: article ? { id: id(article), datePublished: article.datePublished, dateModified: article.dateModified ?? null, publisher: id(article.publisher) } : null,
    blogPosts: list(blog?.blogPost).map(post => ({ id: id(post), url: post?.url, type: post?.['@type'] })),
    validator: 'unchecked',
  };
}

function absoluteProjectUrl(value, origin) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.origin === origin && !url.username && !url.password;
  } catch {
    return false;
  }
}
