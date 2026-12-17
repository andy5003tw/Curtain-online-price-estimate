const analyticsHostname = 'online.hong-sen.com';
const measurementId = 'G-P5Y4Z28FEE';
const analyticsScriptId = 'hong-sen-analytics';

type AnalyticsWindow = Window & {
  dataLayer?: IArguments[];
  gtag?: (...args: unknown[]) => void;
};

type ContactEvent = 'line_click' | 'phone_click';
type LinkLocation = 'header' | 'float' | 'inline' | 'mobile_bar';

export function initializeAnalytics() {
  const browser = window as AnalyticsWindow;
  if (browser.location.hostname !== analyticsHostname) return null;
  if (document.getElementById(analyticsScriptId)) return browser;

  const dataLayer = (browser.dataLayer ??= []);
  browser.gtag ??= function () {
    // eslint-disable-next-line prefer-rest-params -- Keep the Google tag command format.
    dataLayer.push(arguments);
  };
  browser.gtag('js', new Date());
  browser.gtag('config', measurementId, { cookie_domain: 'hong-sen.com' });

  const script = document.createElement('script');
  script.id = analyticsScriptId;
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
  document.head.appendChild(script);
  return browser;
}

function pageReferrerOrigin() {
  try {
    return new URL(document.referrer).origin;
  } catch {
    return '';
  }
}

function trackEvent(
  event: ContactEvent | 'calculator_estimate',
  details: { link_location: LinkLocation } | { product_id: string },
) {
  const browser = initializeAnalytics();
  if (!browser?.gtag) return;

  const { origin, pathname } = browser.location;
  browser.gtag('event', event, {
    ...details,
    page_path: pathname,
    page_location: `${origin}${pathname}`,
    page_referrer: pageReferrerOrigin(),
  });
}

function contactEvent(href: string): ContactEvent | undefined {
  if (/^tel:/i.test(href)) return /\d/.test(href.slice(4)) ? 'phone_click' : undefined;

  try {
    const { protocol, hostname } = new URL(href, document.baseURI);
    if (protocol === 'https:' && (hostname === 'line.me' || hostname === 'lin.ee')) return 'line_click';
  } catch {
    return undefined;
  }
}

export function trackContactLink(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0) return;
  const path = event.composedPath();
  const link = path.find(target => target instanceof HTMLAnchorElement);
  const href = link?.getAttribute('href')?.trim();
  if (!href) return;

  const name = contactEvent(href);
  if (!name) return;

  const fromMobileBar = path.some(
    target => target instanceof Element && target.getAttribute('data-contact-location') === 'mobile_bar',
  );
  if (fromMobileBar) {
    trackEvent(name, { link_location: 'mobile_bar' });
    return;
  }
  // The event path retains the header even when a menu closes during the click.
  const location = path.some(target => target instanceof Element && target.classList.contains('floating-line-wrapper'))
    ? 'float'
    : path.some(target => target instanceof Element && target.tagName === 'HEADER') ? 'header' : 'inline';
  trackEvent(name, { link_location: location });
}

export function trackCalculatorEstimate(productId: string) {
  if (/^P\d{3,}$/.test(productId)) trackEvent('calculator_estimate', { product_id: productId });
}
