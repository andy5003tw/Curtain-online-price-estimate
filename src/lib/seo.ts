export const SITE_URL = 'https://online.hong-sen.com';
export const CATALOG_URL = 'https://www.hong-sen.com';
export const COMPANY_NAME = '宏森開發有限公司';
export const SITE_NAME = '宏森窗簾線上估價';
export const DEFAULT_OG_IMAGE = '/banner_img/banner_01.webp';
export const DEFAULT_OG_IMAGE_ALT = '宏森窗簾服務實景';

// Pixel dimensions of the share images in public, keyed by decoded URL path.
const ogImageDimensions: Partial<Record<string, readonly [width: number, height: number]>> = {
  [DEFAULT_OG_IMAGE]: [1920, 1080],
  '/Construction Cases_img/LINE_ALBUM_20240813三重介壽路-蛇形簾_260414_5.webp': [1476, 1108],
  '/Curtain installation_img/Curtain installation_01.webp': [1200, 1200],
  '/Curtain installation_img/Curtain installation_02.webp': [1200, 1200],
  '/blog/blackout-curtain-guide.webp': [1000, 1000],
  '/blog/buying-guide-cover.webp': [1200, 600],
  '/blog/cleaning-guide-cover.webp': [1200, 600],
  '/blog/curtain-price-guide-2026.webp': [1200, 1200],
  '/blog/material-guide-cover.webp': [1200, 600],
  '/blog/measure-guide-cover.webp': [1200, 600],
  '/blog/prevent-curtain-mold.webp': [1000, 1000],
  '/blog/price-guide-cover.webp': [1200, 600],
  '/blog/s-curtain-vs-vertical-blind.webp': [1000, 1000],
  '/blog/smart-curtain-installation.webp': [1200, 1200],
  '/images/P001_curtain.webp': [1000, 1000],
  '/images/P002_screening.webp': [1000, 1000],
  '/images/P003_Snake curtain.webp': [1000, 1000],
  '/images/P004_Roman blind.webp': [1000, 1000],
  '/images/P005_roller blind.webp': [1000, 1000],
  '/images/P006_Aluminum blinds.webp': [1000, 1000],
  '/images/P007_Log blinds.webp': [1000, 1000],
  '/images/P008_Bamboo curtain.webp': [1000, 1000],
  '/images/P009_accordion curtain.webp': [1000, 1000],
  '/images/P010_dimming curtain.webp': [1000, 1000],
  '/images/P011_Soft gauze curtains.webp': [1000, 1000],
  '/images/P012_hospital curtains.webp': [1000, 1000],
  '/images/P013_straight blinds.webp': [1000, 1000],
  '/location_img/city-hero/new-taipei-desktop.webp': [1672, 941],
  '/location_img/city-hero/taipei-desktop.webp': [1672, 941],
};

export function absoluteUrl(path = '/'): string {
  if (/^https?:\/\//.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${SITE_URL}${normalizedPath}`;
}

export function productPath(product: { canonicalSlug?: string; slug?: string; id: string }): string {
  return `/products/${product.canonicalSlug || product.slug || product.id}/`;
}

export function buildCanonicalUrl(path: string): string {
  return absoluteUrl(path);
}

export function isLegacyProductIdPath(value: string): boolean {
  return /^P\d{3}$/i.test(value);
}

export function buildCalculatorUrl(productId?: string, areaId?: string): string {
  const params = new URLSearchParams();
  if (productId) {
    params.set('product', productId);
  }
  if (areaId) {
    params.set('area', areaId);
  }
  const query = params.toString();
  return query ? `/calculator/?${query}` : '/calculator/';
}

function getOgImageDimensions(url: string) {
  try {
    const { origin, pathname } = new URL(url);
    return origin === SITE_URL ? ogImageDimensions[decodeURI(pathname)] : undefined;
  } catch {
    return undefined;
  }
}

export function buildOgImage(image = DEFAULT_OG_IMAGE, alt = DEFAULT_OG_IMAGE_ALT) {
  const url = absoluteUrl(image);
  const dimensions = getOgImageDimensions(url);
  if (!dimensions) return { url, alt };

  const [width, height] = dimensions;
  return { url, alt, width, height };
}

type OgTwitterInput = {
  title: string;
  description: string;
  path: string;
  image?: string;
  imageAlt?: string;
  type?: 'website' | 'article' | 'product';
};

export function buildOgTwitterMeta({
  title,
  description,
  path,
  image: imagePath,
  imageAlt,
  type = 'website',
}: OgTwitterInput) {
  const canonical = buildCanonicalUrl(path);
  const image = buildOgImage(imagePath, imageAlt);

  return {
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      images: [image],
      locale: 'zh_TW',
      type,
    },
    twitter: {
      card: 'summary_large_image' as const,
      title,
      description,
      images: [image.url],
    },
  };
}
