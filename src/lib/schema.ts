import { absoluteUrl, buildCanonicalUrl } from './seo';

export const WEBSITE_ID = `${absoluteUrl('/')}#website`;

export function blogArticleIdentity(id: string) {
  const url = buildCanonicalUrl(`/blog/${id}/`);
  return { '@id': `${url}#article`, url };
}

export function serializeJsonLd(schema: object): string {
  return JSON.stringify(schema).replace(/</g, '\\u003c');
}
