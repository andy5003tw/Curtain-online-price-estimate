import {spawnSync} from 'node:child_process';
import {randomBytes, createHash} from 'node:crypto';
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {isoDate, property, ptDate, shiftDate, urlInProperty} from './weekly-gsc-data.mjs';

export {property};
const scope = 'https://www.googleapis.com/auth/webmasters.readonly';
const sites = 'https://www.googleapis.com/webmasters/v3/sites';
const tokenEndpoint = 'https://oauth2.googleapis.com/token';
const storage = () => path.join(process.env.LOCALAPPDATA, 'CurtainOnline', 'WeeklySOP', 'desktop.dpapi');
const defaultClientFile = fileURLToPath(new URL('../credentials/gsc-oauth-client.json', import.meta.url));
const defaultTokenFile = fileURLToPath(new URL('../credentials/gsc-oauth-token.json', import.meta.url));
const reconnect = '請在「設定與維護」重新連線 GSC。';
const random = () => randomBytes(32).toString('base64url');

// Only ciphertext goes to disk. Neither the client secret nor the token appears in arguments.
export function dpapi(input, decrypt = false) {
    const method = decrypt ? 'Unprotect' : 'Protect';
    const script = '$b=[Convert]::FromBase64String([Console]::In.ReadToEnd());' +
        '$r=[Security.Cryptography.ProtectedData]::' + method + '($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);' +
        '[Console]::Write([Convert]::ToBase64String($r))';
    const p = spawnSync('pwsh.exe', ['-NoProfile','-NonInteractive','-Command',script], {
        input: Buffer.from(input).toString('base64'), encoding:'utf8', windowsHide:true, timeout:15000
    });
    if (p.status !== 0 || !p.stdout) throw Error('Windows 使用者加密失敗，請使用原 Windows 帳號重新設定。');
    return Buffer.from(p.stdout,'base64');
}
export async function hasAuth() {
    const isFile = file => fs.lstat(file).then(s => s.isFile(), () => false);
    return Boolean(process.env.LOCALAPPDATA) && (await isFile(storage()) ||
        ((await isFile(defaultClientFile)) && (await isFile(defaultTokenFile))));
}

async function readBounded(file) {
    if (!(await fs.lstat(file)).isFile()) throw Error();
    const handle = await fs.open(file,'r');
    try {
        const limit = 65536;
        if ((await handle.stat()).size > limit) throw Error();
        const bytes = await handle.readFile();
        if (bytes.length > limit) throw Error();
        return bytes;
    } finally {
        await handle.close();
    }
}

function parseJson(bytes) {
    return JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
}

function validClient({client_id,client_secret}) {
    return typeof client_id === 'string' && /^[\w.-]+\.apps\.googleusercontent\.com$/.test(client_id) &&
        typeof client_secret === 'string' && client_secret.trim();
}

async function readClient(file) {
    try {
        const {client_id,client_secret} = parseJson(await readBounded(file)).installed;
        const client = {client_id,client_secret};
        if (!validClient(client)) throw Error();
        return client;
    } catch { throw Error('請選擇 Google Cloud 的 Desktop app 用戶端 JSON。'); }
}

function checkedRecord({client_id,client_secret,refresh_token}) {
    const record = {client_id,client_secret,refresh_token};
    if (!validClient(record) || typeof refresh_token !== 'string' || !refresh_token.trim()) throw Error();
    return record;
}

async function saveAuth(record) {
    const dest = storage(), temp = dest+'.'+random();
    await fs.mkdir(path.dirname(dest),{recursive:true});
    try {
        await fs.writeFile(temp,dpapi(JSON.stringify(record)),{flag:'wx'});
        await fs.rename(temp,dest);
    } finally {
        await fs.rm(temp,{force:true});
    }
}

