import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import EditorialThumbnail from '@/components/EditorialThumbnail';
import { pillarPages } from '@/data/pillarPages';
import { customCurtainRelatedPriceDescription, products } from '@/data/products';
import { absoluteUrl, buildCalculatorUrl, buildOgTwitterMeta, COMPANY_NAME, productPath } from '@/lib/seo';
import { withBasePath } from '@/lib/base-path';
import { ChevronRight } from 'lucide-react';

export async function generateStaticParams() {
  return pillarPages.map(page => ({ type: page.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ type: string }> }): Promise<Metadata> {
  const { type } = await params;
  const pageData = pillarPages.find(p => p.id === type);
  if (!pageData) return { title: '找不到頁面' };

  const title = pageData.title;
  const description = pageData.description;
  const pagePath = `/curtain/${pageData.id}/`;

  return {
    title,
    description,
    keywords: pageData.keywords,
    ...buildOgTwitterMeta({
      title: `${title} | ${COMPANY_NAME}`,
      description,
      path: pagePath,
      image: pageData.heroImage,
      imageAlt: pageData.title,
      type: 'article',
    }),
  };
}

export default async function PillarPage({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  const pageData = pillarPages.find(p => p.id === type);
  if (!pageData) notFound();

  const relatedProducts = products.filter(p => pageData.relatedProductIds.includes(p.id));
  const quickLinks = pageData.quickLinks ?? [
    { href: '/blog/curtain-price-guide-2026/', label: '查看窗簾價格指南' },
    { href: buildCalculatorUrl(), label: '線上快速估價' },
    { href: '/location/sanchong/', label: '三重窗簾在地服務' },
  ];

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: pageData.title,
    description: pageData.description,
    image: absoluteUrl(pageData.heroImage),
    mainEntityOfPage: { '@type': 'WebPage', '@id': absoluteUrl(`/curtain/${pageData.id}/`) },
    author: { '@type': 'Organization', name: COMPANY_NAME },
    publisher: { '@type': 'Organization', name: COMPANY_NAME, logo: { '@type': 'ImageObject', url: absoluteUrl('/logo.webp') } },
  };

  const faqSchema = pageData.faqs && pageData.faqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: pageData.faqs.map(f => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  } : null;

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '首頁', item: absoluteUrl('/') },
      { '@type': 'ListItem', position: 2, name: pageData.shortTitle, item: absoluteUrl(`/curtain/${pageData.id}/`) }
    ]
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      {faqSchema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />

      <nav className="breadcrumb" aria-label="breadcrumb">
        <div className="breadcrumb-inner">
          <Link href="/">首頁</Link>
          <span>›</span>
          <span>{pageData.shortTitle}</span>
        </div>
      </nav>

      <div className="page-hero" style={{ backgroundImage: `linear-gradient(rgba(0,0,0,0.6), rgba(0,0,0,0.6)), url(${withBasePath(pageData.heroImage)})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
        <div className="section-container">
          <div className="tag" style={{ background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.8)' }}>主題選購指南</div>
          <h1>{pageData.title}</h1>
          <p style={{ maxWidth: '800px', margin: '0 auto', color: 'rgba(255,255,255,0.9)' }}>{pageData.description}</p>
        </div>
      </div>

      <section className="py-section bg-white">
        <div className="section-container" style={{ maxWidth: '800px' }}>
          {pageData.sections.map((sec, i) => (
            <div key={i} style={{ marginBottom: '3rem' }}>
              <h2 style={{ fontSize: '1.8rem', fontWeight: 700, marginBottom: '1.5rem', color: 'var(--stone-900)' }}>{sec.heading}</h2>
              <div className={sec.thumbnail ? 'editorial-illustrated' : undefined}>
                {sec.thumbnail && <EditorialThumbnail {...sec.thumbnail} />}
                <div style={{ color: 'var(--stone-600)', lineHeight: 1.8, fontSize: '1.05rem', whiteSpace: 'pre-line' }}>
                  {sec.content}
                </div>
              </div>
            </div>
          ))}

          <div style={{ background: 'var(--stone-50)', border: '1px solid var(--stone-200)', borderRadius: '1rem', padding: '1.25rem' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--stone-900)', marginBottom: '0.6rem' }}>
              {pageData.shortTitle}價格與估價入口
            </h3>
            <p style={{ margin: '0 0 0.9rem 0', color: 'var(--stone-600)', lineHeight: 1.75, fontSize: '0.92rem' }}>
              {pageData.estimateSummary ?? '建議先看價格指南抓預算，再用線上估價工具輸入尺寸比較各品項價差，最後安排丈量確認施工條件。'}
            </p>
            <div style={{ display: 'flex', gap: '0.7rem', flexWrap: 'wrap' }}>
              {quickLinks.map((link, index) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={index === 1 ? 'btn-primary' : index === 2 ? 'btn-secondary' : 'btn-outline'}
                  style={{ fontSize: '0.9rem' }}
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {relatedProducts.length > 0 && (
        <section className="py-section bg-stone-50">
          <div className="section-container">
            <div className="section-heading">
              <h2 style={{ fontSize: '2rem' }}>精選{pageData.shortTitle}推薦款式</h2>
              <p>我們為您準備了最適合的窗簾選擇，工廠直營品質保證。</p>
            </div>
            <div className="product-grid">
              {relatedProducts.map(product => (
                <div key={product.id} style={{ background: 'white', borderRadius: '1rem', overflow: 'hidden', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }}>
                  <img src={withBasePath(product.image)} alt={product.name} style={{ width: '100%', height: '250px', objectFit: 'cover' }} loading="lazy" />
                  <div style={{ padding: '1.5rem' }}>
                    <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.5rem' }}>{product.name}</h3>
                    <p style={{ fontSize: '0.9rem', color: 'var(--stone-600)', marginBottom: '1.5rem', lineHeight: 1.6 }}>
                      {pageData.id === 'blackout' && product.id === 'P001' ? customCurtainRelatedPriceDescription : product.description}
                    </p>
                    <Link href={productPath(product)} className="btn-outline" style={{ width: '100%', justifyContent: 'center' }}>了解詳情</Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {pageData.faqs && pageData.faqs.length > 0 && (
        <section className="py-section bg-white border-t border-stone-200">
          <div className="section-container" style={{ maxWidth: '800px' }}>
            <div className="section-heading">
              <h2>常見問題</h2>
            </div>
            {pageData.faqs.map((faq, i) => (
              <div key={i} style={{ marginBottom: '1.25rem', padding: '1.5rem', background: 'var(--stone-50)', borderRadius: '1rem', border: '1px solid var(--stone-100)' }}>
                <h3 style={{ fontWeight: 700, marginBottom: '0.75rem', fontSize: '1.1rem', color: 'var(--amber-800)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ background: 'var(--amber-100)', color: 'var(--amber-700)', padding: '0.15rem 0.5rem', borderRadius: '0.5rem', fontSize: '0.85rem' }}>Q</span>
                  {faq.q}
                </h3>
                <p style={{ color: 'var(--stone-700)', fontSize: '0.95rem', lineHeight: 1.8, margin: 0, paddingLeft: '2.25rem' }}>{faq.a}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      
      <section style={{ background: 'var(--stone-900)', color: 'white', padding: '4rem 0', textAlign: 'center' }}>
        <div className="section-container">
          <h2 style={{ fontSize: '1.8rem', fontWeight: 700, marginBottom: '0.75rem' }}>準備好升級您的居家空間了嗎？</h2>
          <p style={{ color: 'var(--stone-300)', marginBottom: '2.5rem', fontSize: '1.05rem' }}>立即預約免費到府丈量，大台北地區專人服務。</p>
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
            <Link href={buildCalculatorUrl()} className="btn-primary" style={{ background: 'var(--amber-600)' }}>線上快速估價 <ChevronRight size={18} /></Link>
            <a href="https://line.me/ti/p/fDWxUXkiZb" className="btn-secondary" style={{ background: '#06C755', borderColor: '#06C755', color: 'white' }}>加 LINE 預約丈量</a>
          </div>
        </div>
      </section>
    </>
  );
}
