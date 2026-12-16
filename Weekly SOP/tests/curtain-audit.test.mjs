import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { load } from 'cheerio';
import sharp from 'sharp';
import { auditSite } from '../lib/curtain-audit.mjs';
import { companyId, priceGuide } from '../lib/curtain-audit-baseline.mjs';
import { robotsRules } from '../lib/curtain-audit-page.mjs';

function jsonLd(payload) {
  return '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', ...payload }) + '</script>';
}

function page(origin, pathname, title, meta, body) {
  return '<!doctype html><html lang="zh-Hant"><head>'
    + '<title>' + title + '</title><meta name="description" content="可見的文章摘要">'
    + '<link rel="canonical" href="' + origin + pathname + '"><meta property="og:url" content="' + origin + pathname + '">'
    + '<meta property="og:image" content="' + origin + '/cover.png"><meta property="og:image:width" content="1200">'
    + '<meta property="og:image:height" content="630"><meta name="twitter:image" content="' + origin + '/cover.png">' + meta
    + jsonLd({ '@type': 'LocalBusiness', '@id': companyId, name: '宏森開發' }) + '</head><body><main><h1>' + title + '</h1>'
    + '<p>宏森窗簾・' + '依實際尺寸估價及有條件的選材。'.repeat(20) + '</p>' + body + '</main></body></html>';
}

