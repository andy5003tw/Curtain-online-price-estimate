// Published inventory and counts from the 2026-12-10 execution plan.
export const baseline = { pages: 63, products: 13, redirects: 52, articles: 10, articleFaqs: 29 };
export const baselinePaths = `
/
/about/
/location/
/products/
/calculator/
/cases/
/blog/
/products/custom-curtains/
/products/seamless-sheer-curtains/
/products/s-fold-curtains/
/products/hospital-curtains/
/products/roman-shades/
/products/roller-blinds/
/products/aluminum-blinds/
/products/wooden-blinds/
/products/bamboo-blinds/
/products/honeycomb-blinds/
/products/zebra-blinds/
/products/soft-sheer-blinds/
/products/vertical-blinds/
/curtain/blackout/
/curtain/living-room/
/location/taipei/
/location/new-taipei/
/location/sanchong/
/location/daan/
/location/zhongshan/
/location/shilin/
/location/neihu/
/location/xinyi/
/location/songshan/
/location/zhongzheng/
/location/beitou/
/location/banqiao/
/location/xinzhuang/
/location/luzhou/
/location/zhonghe/
/location/wenshan/
/location/nangang/
/location/wanhua/
/location/datong/
/location/yonghe/
/location/xindian/
/location/tucheng/
/location/linkou/
/location/xizhi/
/location/taishan/
/location/wugu/
/location/shulin/
/location/yingge/
/location/sanxia/
/location/danshui/
/location/bali/
/blog/buying-guide-for-different-spaces/
/blog/material-and-style-deep-dive/
/blog/budget-allocation-for-curtains/
/blog/curtain-cleaning-and-maintenance/
/blog/curtain-measurement-and-installation/
/blog/blackout-curtain-guide/
/blog/s-curtain-vs-vertical-blind/
/blog/curtain-price-guide-2026/
/blog/prevent-curtain-mold/
/blog/smart-curtain-installation/
`.trim().split('\n');

export const productPaths = new Map([
  'custom-curtains', 'seamless-sheer-curtains', 's-fold-curtains', 'roman-shades',
  'roller-blinds', 'aluminum-blinds', 'wooden-blinds', 'bamboo-blinds',
  'honeycomb-blinds', 'zebra-blinds', 'soft-sheer-blinds', 'hospital-curtains',
  'vertical-blinds',
].map((slug, index) => ['P' + String(index + 1).padStart(3, '0'), '/products/' + slug + '/']));

export const caseProducts = new Map([
  ['sanchong-s-fold', 'P003'],
  ['banqiao-roller', 'P005'],
  ['zhonghe-aluminum', 'P006'],
]);

export const priceGuide = '/blog/curtain-price-guide-2026/';
export const companyId = 'https://www.hong-sen.com/#business';
