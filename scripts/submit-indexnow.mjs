import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const origin = 'https://online.hong-sen.com';
const endpoint = 'https://api.indexnow.org/indexnow';
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function requireCheck(condition, message) {
  if (!condition) throw new Error(message);
}

function tagAttributes(html, tag) {
  const tags = html.matchAll(new RegExp(`<${tag}\\b[^>]*>`, 'gi'));
  return Array.from(tags, ([raw]) => Object.fromEntries(Array.from(
    raw.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g),
    ([, name, doubleQuoted, singleQuoted, unquoted]) => [name.toLowerCase(), doubleQuoted ?? singleQuoted ?? unquoted],
  )));
}

async function run() {
  const [verificationFile, urlsFile, receiptFile, mode, ...extras] = process.argv.slice(2);
  requireCheck(verificationFile && urlsFile && receiptFile && extras.length === 0 && (!mode || mode === '--submit'),
    'Usage: node scripts/submit-indexnow.mjs <public-verification.json> <changed-urls.txt> <receipt.json> [--submit]');

  const evidenceBytes = await readFile(verificationFile);
  const evidence = JSON.parse(evidenceBytes);
  const urls = (await readFile(urlsFile, 'utf8')).trim().split(/\r?\n/).map(line => line.trim());
  requireCheck(Array.isArray(evidence.files) && new Set(urls).size === urls.length && urls.length <= 10000,
    'Expected a public verification file and a unique list of changed URLs.');
  const files = new Map(evidence.files.map(file => [file.path, file]));

  const keyFiles = (await readdir('public')).filter(name => /^[a-f0-9]{32}\.txt$/.test(name));
  requireCheck(keyFiles.length === 1, 'Expected one IndexNow key file in public/.');
  const key = keyFiles[0].slice(0, -4);
  requireCheck((await readFile(`public/${keyFiles[0]}`, 'utf8')).trim() === key, 'Local IndexNow key file content differs from the file name.');
  const keyLocation = `${origin}/${keyFiles[0]}`;
  const keyResponse = await fetch(keyLocation, { redirect: 'manual', signal: AbortSignal.timeout(12000) });
  requireCheck(keyResponse.status === 200 && (await keyResponse.text()).trim() === key, 'Public IndexNow key verification failed.');

  const verifiedUrls = [];
  for (const url of urls) {
    const route = new URL(url);
    requireCheck(route.origin === origin && url === `${origin}${route.pathname}` && /^(?:\/[a-z0-9-]+)*\/$/.test(route.pathname),
      `Expected a canonical URL on ${origin}: ${url}`);
    const file = files.get(`${route.pathname.slice(1)}index.html`);
    requireCheck(file?.matches === true && file.status === 200 && /^[a-f0-9]{64}$/.test(file.local_sha256)
      && file.local_sha256 === file.response_sha256, `No matching public release evidence for ${url}`);

    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(12000) });
    const bytes = Buffer.from(await response.arrayBuffer());
    const html = bytes.toString('utf8');
    const canonicals = tagAttributes(html, 'link').filter(tag => tag.rel?.toLowerCase() === 'canonical');
    const directives = tagAttributes(html, 'meta')
      .filter(tag => ['robots', 'bingbot'].includes(tag.name?.toLowerCase()))
      .map(tag => tag.content);
    directives.push(response.headers.get('x-robots-tag'));
    requireCheck(response.status === 200 && sha256(bytes) === file.response_sha256
      && canonicals.length === 1 && canonicals[0].href === url
      && !directives.some(value => /\b(?:noindex|none)\b/i.test(value ?? '')),
    `Current public page did not match the verified indexable release: ${url}`);
    verifiedUrls.push({ url, sha256: file.response_sha256 });
  }

  if (mode !== '--submit') {
    console.log(`Dry run: public key and ${verifiedUrls.length} changed URLs verified.`);
    return;
  }

  const receipt = {
    endpoint,
    host: new URL(origin).host,
    verificationSha256: sha256(evidenceBytes),
    urls: verifiedUrls,
    startedAt: new Date().toISOString(),
    status: 'pending_receipt',
  };
  const save = (options) => writeFile(receiptFile, `${JSON.stringify(receipt, null, 2)}\n`, options);
  // The exclusive receipt prevents a repeat POST if the same batch is rerun.
  await save({ flag: 'wx' });
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: receipt.host, key, keyLocation, urlList: urls }),
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    receipt.status = 'transport_unknown';
    receipt.completedAt = new Date().toISOString();
    await save();
    throw new Error('IndexNow response unknown. Check Bing before repeating this batch.');
  }
  receipt.httpStatus = response.status;
  receipt.completedAt = new Date().toISOString();
  receipt.status = response.status === 200 ? 'received' : response.status === 202 ? 'received_pending_key_validation' : 'rejected';
  await save();
  await response.body?.cancel();
  requireCheck(response.status === 200 || response.status === 202, `IndexNow returned HTTP ${response.status}.`);
  console.log(`IndexNow HTTP ${response.status}: ${verifiedUrls.length} URLs.`);
}

run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
