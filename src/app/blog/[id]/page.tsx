import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { knowledgePosts, knowledgeCategories } from '@/data/knowledgePosts';
import { Blinds, Calendar, Calculator, ChevronLeft, Clock, Layers, MapPin, ReceiptText, Ruler, Scale, SlidersHorizontal, Tag as TagIcon, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { FAQ } from '@/data/knowledgePosts';
import { businessEvidence } from '@/data/businessEvidence';
import { absoluteUrl, buildOgTwitterMeta, COMPANY_NAME } from '@/lib/seo';
import { blogArticleIdentity, serializeJsonLd } from '@/lib/schema';
import { withBasePath, withBasePathInHtml } from '@/lib/base-path';

const faqIcons: Record<NonNullable<FAQ['icon']>, LucideIcon> = {
  options: SlidersHorizontal,
  measure: Ruler,
  installation: Wrench,
  value: Scale,
  quote: ReceiptText,
  blinds: Blinds,
  calculator: Calculator,
  materials: Layers,
  location: MapPin,
};

const PRICE_GUIDE_SNIPPET_VARIANTS = {
  A: {
    title: '窗簾價格多少合理？2026 窗簾價格、窗簾安裝費用與試算',
    description:
      '想知道窗簾價格多少合理、窗簾價格與窗簾安裝費用怎麼看？先看 2026 行情、合理價格與試算差異，再用窗簾計算機估價。',
  },
  B: {
    title: '2026 窗簾價格指南｜窗簾價格多少合理與安裝費用',
    description:
      '先看窗簾價格多少合理、窗簾價格、百葉窗價格試算與窗簾安裝費用差異，再進線上估價比較捲簾、紗簾、實木百葉與訂製窗簾。',
  },
} as const;

function resolveBlogSnippet(post: (typeof knowledgePosts)[number]) {
  if (post.id !== 'curtain-price-guide-2026') {
    return {
      title: post.title,
      description: post.description,
    };
  }

  const variant = process.env.SEO_SNIPPET_VARIANT === 'B' ? 'B' : 'A';
  return PRICE_GUIDE_SNIPPET_VARIANTS[variant];
}


export function generateStaticParams() {
  return knowledgePosts.map((post) => ({
    id: post.id,
  }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const post = knowledgePosts.find((p) => p.id === id);
  if (!post) return { title: '找不到文章' };
  const snippet = resolveBlogSnippet(post);

  return {
    title: snippet.title,
    description: snippet.description,
    keywords: post.tags,
    ...buildOgTwitterMeta({
      title: `${snippet.title} | ${COMPANY_NAME}`,
      description: snippet.description,
      path: `/blog/${post.id}/`,
      image: post.coverImage,
      imageAlt: post.title,
      type: 'article',
    }),
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = knowledgePosts.find((p) => p.id === id);
  if (!post) notFound();
  const snippet = resolveBlogSnippet(post);
  const displayTitle = post.id === 'curtain-price-guide-2026' ? snippet.title : post.title;
  const displayDescription = post.id === 'curtain-price-guide-2026' ? snippet.description : post.description;

  const categoryName = knowledgeCategories.find(c => c.id === post.category)?.name || '未分類';
  const articleIdentity = blogArticleIdentity(post.id);

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    ...articleIdentity,
    headline: displayTitle,
    description: displayDescription,
    datePublished: post.date,
    ...(post.updatedAt ? { dateModified: post.updatedAt } : {}),
    publisher: { '@id': businessEvidence.companyEntity.id },
    mainEntityOfPage: { '@type': 'WebPage', '@id': articleIdentity.url },
    image: absoluteUrl(post.coverImage)
  };

  const faqSchema = post.faqs ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: post.faqs.map(faq => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer
      }
    }))
  } : null;

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '首頁', item: absoluteUrl('/') },
      { '@type': 'ListItem', position: 2, name: '窗簾知識', item: absoluteUrl('/blog/') },
      { '@type': 'ListItem', position: 3, name: displayTitle, item: articleIdentity.url },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(articleSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbSchema) }}
      />
      {faqSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqSchema) }}
        />
      )}

      {/* Hero / Header */}
      <div style={{ background: 'var(--stone-900)', color: 'white', padding: '4rem 0 3rem' }}>
        <div className="section-container" style={{ maxWidth: '800px' }}>
          <Link href="/blog" className="hover-text-white" style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--stone-400)', textDecoration: 'none', marginBottom: '2rem', fontSize: '0.9rem', transition: 'color 0.2s' }}>
            <ChevronLeft size={16} style={{ marginRight: '0.2rem' }} /> 返回知識庫
          </Link>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
            <span style={{ background: 'var(--amber-600)', color: 'white', padding: '0.2rem 0.8rem', borderRadius: '2rem', fontSize: '0.85rem', fontWeight: 600 }}>{categoryName}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--stone-400)', fontSize: '0.85rem' }}>
              <Calendar size={14} /> <time dateTime={post.date}>{post.date}</time>
            </div>
            {post.updatedAt && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--stone-400)', fontSize: '0.85rem' }}>
                更新於 <time dateTime={post.updatedAt}>{post.updatedAt}</time>
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--stone-400)', fontSize: '0.85rem' }}>
              <Clock size={14} /> 閱讀需 {post.readMin} 分鐘
            </div>
          </div>

          <h1 className="responsive-title" style={{ fontWeight: 700, lineHeight: 1.3, margin: '0 0 1.5rem', letterSpacing: '-0.02em' }}>{displayTitle}</h1>
          <p className="responsive-desc" style={{ color: 'var(--stone-300)', lineHeight: 1.6 }}>{displayDescription}</p>
        </div>
      </div>

      <article className="py-section bg-stone-50">
        <div className="section-container" style={{ maxWidth: '800px' }}>
          <div style={{ background: 'white', borderRadius: '1.5rem', overflow: 'hidden', border: '1px solid var(--stone-100)', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
            
            {/* Visual Header Image Placeholder */}
            <div style={{ width: '100%', paddingTop: '50%', position: 'relative', background: 'var(--stone-100)' }}>
              <img 
                src={withBasePath(post.coverImage)} 
                alt={displayTitle} 
                style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' }} 
              />
            </div>

            <div className={post.id === 'curtain-price-guide-2026' ? 'price-guide-content' : undefined} style={{ padding: '3rem 2.5rem' }}>
              <div 
                className="blog-content" 
                dangerouslySetInnerHTML={{ __html: withBasePathInHtml(post.contentHtml) }} 
                style={{ 
                  lineHeight: 1.8, 
                  color: 'var(--stone-700)', 
                  fontSize: '1.1rem' 
                }} 
              />

              {/* FAQ Section */}
              {post.faqs && post.faqs.length > 0 && (
                <div
                  id={post.id === 'curtain-price-guide-2026' ? 'price-guide-faq' : undefined}
                  className="section-anchor"
                  style={{ marginTop: '4rem', padding: 'var(--blog-faq-padding, 2rem)', background: 'var(--stone-50)', borderRadius: '1rem' }}
                >
                  <h3 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--stone-900)', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ color: 'var(--amber-600)' }}>FAQ</span> 常見問與答
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    {post.faqs.map(faq => {
                      const Icon = faq.icon ? faqIcons[faq.icon] : undefined;
                      return (
                        <div key={faq.question} className={Icon ? 'blog-faq-row' : undefined}>
                          {Icon && (
                            <span className="blog-faq-icon" aria-hidden="true">
                              <Icon size={20} strokeWidth={1.8} />
                            </span>
                          )}
                          <div>
                            <h4 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--stone-900)', marginBottom: '0.5rem' }}>Q: {faq.question}</h4>
                            <p style={{ fontSize: '1rem', color: 'var(--stone-600)', margin: 0 }}>A: {faq.answer}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tags block in footer */}
              <div style={{ marginTop: '4rem', paddingTop: '2rem', borderTop: '1px solid var(--stone-100)' }}>
                <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '1rem', color: 'var(--stone-800)', marginBottom: '1rem' }}>
                  <TagIcon size={16} color="var(--amber-600)" /> 相關產品與分類標籤
                </h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                  {post.tags.map(tag => (
                    <Link key={tag} href={`/blog?tag=${tag}`} style={{ textDecoration: 'none' }}>
                      <span className="hover-tag-span" style={{ display: 'inline-block', background: 'var(--stone-50)', color: 'var(--stone-600)', padding: '0.5rem 1rem', borderRadius: '2rem', fontSize: '0.85rem', fontWeight: 500, border: '1px solid var(--stone-200)', transition: 'all 0.2s' }}>
                        {tag}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div style={{ marginTop: '3rem', display: 'flex', justifyContent: 'center' }}>
            <Link href="/blog" className="btn-secondary hover-border-dark" style={{ display: 'inline-block', padding: '0.8rem 2rem', background: 'white', borderRadius: '2rem', border: '1px solid var(--stone-200)', color: 'var(--stone-700)', textDecoration: 'none', fontWeight: 600, transition: 'all 0.2s' }}>
              瀏覽更多知識文章
            </Link>
          </div>
        </div>
      </article>

      {/* Basic styles for HTML content parsed from dangerouslySetInnerHTML */}
      <style dangerouslySetInnerHTML={{__html: `
        .blog-content h2 { font-size: 1.6rem; font-weight: 700; color: var(--stone-900); margin: 2.5rem 0 1rem; position: relative; padding-left: 1rem; }
        .blog-content h2::before { content: ''; position: absolute; left: 0; top: 0.2rem; bottom: 0.2rem; width: 4px; background: var(--amber-500); border-radius: 4px; }
        .blog-content p { margin-bottom: 1.5rem; }
        .blog-content .editorial-illustrated { margin-bottom: 1.5rem; }
        .blog-content .editorial-illustrated__copy > :last-child { margin-bottom: 0; }
        #price-guide-faq { --blog-faq-padding: clamp(0.875rem, 4vw, 2rem); }
        .blog-faq-row { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: clamp(0.5rem, 2vw, 0.875rem); align-items: start; }
        .blog-faq-icon { display: grid; place-items: center; width: clamp(1.875rem, 5vw, 2.5rem); aspect-ratio: 1; border-radius: 0.65rem; background: var(--amber-100); color: var(--amber-800); }
        .blog-content a { color: var(--amber-700); text-decoration: underline; text-decoration-color: var(--amber-200); text-underline-offset: 4px; transition: all 0.2s; font-weight: 600; }
        .blog-content a:hover { color: var(--amber-600); text-decoration-color: var(--amber-500); }
        .price-guide-content { container: price-guide / inline-size; }
        .blog-content .price-guide-table-hint { display: none; margin: 0 0 0.75rem; padding: 0.65rem 0.75rem; border: 1px solid #f5c77a; border-radius: 0.65rem; background: #fff7e8; color: var(--amber-800); font-size: 0.9rem; font-weight: 700; line-height: 1.4; }
        .price-guide-table-hint__arrow { flex: none; font-size: 1.2rem; line-height: 1; }
        .price-guide-table-scroll { max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; border: 1px solid var(--stone-200); border-radius: 0.75rem; }
        .price-guide-table-scroll:focus-visible { outline: 3px solid var(--amber-600); outline-offset: 3px; }
        .price-guide-table { width: 100%; min-width: 480px; border-collapse: collapse; }
        .price-guide-table th, .price-guide-table td { padding: 0.75rem; text-align: left; vertical-align: top; border-bottom: 1px solid var(--stone-200); }
        .price-guide-table thead th { background: var(--stone-50); color: var(--stone-900); }
        .price-guide-table tbody th { font-weight: 600; }
        .price-guide-table tbody tr:last-child th, .price-guide-table tbody tr:last-child td { border-bottom: 0; }
        @media (max-width: 640px) {
          .price-guide-content { padding: 1.5rem 1.25rem !important; }
        }
        @container price-guide (max-width: 481px) {
          .blog-content .price-guide-table-hint { display: flex; align-items: center; justify-content: center; gap: 0.45rem; }
          .price-guide-table { min-width: 480px; table-layout: fixed; border-collapse: separate; border-spacing: 0; }
          .price-guide-table tr > :first-child { width: 24%; position: sticky; left: 0; z-index: 1; background: white; box-shadow: 2px 0 0 var(--stone-200); }
          .price-guide-table thead tr > :first-child { z-index: 2; background: var(--stone-50); }
          .price-guide-table tr > :nth-child(2) { width: 32%; }
          .price-guide-table tr > :nth-child(3) { width: 44%; }
          .price-guide-table th, .price-guide-table td { overflow-wrap: anywhere; }
        }
        @supports not (container-type: inline-size) {
          @media (max-width: 570px) {
            .blog-content .price-guide-table-hint { display: flex; align-items: center; justify-content: center; gap: 0.45rem; }
            .price-guide-table { min-width: 480px; table-layout: fixed; border-collapse: separate; border-spacing: 0; }
            .price-guide-table tr > :first-child { width: 24%; position: sticky; left: 0; z-index: 1; background: white; box-shadow: 2px 0 0 var(--stone-200); }
            .price-guide-table thead tr > :first-child { z-index: 2; background: var(--stone-50); }
            .price-guide-table tr > :nth-child(2) { width: 32%; }
            .price-guide-table tr > :nth-child(3) { width: 44%; }
            .price-guide-table th, .price-guide-table td { overflow-wrap: anywhere; }
          }
        }
        @media (max-width: 420px) {
          .blog-content .price-guide-table-hint { display: none; }
          .price-guide-table-scroll { overflow-x: visible; }
          .price-guide-table { min-width: 0; width: 100%; }
          .price-guide-table tr > :first-child { width: 33.333%; position: static; box-shadow: none; }
          .price-guide-table thead tr > :first-child { background: var(--stone-50); }
          .price-guide-table tr > :nth-child(2), .price-guide-table tr > :nth-child(3) { width: 33.333%; }
          .price-guide-table th, .price-guide-table td { padding: 0.5rem; }
        }
        .hover-text-white:hover { color: white !important; }
        .hover-border-dark:hover { border-color: var(--stone-400) !important; }
        .hover-tag-span:hover { background: var(--stone-200) !important; color: var(--stone-800) !important; }
        
        /* Responsive Typography */
        .responsive-title { font-size: 2.5rem; }
        .responsive-desc { font-size: 1.1rem; }
        @media (max-width: 768px) {
          .responsive-title { font-size: 1.8rem !important; }
          .responsive-desc { font-size: 1rem !important; }
          .blog-content { font-size: 1rem !important; }
          .blog-content h2 { font-size: 1.3rem !important; margin: 2rem 0 1rem; }
        }
      `}} />
    </>
  );
}
