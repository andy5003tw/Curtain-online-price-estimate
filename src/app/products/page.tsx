import type { Metadata } from 'next';
import Link from 'next/link';
import {
  BookOpen,
  Calculator,
  ChevronRight,
  CircleDollarSign,
  LayoutGrid,
  MapPin,
  Moon,
  Ruler,
  SlidersHorizontal,
  SunMedium,
  TreePine,
} from 'lucide-react';
import ProductScrollMenu from '@/components/ProductScrollMenu';
import EditorialThumbnail from '@/components/EditorialThumbnail';
import { editorialPhotos } from '@/data/editorialPhotos';
import EditorialLandingHero from '@/components/EditorialLandingHero';
import { products } from '@/data/products';
import { withBasePath } from '@/lib/base-path';
import { absoluteUrl, buildCalculatorUrl, buildOgTwitterMeta, productPath } from '@/lib/seo';
import styles from './products.module.css';

const PRODUCTS_TITLE = '窗簾款式比較｜布簾、捲簾、百葉與調光簾適用情境';
const PRODUCTS_DESCRIPTION =
  '比較布簾、捲簾、百葉、調光簾與風琴簾的採光、隱私和清潔需求；選定款式後輸入同一尺寸試算預算，正式報價依丈量及施工條件確認。';

type ProductItem = (typeof products)[number];

const faqItems = [
  {
    q: '窗簾款式比較時，先比哪三個條件最實用？',
    a: '先比空間用途、採光與隱私、日常清潔。從適合的空間挑出兩款，再到產品頁確認布料、窗型與安裝條件。',
    icon: SlidersHorizontal,
  },
  {
    q: '選好兩款窗簾後，怎麼比較預算？',
    a: '用同一扇窗的寬、高分別試算兩款，逐項核對材料、軌道或五金與基本安裝費。正式報價依選材、現場丈量與施工條件確認。',
    icon: Calculator,
  },
  {
    q: '布簾和捲簾可以直接比單價嗎？',
    a: '布簾會依抓褶用布量、車工與軌道長度計算，捲簾材料費則按窗面才數計算，並設有起計才數。用相同寬高比較兩款的單窗初估，再核對基本安裝、車資與現場施工費用。',
    icon: CircleDollarSign,
    links: [
      { href: buildCalculatorUrl('P001'), label: '試算一般布簾' },
      { href: buildCalculatorUrl('P005'), label: '試算捲簾' },
      { href: '/blog/curtain-price-guide-2026/#same-size-estimate', label: '看布簾與蛇形簾的同尺寸算例' },
    ],
  },
  {
    q: '遮光窗簾需求，產品總覽後要先看哪一頁？',
    a: '若你是臥室補眠、西曬隔熱或租屋遮光需求，建議先看遮光窗簾推薦頁，再對照窗簾訂製、遮光捲簾與風琴簾三條路線做同尺寸試算。',
    icon: Moon,
  },
];

const microTags: Record<string, string[]> = {
  P001: ['遮光布簾', '客廳主窗', '經典耐看'],
  P002: ['透光不透人', '雙層搭配', '客廳書房'],
  P003: ['蛇形波浪', '落地窗', '現代簡約'],
  P004: ['小窗配置', '層次收折', '臥室書房'],
  P005: ['捲簾款式', '比較布樣', '辦公空間'],
  P006: ['防潮耐用', '浴室廚房', '葉片調光'],
  P007: ['實木質感', '價格試算', '書房客廳'],
  P008: ['日式自然', '通風透氣', '和室空間'],
  P009: ['風琴簾款式', '蜂巢結構', '比較規格'],
  P010: ['柔和調光', '隱私兼顧', '日夜切換'],
  P011: ['柔紗價格', '透光柔化', '精品住宅'],
  P012: ['醫院隔簾價格', '醫療隔簾', '依布樣核對證明'],
  P013: ['大片窗面', '商空隔間', '直立開闔'],
};

const softProducts = getProductsByIds(['P001', 'P002', 'P003', 'P004', 'P011']);
const hardProducts = getProductsByIds(['P005', 'P006', 'P007', 'P010']);
const functionProducts = getProductsByIds(['P009', 'P012', 'P013', 'P008']);

const sFoldPhoto = { href: '/cases/#sanchong-s-fold', label: '三重蛇形簾實景' };
const rollerPhoto = { href: '/cases/#banqiao-roller', label: '板橋捲簾實景' };
const aluminumPhoto = { href: '/cases/#zhonghe-aluminum', label: '中和鋁百葉實景' };

