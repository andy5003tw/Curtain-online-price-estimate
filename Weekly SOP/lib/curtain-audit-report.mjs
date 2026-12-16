const labels = {
  'schema-syntax': 'JSON-LD 語法', 'schema-vocabulary': 'Schema 語彙', 'schema-consistency': '可見資料與實體一致性',
  'schema-eligibility': 'Google 展示條件', 'google-index': 'Google 索引', http: 'HTTP', indexing: '索引指令',
  robots: 'robots.txt', sitemap: 'Sitemap', canonical: 'Canonical', content: '內容與 GEO', images: '圖片',
  redirects: '301 導向', estimate: '估價', 'internal-links': '內鏈',
};
const sources = { public: '公開 HTTP', local: '本機匯出', google: 'Google 已索引版本' };
const status = { checked: '已查', unchecked: '待查', failed: '異常' };
const pageTypes = { product: '款式服務', geo: '地區服務', article: '知識文章', guide: '選購指南', blog: '知識總覽', home: '首頁', page: '站內頁面' };
const esc = value => String(value ?? '—').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const line = (name, value) => '<dt>' + esc(name) + '</dt><dd>' + esc(value) + '</dd>';
const info = (items) => '<dl>' + items.join('') + '</dl>';
const section = (title, body, open = false) => '<details' + (open ? ' open' : '') + '><summary>' + esc(title) + '</summary><div class="section">' + body + '</div></details>';
const pathList = values => values.length ? '<ul>' + values.map(value => '<li>' + esc(value) + '</li>').join('') + '</ul>' : '<p>無</p>';