test('離線巡檢可抓到刻意改錯的 FAQ，修正後核對可見文字與 Google 回應', async t => {
  const root = await mkdtemp(join(tmpdir(), 'curtain-weekly-audit-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cover = await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#123456' } }).png().toBuffer();
  let broken = true;
  let base;
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, base);
    response.setHeader('content-type', 'text/html; charset=utf-8');
    if (pathname === '/sitemap.xml') {
      response.end('<urlset><url><loc>' + base + '/blog/</loc><lastmod>2026-12-10</lastmod></url>'
        + '<url><loc>' + base + priceGuide + '</loc><lastmod>2026-12-10</lastmod></url></urlset>');
      return;
    }
    if (pathname === '/robots.txt') {
      response.end('User-agent: *\nDisallow: /private/\nSitemap: ' + base + '/sitemap.xml\n');
      return;
    }
    if (pathname === '/cover.png') {
      response.setHeader('content-type', 'image/png');
      response.end(cover);
      return;
    }
    if (pathname === '/blog/') {
      response.end(page(base, pathname, '知識文章一覽', jsonLd({
        '@type': 'Blog', url: base + pathname,
        blogPost: [{ '@type': 'BlogPosting', '@id': base + priceGuide + '#article', url: base + priceGuide }],
      }), '<a href="' + priceGuide + '">窗簾價格指南</a>'));
      return;
    }
    if (pathname === priceGuide) {
      const title = '窗簾價格指南';
      const questions = Array.from({ length: 9 }, (_, i) => ({
        '@type': 'Question', name: '測試問題 ' + (i + 1),
        acceptedAnswer: { '@type': 'Answer', text: '依尺寸丈量並核對布樣 ' + (i + 1) },
      }));
      const visible = questions.map((item, i) => '<h4>Q: ' + item.name + '</h4><p>A: '
        + (i === 0 && broken ? questions[1].acceptedAnswer.text : item.acceptedAnswer.text) + '</p>').join('');
      response.end(page(base, pathname, title,
        jsonLd({
          '@type': 'Article', '@id': base + pathname + '#article', url: base + pathname, headline: title,
          description: '可見的文章摘要', datePublished: '2026-12-10', publisher: { '@id': companyId },
          mainEntityOfPage: { '@type': 'WebPage', '@id': base + pathname }, image: base + '/cover.png',
        })
        + jsonLd({
          '@type': 'BreadcrumbList',
          itemListElement: [{ '@type': 'ListItem', position: 1, item: base + '/' }, { '@type': 'ListItem', position: 2, item: base + pathname }],
        })
        + jsonLd({ '@type': 'FAQPage', mainEntity: questions }),
      '<article><img src="/cover.png" alt="窗簾實景"><time datetime="2026-12-10">2026-12-10</time>' + visible + '</article>'));
      return;
    }
    response.statusCode = 404;
    response.end(page(base, pathname, '找不到頁面', '<meta name="robots" content="noindex">', ''));
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  base = 'http://127.0.0.1:' + server.address().port;

  const first = await auditSite({ root, dir: join(root, 'broken'), base });
  assert.ok(first.issues.some(issue => issue.category === 'schema-consistency' && issue.message.includes('測試問題 1')));
  assert.equal(first.structuredData.articleFaqs, 8);
  assert.deepEqual(first.structuredData.priceGuideFaqs, { visible: 9, marked: 9, matched: 8 });
  assert.ok(first.inspections.every(item => item.status === 'unchecked'));
  assert.equal(first.missingPage.http, 404);
  assert.equal(first.missingPage.page.noindex, true);
  assert.equal(first.images[0].width, 1200);

  broken = false;
  const calls = [];
  const reportDir = join(root, 'fixed');
  const queries = [];
  const second = await auditSite({
    root, dir: reportDir, base, previousIssues: first.issues, data: { webEnd: '2026-12-11' },
    api: {
      async inspect(url) {
        calls.push(url);
        return { inspectionResult: { indexStatusResult: {
          verdict: 'PASS', googleCanonical: url, coverageState: 'Submitted and indexed', lastCrawlTime: '2026-12-12T01:02:03Z',
        } } };
      },
      async query(body) {
        queries.push(body);
        if (body.dimensions[0] === 'searchAppearance') {
          return { rows: [{ keys: ['PRODUCT_SNIPPETS'], clicks: 1, impressions: 82, ctr: 1 / 82, position: 5 }] };
        }
        return { rows: [{ keys: [base + '/products/custom-curtains/'], clicks: 1, impressions: 20, position: 5 }] };
      },
    },
  });
  assert.equal(second.issues.filter(issue => issue.severity === 'error').length, 0, JSON.stringify(second.issues));
  assert.equal(second.structuredData.articleFaqs, 9);
  assert.equal(second.inspections[0].status, 'checked');
  assert.equal(second.inspections.find(item => item.url === base + priceGuide).googleCanonical, base + priceGuide);
  assert.equal(calls[0], base + priceGuide);
  assert.equal(queries.length, 4);
  assert.equal(queries[1].dimensionFilterGroups[0].filters[0].expression, 'PRODUCT_SNIPPETS');
  assert.equal(second.productSnippets.appearance[1].pages[0].clicks, 1);
  assert.equal(second.productSnippets.appearance[1].pages[1].clicks, null);
  const saved = JSON.parse(await readFile(join(reportDir, 'site-health.json'), 'utf8'));
  assert.deepEqual(saved, JSON.parse(JSON.stringify(second)));
  const $ = load(await readFile(join(reportDir, 'site-health.html'), 'utf8'));
  assert.equal($('meta[name=viewport]').attr('content'), 'width=device-width, initial-scale=1');
  assert.equal($('a[href="site-health.json"]').length, 1);
  assert.equal($('details').length > 5, true);
  assert.ok($('body').text().includes('FAQ 可見／標記／一致'));
});

test('robots 遵循 Googlebot 群組與最精確規則', () => {
  const rules = robotsRules('User-agent: *\nDisallow: /\nUser-agent: Googlebot\nDisallow: /bad*\nAllow: /bad-allowed$\n');
  assert.equal(rules.allows('https://online.hong-sen.com/'), true);
  assert.equal(rules.allows('https://online.hong-sen.com/bad-item'), false);
  assert.equal(rules.allows('https://online.hong-sen.com/bad-allowed'), true);
  assert.equal(rules.allows('https://online.hong-sen.com/bad-allowed?a=1'), false);
  assert.equal(rules.allows('https://online.hong-sen.com/', 'googlebot-image'), false);
});
