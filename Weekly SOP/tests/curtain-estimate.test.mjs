import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {allowedRequest,twoWindows} from '../lib/curtain-estimate.mjs';

test('anonymous estimates allow only public reads and the same-site calculator POST',()=>{
  const request=(suffix,verb='GET',host='https://online.hong-sen.com')=>allowedRequest({url:()=>host+suffix,method:()=>verb});
  assert.ok(request('/cases/'));
  assert.ok(request('/api/calc.php','POST'));
  assert.equal(request('/api/send.php','POST'),false);
  assert.equal(request('/api/calc.php','POST','https://hong-sen.com'),false);
  assert.equal(request('/api/export.php'),false);
  assert.equal(request('/products/','POST'),false);
});
test('project installation minimum applies once to the sum of two windows',()=>{
  const window={material_cost:1600,install_cost:325};
  assert.equal(twoWindows([window,window],1300).amount,4500);
  assert.equal(twoWindows([window,{...window,install_cost:1100}],1300).amount,4625);
});

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = await fs.readFile(path.join(root, 'lib/curtain-estimate.mjs'), 'utf8');

test('browser audit retains nine UI runs, strict request allowlist and readable exports', async () => {
  assert.match(source, /for \(const viewport of viewports\) for \(const c of scenarios\)/);
  assert.deepEqual([...source.matchAll(/id: 'P00[356]'/g)].map(m => m[0]).length, 3);
  assert.match(source, /\/api\/calc\.php/);
  assert.match(source, /allowedRead.*req\.method\(\) === 'GET'/s);
  assert.match(source, /allowedCalc.*req\.method\(\) === 'POST'/s);
  assert.match(source, /route\.abort\(\)/);
  assert.match(source, /\/calculator\/\?product=P007&area=sanchong/);
  assert.match(source, /writeFile\(path\.join\(dir, 'estimates\.json'/);
  assert.match(source, /writeFile\(path\.join\(dir, 'estimates\.html'/);
  assert.match(source, /page\('估價器瀏覽器檢查'/);
  assert.doesNotMatch(source, /tel:|line\.me|submit\(/i);
});