const spaceComparisons = [
  {
    title: '客廳落地窗',
    tradeoff: '一般窗簾可依採光挑布料與抓褶做法。想要整齊的 S 型垂墜，可選蛇形窗簾，並確認專用軌道與布料收合空間。',
    products: getProductsByIds(['P001', 'P003']),
    photo: sFoldPhoto,
    thumbnail: editorialPhotos.sFoldCase,
  },
  {
    title: '臥室遮光',
    tradeoff: '一般窗簾可用遮光布蓋過窗框邊緣。捲簾收起來較省空間，選遮光布樣時仍要確認兩側與上緣的漏光縫隙。',
    products: getProductsByIds(['P001', 'P005']),
    photo: rollerPhoto,
    thumbnail: editorialPhotos.bedroom,
  },
  {
    title: '西曬窗面',
    tradeoff: '捲簾可依眩光與採光需求選布樣。風琴簾以蜂巢結構形成空氣層，比隔熱時要一併看布料、蜂巢層數、玻璃與安裝縫隙。',
    products: getProductsByIds(['P005', 'P009']),
    photo: rollerPhoto,
    thumbnail: editorialPhotos.honeycomb,
  },
  {
    title: '廚房與浴室',
    tradeoff: '鋁百葉可調葉片角度，清潔時可逐片擦拭。捲簾放在潮濕空間前，先確認布料與五金規格，並避開直接淋水的位置。',
    products: getProductsByIds(['P005', 'P006']),
    photo: aluminumPhoto,
    thumbnail: editorialPhotos.kitchen,
  },
  {
    title: '租屋與小窗',
    tradeoff: '捲簾整片向上收起，羅馬簾收合時會疊出布料層次。先看窗把手與收合空間，租屋也要先和房東確認固定方式。',
    products: getProductsByIds(['P004', 'P005']),
    photo: rollerPhoto,
    thumbnail: editorialPhotos.roman,
  },
];

const quickLinks = [
  { href: '/calculator/', label: '窗簾款式比較後，帶尺寸做線上估價', icon: Calculator },
  { href: '/blog/curtain-price-guide-2026/', label: '2026 窗簾價格指南：先看材質、安裝費與預算區間', icon: CircleDollarSign },
  { href: '/products/custom-curtains/', label: '窗簾訂製價格試算：遮光布簾、客廳主窗與雙層搭配', icon: Ruler },
  { href: '/products/roller-blinds/', label: '捲簾價格試算：租屋、辦公室、廚房與遮光入口', icon: LayoutGrid },
  { href: '/products/honeycomb-blinds/', label: '風琴簾價格試算：西曬隔熱、臥室控溫與蜂巢簾比較', icon: SunMedium },
  { href: '/products/aluminum-blinds/', label: '百葉窗價格試算：先看鋁百葉與防潮方案', icon: BookOpen },
  { href: '/location/shilin/', label: '士林窗簾丈量入口：有地區需求再接 GEO 頁', icon: MapPin },
  { href: '/products/wooden-blinds/', label: '實木百葉窗價格試算：書房採光與木質感選擇', icon: TreePine },
];

export const metadata: Metadata = {
  title: PRODUCTS_TITLE,
  description: PRODUCTS_DESCRIPTION,
  keywords: [
    '窗簾產品總覽',
    '窗簾款式比較',
    '窗簾款式推薦',
    '窗簾產品推薦',
    '窗簾產品比較',
    '布簾捲簾百葉比較',
    '窗簾材質比較',
    '窗簾適用情境',
  ],
  ...buildOgTwitterMeta({
    title: PRODUCTS_TITLE,
    description: PRODUCTS_DESCRIPTION,
    path: '/products/',
    image: '/Curtain%20installation_img/Curtain%20installation_02.webp',
    imageAlt: '宏森窗簾產品總覽',
  }),
};

const productListSchema = {
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name: '宏森窗簾產品總覽與窗簾款式比較',
  url: absoluteUrl('/products/'),
  itemListElement: [...softProducts, ...hardProducts, ...functionProducts].map((product, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    url: absoluteUrl(productPath(product)),
    name: product.name,
  })),
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: '首頁', item: absoluteUrl('/') },
    { '@type': 'ListItem', position: 2, name: '產品系列', item: absoluteUrl('/products/') },
  ],
};

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqItems.map(item => ({
    '@type': 'Question',
    name: item.q,
    acceptedAnswer: {
      '@type': 'Answer',
      text: item.a,
    },
  })),
};

function getProductsByIds(ids: string[]) {
  return products.filter(product => ids.includes(product.id));
}