export async function connectSaved() {
    if (!process.env.LOCALAPPDATA) throw Error('找不到 Windows 使用者資料目錄。'+reconnect);
    const dest = storage();
    const encrypted = await fs.lstat(dest).catch(error => {
        if (error.code !== 'ENOENT') throw Error('無法讀取 Windows 使用者授權。'+reconnect);
        return null;
    });
    if (encrypted) {
        let record;
        try { record = checkedRecord(parseJson(dpapi(await readBounded(dest),true))); }
        catch { throw Error('無法解密，請用原 Windows 帳號。'+reconnect); }
        return connect(record);
    }
    let record;
    try {
        const client = await readClient(defaultClientFile);
        const legacy = parseJson(await readBounded(defaultTokenFile));
        record = checkedRecord({ ...client, refresh_token:legacy.refresh_token });
    } catch { throw Error('尚未連線，或本站原有授權資料無法讀取。'+reconnect); }
    const api = await connect(record);
    await probe(api);
    await saveAuth(record);
    return api;
}

async function token(fields, request=fetch) {
    let res;
    try { res = await request(tokenEndpoint,{method:'POST',body:new URLSearchParams(fields),signal:AbortSignal.timeout(20000)}); }
    catch { throw Error('無法連線至 Google 授權服務，請檢查網路後重試。'); }
    if (res.status === 429 || res.status >= 500) throw Object.assign(Error('Google 授權服務暫時無法使用，請稍後重試。'),
        {status:res.status,retryable:true});
    const result = await res.json().catch(() => null);
    if (!res.ok) {
        const reason = {
            invalid_grant: 'Google 離線授權已失效或撤銷。',
            invalid_client: 'Google 桌面用戶端驗證失敗。',
            invalid_scope: 'Google 拒絕 Search Console 唯讀授權範圍。',
        }[result?.error];
        throw Object.assign(Error((typeof reason === 'string' ? reason : 'Google 授權失效或被拒絕。')+reconnect), {status:401});
    }
    if (typeof result?.access_token !== 'string' || !result.access_token) throw Error('Google 沒有傳回有效授權。');
    if (result.scope !== undefined && (typeof result.scope !== 'string' || result.scope.trim() !== scope))
        throw Object.assign(Error('Google 授權範圍須為 Search Console 唯讀。'+reconnect),
        {status:401});
    return result;
}
export function consentUrl(client, redirect, state, verifier) {
    return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id:client.client_id,redirect_uri:redirect,scope,state,response_type:'code',access_type:'offline',
        prompt:'consent select_account',code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')
    });
}
export async function authorize(file = defaultClientFile, progress = () => {}) {
    if (!process.env.LOCALAPPDATA) throw Error('找不到 Windows 使用者資料目錄，請在自己的 Windows 帳號重新設定。');
    const client = await readClient(file);
    const state = random(), verifier = random();
    const server = createServer();
    await new Promise((ok, no) => server.once('error',no).listen(0,'127.0.0.1',ok));
    const redirect = 'http://127.0.0.1:' + server.address().port + '/';
    let code, timer;
    try {
        progress('請在瀏覽器選擇有本站 GSC 權限的帳號。等待授權，最多五分鐘。');
        code = await new Promise((ok,no) => {
            timer = setTimeout(() => no(Error('等待 Google 授權逾時，請重新設定。')),300000);
            server.on('request',(req,res) => {
                let url;
                try {url=new URL(req.url,redirect);} catch {res.writeHead(400).end();return;}
                if (req.method !== 'GET' || url.origin+'/' !== redirect || url.pathname !== '/' || url.searchParams.get('state') !== state) {
                    res.writeHead(400).end(); return;
                }
                res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
                const value = url.searchParams.get('code');
                res.end('<!doctype html><title>Curtain Online Weekly SOP</title><script>history.replaceState(null,"","/")</script>請回到 Curtain Online Weekly SOP 檢視授權結果。', () => {
                    value ? ok(value) : no(Error('已取消 Google 授權。'));
                });
            });
            const opener = spawnSync('rundll32.exe',['url.dll,FileProtocolHandler',consentUrl(client,redirect,state,verifier)],{windowsHide:true,timeout:12000});
            if (opener.status !== 0) no(Error('無法開啟預設瀏覽器。'));
        });
    } finally {clearTimeout(timer);server.close();server.closeAllConnections();}
    const auth = await token({...client,code,code_verifier:verifier,redirect_uri:redirect,grant_type:'authorization_code'});
    if (typeof auth.refresh_token !== 'string' || !auth.refresh_token) throw Error('未取得離線更新權杖，請重新授權。');
    const record = {...client,refresh_token:auth.refresh_token};
    const api = await connect(record,fetch,auth.access_token);
    await probe(api);
    await saveAuth(record);
}
export async function connect(record, request=fetch, accessToken, sleep=pause) {
    if (!record) return connectSaved();
    const account = record;
    let bearer=accessToken, pending;
    async function call(url,body) {
        let renewed = false;
        for(let i=0;i<4;i++) {
            if (!bearer) {
                pending ??= token({...account,scope,grant_type:'refresh_token'},request).then(result => {
                    bearer = result.access_token;
                }).finally(()=>{pending=null;});
                await pending;
            }
            const sentBearer = bearer;
            let res;
            try {
                res = await request(url,{headers:{Authorization:'Bearer '+sentBearer,'Content-Type':'application/json'},
                    method:body?'POST':'GET',body:body && JSON.stringify(body),signal:AbortSignal.timeout(25000)});
                if (res.ok) return await res.json();
            } catch {
                res=undefined;
                if(i===3) throw Object.assign(Error('Google 連線中斷或逾時，已重試 3 次。'),
                    {retryable:true,retryExhausted:true,attempts:4});
            }
            if (res?.status === 401 && !renewed && i < 3) {
                renewed = true;
                if (bearer === sentBearer) bearer = null;
                continue;
            }
            if (res && (i===3 || (res.status!==429 && res.status<500))) {
                const message = {
                    401:'。授權失效。'+reconnect,
                    403:'，請確認 API 已啟用及網址前置字元資源權限。',
                }[res.status] ?? '，請稍後重試。';
                const error=Error('GSC HTTP '+res.status+(i?'，已重試 '+i+' 次':'')+message);
                throw Object.assign(error,{status:res.status,retryExhausted:true,attempts:i+1});
            }
            await sleep(Math.min(30000,Math.max(2**i, Number(res?.headers.get('retry-after')) || 0)*1000));
        }
    }
    const list = await call(sites);
    if (!Array.isArray(list?.siteEntry) ||
        !list.siteEntry.some(s=>s?.siteUrl===property && ['siteOwner','siteFullUser','siteRestrictedUser'].includes(s.permissionLevel)))
        throw Error('此帳號無法讀取 '+property+'，請檢查網址前置字元資源權限。');
    return {
        query:body=>call(sites+'/'+encodeURIComponent(property)+'/searchAnalytics/query',body),
        inspect:async inspectionUrl=>{
            if (!urlInProperty(inspectionUrl)) throw Error('索引查核網址須位於本站固定的網址前置字元資源。');
            return call('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',{inspectionUrl,siteUrl:property,languageCode:'zh-TW'});
        }
    };
}
export async function probe(api) {
    const endDate = ptDate(new Date());
    const startDate = shiftDate(endDate,-14);
    for (const scope of ['overall','generativeAi']) {
        const result = await api.query({type:'web',scope,dataState:'final',dimensions:['date'],rowLimit:1,startDate,endDate});
        if (!result || typeof result !== 'object' || Array.isArray(result) || result.error ||
            (result.rows !== undefined && (!Array.isArray(result.rows) || result.rows.length > 1 ||
            result.rows.some(row=>!Array.isArray(row?.keys) || row.keys.length !== 1 ||
                !isoDate(row.keys[0]) || row.keys[0] < startDate || row.keys[0] > endDate)))) {
            throw Error('Google 回傳的 GSC 試查資料無法核對。'+reconnect);
        }
    }
}
