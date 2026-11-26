import { absoluteUrl } from './seo';

export const WEBSITE_ID = `${absoluteUrl('/')}#website`;

export function serializeJsonLd(schema: object): string {
  return JSON.stringify(schema).replace(/</g, '\\u003c');
}
