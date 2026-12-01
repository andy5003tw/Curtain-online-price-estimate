import { MetadataRoute } from 'next';
import { products } from '@/data/products';
import { knowledgePosts } from '@/data/knowledgePosts';
import { pillarPages } from '@/data/pillarPages';
import { locationPages } from '@/data/locationPages';
import { absoluteUrl, productPath } from '@/lib/seo';

export const dynamic = 'force-static';

const coreLastModified: Partial<Record<string, string>> = {
  '/': '2026-12-01',
  '/about/': '2026-11-05',
  '/location/': '2026-11-26',
  '/products/': '2026-12-01',
  '/calculator/': '2026-11-18',
  '/cases/': '2026-09-25',
  '/blog/': '2026-11-25',
};

const pillarLastModified: Partial<Record<string, string>> = {
  blackout: '2026-11-26',
  'living-room': '2026-11-18',
};

// The 11/26 release updated the Service entities on all published area pages.
const geoServiceSchemaLastModified = '2026-11-26';

export default function sitemap(): MetadataRoute.Sitemap {
  // Core static pages
  const staticPages = [
    '/',
    '/about/',
    '/location/',
    '/products/',
    '/calculator/',
    '/cases/',
    '/blog/',
  ].map(route => ({
    url: absoluteUrl(route),
    lastModified: coreLastModified[route],
    changeFrequency: 'monthly' as const,
    priority: route === '/' ? 1 : 0.8,
  }));

  // Dynamic product pages
  const productPages = products.map(product => ({
    url: absoluteUrl(productPath(product)),
    lastModified: product.updatedAt,
    changeFrequency: 'monthly' as const,
    priority: 0.85,
  }));

  const curtainPages = pillarPages.map(page => ({
    url: absoluteUrl(`/curtain/${page.id}/`),
    lastModified: pillarLastModified[page.id],
    changeFrequency: 'monthly' as const,
    priority: 0.75,
  }));

  const geoPages = locationPages.map(page => ({
    url: absoluteUrl(`/location/${page.id}/`),
    lastModified: page.lastModified > geoServiceSchemaLastModified ? page.lastModified : geoServiceSchemaLastModified,
    changeFrequency: 'monthly' as const,
    priority: 0.8,
  }));

  // Dynamic blog posts
  const blogPosts = knowledgePosts.map(post => ({
    url: absoluteUrl(`/blog/${post.id}/`),
    lastModified: post.updatedAt ?? post.date,
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  return [...staticPages, ...productPages, ...curtainPages, ...geoPages, ...blogPosts];
}