export default function ProductsPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productListSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

      <nav className="breadcrumb" aria-label="breadcrumb">
        <div className="breadcrumb-inner">
          <Link href="/">首頁</Link>
          <span>/</span>
          <span>產品系列</span>
        </div>
      </nav>

      <EditorialLandingHero
        theme="products"
        eyebrow="窗簾款式比較・找到適合空間的選擇"
        title="先選情境，再選窗簾"
        description="用同一組需求，比出材質、採光與預算方向。"
        desktopImage="/nav-hero/products-desktop.webp"
        mobileImage="/nav-hero/products-mobile.webp"
        imageAlt="現代居家窗邊呈現紗簾與布簾材質層次的情境"
        primaryAction={{ href: '#compare-by-space', label: '依空間比較款式', nativeAnchor: true }}
        secondaryAction={{ href: '/calculator/', label: '帶尺寸線上估價' }}
      />

      <section id="compare-by-space" className={`section-anchor ${styles.comparison}`} aria-labelledby="compare-by-space-heading">
        <div className="section-container">
          <div className="section-heading">
            <h2 id="compare-by-space-heading">依空間比較窗簾款式</h2>
            <p>找出最接近的空間，看看兩款窗簾在遮光、清潔與安裝上的取捨，再用同一扇窗的寬高試算。</p>
          </div>
          <div className={styles.rows}>
            {spaceComparisons.map(({ title, tradeoff, products, photo, thumbnail }) => (
              <article className={styles.row} key={title}>
                <div className={`editorial-illustrated ${styles.rowIntro}`}>
                  <EditorialThumbnail {...thumbnail} />
                  <div className={styles.rowCopy}>
                    <h3>{title}</h3>
                    <p>{tradeoff}</p>
                    <Link href={photo.href} className={styles.textLink} prefetch={false}>{photo.label}</Link>
                  </div>
                </div>
                <ul className={styles.candidates} aria-label={`${title}的兩款候選窗簾`}>
                  {products.map(product => (
                    <li key={product.id}>
                      <Link href={productPath(product)}>{product.name}</Link>
                      <Link href={buildCalculatorUrl(product.id)} aria-label={`試算${product.name}`}>試算</Link>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
          <aside className={styles.sameSize} aria-labelledby="same-size-heading">
            <h3 id="same-size-heading">150 × 150 公分，同一扇窗怎麼比？</h3>
            <div className="editorial-illustrated">
              <EditorialThumbnail {...editorialPhotos.measuring} />
              <div>
                <p>在估價工具選「小窗範例」帶入寬、高各 150 公分，分別試算一般窗簾與蛇形窗簾的材料與基本安裝費。正式報價依選材、現場丈量與施工條件確認。</p>
                <div className={styles.sameSizeLinks}>
                  <Link href="/blog/curtain-price-guide-2026/#same-size-estimate" className={styles.textLink}>看價格指南的同尺寸比較</Link>
                  {getProductsByIds(['P001', 'P003']).map(product => (
                    <Link key={product.id} href={buildCalculatorUrl(product.id)} className={styles.textLink}>試算{product.name}</Link>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>
      </section>

      <section className="editorial-guide products-guide" aria-labelledby="products-guide-heading">
        <div className="section-container products-guide__inner">
          <div className="editorial-guide__copy products-guide__copy">
            <h2 id="products-guide-heading">窗簾款式比較的延伸資源</h2>
            <p>
              需要雙北到府丈量與配置建議？回首頁了解
              <Link href="/" style={{ color: 'var(--amber-700)', textDecoration: 'underline', textUnderlineOffset: '0.2em' }}>
                宏森窗簾選簾與丈量服務
              </Link>。
            </p>
          </div>
          <div className="products-guide__cards">
            <div className="products-guide__card">
              <h3 id="products-guide-pricing">估價與選款</h3>
              <nav className="products-guide__links" aria-labelledby="products-guide-pricing">
                {quickLinks.slice(0, 4).map(link => {
                  const Icon = link.icon;
                  return <Link key={link.href} href={link.href}><Icon className="products-guide__link-icon" aria-hidden="true" size={18} strokeWidth={1.8} /><span>{link.label}</span></Link>;
                })}
              </nav>
            </div>
            <div className="products-guide__card">
              <h3 id="products-guide-materials">材質與服務</h3>
              <nav className="products-guide__links" aria-labelledby="products-guide-materials">
                {quickLinks.slice(4).map(link => {
                  const Icon = link.icon;
                  return <Link key={link.href} href={link.href}><Icon className="products-guide__link-icon" aria-hidden="true" size={18} strokeWidth={1.8} /><span>{link.label}</span></Link>;
                })}
              </nav>
            </div>
          </div>
        </div>
      </section>

      <ProductScrollMenu products={products} />

      <section id="product-categories" className="py-section bg-stone-50 section-anchor">
        <div className="section-container">
          <CategorySection
            tag="Soft Treatments"
            title="布簾與柔性窗簾"
            description="適合重視垂墜感、布料層次與空間風格的住家情境，可先從客廳、臥室與書房常見配置開始比較。"
            products={softProducts}
          />
          <CategorySection
            tag="Hard Treatments"
            title="百葉與硬式控光產品"
            description="適合需要百葉窗價格試算、防潮、好清潔、葉片調光或木質感空間的案件，常見於廚房、浴室、書房與辦公空間。"
            products={hardProducts}
          />
          <CategorySection
            tag="Functional"
            title="隔熱、商空與特殊功能產品"
            description="如果你在意風琴簾價格、西曬降溫、醫療空間或大面窗隔間，可先從功能型產品比較，再安排估價與丈量。"
            products={functionProducts}
            compact
          />
        </div>
      </section>

      <section className="py-section bg-white border-t border-stone-200 products-faq">
        <div className="section-container" style={{ maxWidth: '820px' }}>
          <div className="section-heading">
            <h2>窗簾產品總覽常見問題</h2>
            <p>先把窗簾款式比較邏輯釐清，再進估價頁會快很多。</p>
          </div>
          {faqItems.map(item => {
            const Icon = item.icon;
            return (
              <article className="products-faq__item" key={item.q}>
                <div className="products-faq__icon" aria-hidden="true">
                  <Icon size={40} strokeWidth={1.7} />
                </div>
                <div className="products-faq__content">
                  <h3>{item.q}</h3>
                  <p>{item.a}</p>
                  {item.links && (
                    <div className={styles.sameSizeLinks}>
                      {item.links.map(link => <Link key={link.href} href={link.href} className={styles.textLink}>{link.label}</Link>)}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section style={{ background: 'var(--stone-900)', color: 'white', padding: '4.5rem 0', textAlign: 'center' }}>
        <div className="section-container" style={{ maxWidth: '760px' }}>
          <h2 style={{ fontSize: '1.9rem', fontWeight: 700, marginBottom: '0.85rem' }}>完成窗簾款式比較後，就能開始試算</h2>
          <p style={{ color: 'var(--stone-300)', marginBottom: '2.5rem', fontSize: '1.05rem', lineHeight: 1.8 }}>
            先看窗簾產品總覽，再用同尺寸做窗簾線上估價，會比直接問單一價格更容易判斷整體預算與安裝方向。
          </p>
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link href={buildCalculatorUrl()} className="btn-primary" style={{ background: 'var(--amber-600)', padding: '0.9rem 2.1rem' }}>
              前往窗簾價格試算 <ChevronRight size={18} />
            </Link>
            <Link href="/blog/curtain-price-guide-2026/" className="btn-outline products-cta__guide" style={{ padding: '0.9rem 2.1rem' }}>
              先看價格指南
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function CategorySection({
  tag,
  title,
  description,
  products,
  compact = false,
}: {
  tag: string;
  title: string;
  description: string;
  products: ProductItem[];
  compact?: boolean;
}) {
  return (
    <div style={{ marginBottom: compact ? '1rem' : '4.5rem' }}>
      <div className="section-heading products-category-heading" style={{ marginBottom: '2.2rem' }}>
        <div className="tag">{tag}</div>
        <h2 style={{ fontSize: '2rem' }}>{title}</h2>
        <p>{description}</p>
      </div>
      <div className="product-grid">
        {products.map(product => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </div>
  );
}

function ProductCard({ product }: { product: ProductItem }) {
  const tags = microTags[product.id] ?? [];

  return (
    <article id={product.id} className="product-card" style={{ scrollMarginTop: '100px', display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="product-card-img">
        <img src={withBasePath(product.image)} alt={product.image_alt || product.name} title={product.image_title || product.name} loading="lazy" />
      </div>
      <div className="product-card-body" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--stone-900)' }}>{product.name}</h3>
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
          {tags.map(tag => (
            <span
              key={tag}
              style={{
                background: '#FFFFFF',
                color: '#D97706',
                border: '1px solid #D97706',
                padding: '0.25rem 0.6rem',
                borderRadius: '2rem',
                fontSize: '0.75rem',
                fontWeight: 700,
              }}
            >
              {tag}
            </span>
          ))}
        </div>
        <p style={{ fontSize: '0.9rem', color: 'var(--stone-600)', lineHeight: 1.65, marginBottom: '1.25rem', flex: 1 }}>{product.description}</p>
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
          <Link href={productPath(product)} className="btn-outline" style={{ flex: 1, justifyContent: 'center' }}>
            查看詳情
          </Link>
          <Link href={buildCalculatorUrl(product.id)} className="btn-primary" style={{ flex: 1, justifyContent: 'center', fontSize: '0.88rem', padding: '0.65rem 0.8rem' }}>
            直接估價
          </Link>
        </div>
      </div>
    </article>
  );
}