export function renderSiteHealth(result) {
  const { issues, checks, inspections, local, structuredData: schema, redirects, missingPage, images, sitemap, robots, manual, productSnippets } = result;
  const metrics = info([
    line('正式 Sitemap', sitemap.count === null ? '待查' : sitemap.count + ' 個網址'),
    line('公開 HTTP 200', checks.filter(check => check.http === 200).length + ' / ' + checks.length),
    line('舊址單跳 301', redirects.filter(item => item.status === 'checked').length + ' / ' + redirects.length),
    line('無效網址', 'HTTP ' + (missingPage.http ?? '待查')),
    line('網站異常', issues.filter(issue => issue.severity === 'error').length),
    line('重要提醒', issues.filter(issue => issue.severity === 'warning').length),
    line('Google 已查／待查', inspections.filter(item => item.status === 'checked').length + '／' + inspections.filter(item => item.status === 'unchecked').length),
    line('本機匯出', status[local.status] + ' ' + local.checks.length + ' 頁'),
  ]);
  const issueRows = issues.map(issue => '<li><strong>' + esc(issue.severity === 'error' ? '異常' : '提醒') + ' · '
    + esc(labels[issue.category] ?? issue.category) + ' · ' + esc(sources[issue.source]) + '</strong><p>' + esc(issue.message)
    + '</p><small>' + esc(issue.url) + '</small></li>').join('');
  const checkRows = checks.map(check => section(check.url, info([
    line('HTTP', check.http ?? '待查'),
    line('頁面型態', pageTypes[check.page?.type]),
    line('Title', check.page?.title), line('摘要', check.page?.description),
    line('H1', check.page?.h1), line('首屏答案', check.page?.answer || '—'),
    line('Canonical', check.page?.canonical?.join('、')), line('og:url', check.page?.ogUrl),
    line('lastmod', check.lastmod),
    line('Googlebot 可擷取', check.robotsAllowed == null ? '待查' : check.robotsAllowed ? '可' : '遭拒'),
    line('noindex', check.page ? (check.page.noindex ? '有' : '無') : '待查'),
    line('站內連結', check.page?.links?.length), line('地區', check.page?.area),
    line('Schema 類型', check.page?.schema?.types.join('、')),
    line('JSON-LD 已解析／總數', check.page?.schema ? check.page.schema.parsed + '／' + check.page.schema.scripts : null),
    line('FAQ 可見／標記／一致', check.page?.schema ? [check.page.schema.faq.visible, check.page.schema.faq.marked, check.page.schema.faq.matched].join('／') : null),
    line('Service @id', check.page?.schema?.serviceId), line('Article @id', check.page?.schema?.article?.id),
    line('發布者', check.page?.schema?.article?.publisher),
    line('發布日期', check.page?.schema?.article?.datePublished), line('更新日期', check.page?.schema?.article?.dateModified),
  ]) + (check.page?.estimateLinks?.length ? '<h4>估價入口</h4>' + pathList(check.page.estimateLinks) : '')
    + (check.page?.gallery?.length ? '<h4>圖集與說明</h4>' + pathList(check.page.gallery.map(item => [item.url, item.alt, item.caption].filter(Boolean).join(' · '))) : '')
    + (check.page?.claims?.length ? '<h4>待人工核對的材料說法</h4>' + pathList(check.page.claims.flatMap(item => item.evidence)) : ''))).join('');
  const inspectionRows = inspections.map(item => section(status[item.status] + ' · ' + item.url, info([
    line('抽查原因', item.reasons?.join('、') || '—'), line('待查原因', item.reason),
    line('Google canonical', item.googleCanonical), line('業主 canonical', item.userCanonical),
    line('最近擷取', item.lastCrawlTime), line('索引狀態', item.coverageState ?? item.verdict),
    line('抓取結果', item.pageFetchState), line('Google 索引中的複合式搜尋結果', item.richResults?.items.map(type => type.type + ' ' + type.itemCount + ' 項').join('、')),
  ]))).join('');
  const p006 = checks.find(check => check.url.endsWith('/products/aluminum-blinds/'));
  const appearanceDetails = productSnippets.appearance.map(item => section(item.name + ' ' + item.startDate + ' 至 ' + item.endDate, info([
    line('狀態', status[item.status]), line('證據', item.reason), line('第一步辨識外觀', item.availableTypes.join('、') || '—'),
    line('全站點擊', item.total?.clicks), line('全站曝光', item.total?.impressions),
  ]) + pathList(item.pages.map(row => row.id + ' · ' + row.url + ' · 點擊 ' + (row.clicks ?? '未知') + ' ／曝光 ' + (row.impressions ?? '未知'))))).join('');
  const p006Images = p006 ? p006.page?.images.filter(item => ['main', 'gallery', 'og', 'twitter'].includes(item.role)) ?? [] : [];
  return '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<title>窗簾線上估價網站巡檢</title><style>'
    + 'html{color-scheme:light}body{margin:0;background:#f6f7f7;color:#182625;font:16px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}'
    + 'main{max-width:78rem;margin:auto;padding:clamp(.75rem,3vw,2rem)}h1{line-height:1.2}p,ul{margin:.4rem 0 .8rem}'
    + 'details{background:white;border:1px solid #ccd6d5;border-radius:.5rem;margin:.6rem 0;min-width:0}'
    + 'summary{padding:.65rem .9rem;font-weight:650;cursor:pointer}.section{padding:.15rem .85rem .8rem}'
    + 'dl{display:grid;grid-template-columns:minmax(7rem,1fr) minmax(0,3fr);margin:.6rem 0;gap:.35rem .7rem}'
    + 'dt{font-weight:650}dd{min-width:0;margin:0}li{margin:.3rem 0}a{color:#084e5c}small{font-size:.9rem}'
    + '@media(max-width:450px){dl{grid-template-columns:minmax(0,1fr);gap:.15rem}dd{margin-bottom:.42rem}ul{padding-left:1.2rem}}'
    + '</style></head><body><main><header><h1>網站與索引巡檢</h1><p>' + esc(result.base) + ' · ' + esc(result.completedAt) + '</p>'
    + '<p><a href="site-health.json">下載逐項 JSON 證據</a></p></header>' + metrics
    + section('異常與提醒', issueRows ? '<ul>' + issueRows + '</ul>' : '<p>本次檢查未發現異常或提醒。</p>', true)
    + section('全站技術與網址變化', info([
      line('Sitemap HTTP', sitemap.http), line('robots.txt HTTP', robots.http),
      line('robots.txt 有宣告本站 Sitemap', robots.sitemapDeclared == null ? '待查' : robots.sitemapDeclared ? '有' : '沒有'),
      line('12/10 正式網址基準', result.baseline.pages), line('12/10 舊址導向基準', result.baseline.redirects),
      line('404 分享圖', missingPage.page?.socialImages?.map(item => item.url).join('、')),
      line('404 noindex', missingPage.page ? (missingPage.page.noindex ? '有' : '無') : '待查'),
    ]) + '<h4>新增網址</h4>' + pathList(sitemap.added) + '<h4>消失網址</h4>' + pathList(sitemap.removed)
    + section('舊址實際導向終點', pathList(redirects.map(item => item.chain.map(hop => 'HTTP ' + hop.http + ' ' + hop.url).join(' → ')))))
    + section('正式站逐頁資料與 Schema', info([
      line('已檢查頁面', schema.sampledPages), line('JSON-LD 語法通過／總數', schema.parsedScripts + '／' + schema.scripts),
      line('產品 Service 已識別／基準', schema.products + '／' + result.baseline.products),
      line('Article 已識別／基準', schema.articles + '／' + result.baseline.articles),
      line('文章 FAQ 一致／基準', schema.articleFaqs + '／' + result.baseline.articleFaqs),
      line('外部驗證工具', 'Schema.org Validator 及 Google Rich Results Test 本次待查。'),
    ]) + checkRows)
    + section('本機靜態匯出', info([line('狀態', status[local.status]), line('原因', local.reason)])
    + pathList(local.checks.map(item => item.url + ' · ' + status[item.status] + ' · Canonical ' + (item.canonical?.join('、') ?? '—')
      + ' · JSON-LD ' + (item.schema ? item.schema.parsed + '／' + item.schema.scripts : '待查'))))
    + section('Google 已索引版本 · URL Inspection', inspectionRows || '<p>無可抽查網址。</p>')
    + section('產品摘要', info([
      line('GSC 增強功能總表', productSnippets.enhancements.reason), line('URL Inspection', productSnippets.inspection.reason),
      line('展示條件', '丈量報價頁使用 Service。Google 產品摘要需依產品摘要結構化資料規格核對資格。'),
    ]) + '<p><a href="https://developers.google.com/search/docs/appearance/structured-data/product-snippet">Google 產品摘要規格</a> · '
    + '<a href="' + esc(productSnippets.method) + '">Google 搜尋外觀兩步查詢</a></p>' + appearanceDetails)
    + section('圖片與估價入口', info([
      line('公開圖片已查／總數', images.filter(item => item.status === 'checked').length + '／' + images.length),
      line('公開估價連結 HTTP 200／總數', result.estimates.filter(item => item.http === 200).length + '／' + result.estimates.length),
      line('P006 人工看圖', manual.images), line('材料說法', manual.claims), line('裝置與互動', manual.estimate),
    ]) + section('P006 主圖、分享圖與圖集', pathList(p006Images.map(item => [item.role, item.url, item.alt, item.caption].filter(Boolean).join(' · '))))
    + section('圖片 HTTP 與實際尺寸', pathList(images.map(item => item.url + ' · ' + status[item.status] + ' · '
      + (item.width ? item.width + ' × ' + item.height : item.reason ?? '—'))))
    + section('公開估價連結回應', pathList(result.estimates.map(item => item.url + ' · HTTP ' + (item.http ?? '待查')))))
    + '</main></body></html>';
}
