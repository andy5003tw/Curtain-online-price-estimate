import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const out = path.resolve(process.argv[2] ?? 'out');
const sharp = createRequire(path.join(root, 'package.json'))('sharp');
const site = 'https://online.hong-sen.com';
const fallback = `${site}/banner_img/banner_01.webp`;
const p006Alt = '陽光透過整排落地窗上的水平鋁百葉，在地面投下條紋光影';
const sitemap = await readFile(path.join(out, 'sitemap.xml'), 'utf8');
const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
const imageSizes = new Map();
const errors = [];
let matches = 0;

function check(condition, detail) {
  if (!condition) errors.push(detail);
  return condition;
}

function getMeta(html, field) {
  return html.match(new RegExp(`<meta (?:name|property)="${field}" content="([^"]*)"`))?.[1];
}

async function verify(htmlPath, label, is404 = false) {
  const html = await readFile(htmlPath, 'utf8');
  const image = getMeta(html, 'og:image');
  const twitter = getMeta(html, 'twitter:image');
  check(twitter === image, `${label}: Twitter differs from OG image`);
  if (is404) {
    check(image === fallback, `${label}: incorrect 404 fallback ${image}`);
    check(/name="robots" content="noindex\b/.test(html), `${label}: missing noindex`);
    check(!/<link[^>]+rel="canonical"/.test(html), `${label}: unexpected canonical`);
  }

  if (label === '/products/aluminum-blinds/') {
    const images = [...html.matchAll(/<img\b[^>]*\bsrc="\/images\/P006_Aluminum(?: |%20)blinds\.webp"[^>]*>/g)].map(([tag]) => tag);
    check(images.length === 2, `${label}: expected matching hero and gallery image`);
    check(images.every(image => image.includes(`alt="${p006Alt}"`)), `${label}: incorrect hero or gallery alt`);
    check(getMeta(html, 'og:image:alt') === p006Alt, `${label}: incorrect OG alt`);
    check(getMeta(html, 'twitter:image:alt') === p006Alt, `${label}: incorrect Twitter alt`);
  }

  if (!check(image?.startsWith(`${site}/`), `${label}: invalid OG URL ${image}`)) return;
  if (!imageSizes.has(image)) {
    const imagePath = path.join(out, decodeURI(new URL(image).pathname));
    try {
      imageSizes.set(image, (await sharp(imagePath).metadata()).autoOrient);
    } catch (error) {
      imageSizes.set(image, undefined);
      errors.push(`${label}: could not read share image ${imagePath}: ${error.message}`);
    }
  }
  const dimensions = imageSizes.get(image);
  if (!dimensions) return;
  const width = Number(getMeta(html, 'og:image:width'));
  const height = Number(getMeta(html, 'og:image:height'));
  if (check(width === dimensions.width && height === dimensions.height,
    `${label}: ${width}x${height} declared, ${dimensions.width}x${dimensions.height} actual`)) matches++;

  for (const field of ['width', 'height']) {
    const twitterDimension = getMeta(html, `twitter:image:${field}`);
    if (twitterDimension !== undefined) {
      check(Number(twitterDimension) === dimensions[field], `${label}: incorrect Twitter image ${field}`);
    }
  }
}

check(routes.length === 63, `Expected 63 sitemap routes, found ${routes.length}`);
for (const route of routes) {
  await verify(path.join(out, decodeURI(route), 'index.html'), route);
}
check(imageSizes.size === 29, `Expected 29 sitemap images, found ${imageSizes.size}`);
for (const file of ['404/index.html', '404.html', '_not-found/index.html']) {
  await verify(path.join(out, file), `/${file}`, true);
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
console.log(`${matches}/${routes.length + 3} share image size checks passed across ${routes.length} sitemap routes and three 404 exports.`);
