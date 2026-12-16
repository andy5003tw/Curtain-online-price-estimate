import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {pathToFileURL} from 'node:url';
import {authorize,connect,dpapi,property} from '../lib/weekly-auth.mjs';

test('cancelled and timed out desktop consent preserve the previous encrypted authorization',async t=>{
  const home=await fs.mkdtemp(path.join(os.tmpdir(),'hongsen-consent-'));
  const original=process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA=home;
  const dest=path.join(home,'CurtainOnline/WeeklySOP/desktop.dpapi');
  const client=path.join(home,'synthetic.json');
  t.after(async()=>{
    t.mock.restoreAll();
    syncBuiltinESMExports();
    if(original===undefined)delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA=original;
    await fs.rm(home,{recursive:true,force:true});
  });
  await fs.mkdir(path.dirname(dest),{recursive:true});
  await fs.writeFile(dest,'saved');
  await fs.writeFile(client,JSON.stringify({installed:{client_id:'test.apps.googleusercontent.com',client_secret:'dummy'}}));
  let silent=false,callback;
  t.mock.method(childProcess,'spawnSync',(command,args)=>{
    assert.equal(command,'rundll32.exe');
    if(!silent){
      const values=new URL(args[1]).searchParams;
      const url=new URL(values.get('redirect_uri'));
      assert.equal(url.hostname,'127.0.0.1');
      callback=(async()=>{
        const wrong=await fetch(url);
        assert.equal(wrong.status,400);
        url.searchParams.set('state',values.get('state'));
        url.searchParams.set('error','access_denied');
        const res=await fetch(url);
        assert.equal(res.headers.get('cache-control'),'no-store');
        assert.match(await res.text(),/replaceState/);
      })();
    }
    return {status:0};
  });
  syncBuiltinESMExports();
  await assert.rejects(authorize(client),/取消/);
  await callback;
  silent=true;
  const nativeTimeout=globalThis.setTimeout;
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>nativeTimeout(fn,ms===300000?10:ms,...args));
  await assert.rejects(authorize(client),/逾時/);
  assert.equal(await fs.readFile(dest,'utf8'),'saved');
});

test('revoked offline authorization reports a sanitized failure',async()=>{
  await assert.rejects(connect({refresh_token:'dummy'},async()=>Response.json(
    {error:'invalid_grant',error_description:'dummy'},{status:400})),
    err=>err.status===401 && /離線授權已失效.*重新連線 GSC/.test(err.message) && !err.message.includes('dummy'));
});

test('migration probes both scopes before it saves Windows ciphertext and leaves legacy files intact',
  {skip:process.platform!=='win32'},async t=>{
    const directory=await fs.mkdtemp(path.join(os.tmpdir(),'curtain-saved-auth-'));
    const localAppData=process.env.LOCALAPPDATA;
    process.env.LOCALAPPDATA=path.join(directory,'profile');
    t.after(async()=>{
      if (localAppData===undefined) delete process.env.LOCALAPPDATA;
      else process.env.LOCALAPPDATA=localAppData;
      await fs.rm(directory,{recursive:true,force:true});
    });
    for (const subdir of ['config','credentials','lib']) await fs.mkdir(path.join(directory,subdir));
    for (const file of ['lib/weekly-auth.mjs','lib/weekly-gsc-data.mjs','config/site-config.json']) {
      await fs.copyFile(new URL('../'+file,import.meta.url),path.join(directory,file));
    }
    const clientFile=path.join(directory,'credentials','gsc-oauth-client.json');
    const tokenFile=path.join(directory,'credentials','gsc-oauth-token.json');
    const installed={client_id:'fixture.apps.googleusercontent.com',client_secret:'fixture-secret'};
    const legacy=JSON.stringify({refresh_token:'fixture-refresh',access_token:'fixture-expired'});
    await fs.writeFile(clientFile,JSON.stringify({installed}));
    await fs.writeFile(tokenFile,legacy);
    const {connectSaved,hasAuth}=await import(pathToFileURL(path.join(directory,'lib','weekly-auth.mjs')).href);
    assert.equal(await hasAuth(),true);
    const scopes=[];
    let failed=true;
    t.mock.method(globalThis,'fetch',async(url,options)=>{
      if (url.endsWith('/token')) {
        assert.equal(options.body.get('scope'),'https://www.googleapis.com/auth/webmasters.readonly');
        assert.equal(options.body.get('refresh_token'),'fixture-refresh');
        return Response.json({access_token:'fixture-access'});
      }
      assert.equal(options.headers.Authorization,'Bearer fixture-access');
      if (url.endsWith('/sites')) return Response.json({siteEntry:[{siteUrl:property,permissionLevel:'siteOwner'}]});
      assert.ok(url.endsWith('/'+encodeURIComponent(property)+'/searchAnalytics/query'));
      const body=JSON.parse(options.body);
      scopes.push(body.scope);
      if (body.scope==='generativeAi' && failed) return Response.json({}, {status:403});
      return Response.json({rows:[]});
    });
    const saved=path.join(process.env.LOCALAPPDATA,'CurtainOnline','WeeklySOP','desktop.dpapi');
    await assert.rejects(connectSaved(),/HTTP 403/);
    await assert.rejects(fs.stat(saved),{code:'ENOENT'});
    failed=false;
    await connectSaved();
    assert.deepEqual(scopes,['overall','generativeAi','overall','generativeAi']);
    const ciphertext=await fs.readFile(saved);
    assert.doesNotMatch(ciphertext.toString('utf8'),/fixture/);
    assert.deepEqual(JSON.parse(dpapi(ciphertext,true)),{...installed,refresh_token:'fixture-refresh'});
    assert.equal(await fs.readFile(tokenFile,'utf8'),legacy);
    await fs.unlink(clientFile);
    await fs.unlink(tokenFile);
    assert.equal(await hasAuth(),true);
    const api=await connectSaved();
    assert.equal(typeof api.query,'function');
    assert.deepEqual(scopes,['overall','generativeAi','overall','generativeAi']);
});

test('a second 401 points to Setup and never reports Google response bodies',async()=>{
  await assert.rejects(connect({},async url=>url.endsWith('/token') ?
    Response.json({access_token:'expired-token'}) :
    new Response('private Google response',{status:401}),'expired-token'),
  err=>err.status===401 && /重新連線 GSC/.test(err.message) && !err.message.includes('private Google'));
});
