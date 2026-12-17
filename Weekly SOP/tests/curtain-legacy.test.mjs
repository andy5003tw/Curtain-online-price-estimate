import test from 'node:test';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'../..');
for(const file of ['test-seo-geo-round-gate.mjs','test-seo-geo-historical-deployment.mjs','test-weekly-sop-controls.mjs']){
  test('舊流程與發布阻擋 · '+file,async()=>{
    await promisify(execFile)(process.execPath,[path.resolve(root,'scripts',file)],{cwd:root,windowsHide:true,timeout:60000});
  });
}
