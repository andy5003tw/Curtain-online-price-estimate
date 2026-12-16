// Post-publication observations have their own immutable chain. They never
// become validation, deployment, or live-verification receipts for another job.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { sop, inside, read, relative, hashFile, sha, verifyFiles, stateFile, queueFile } from './curtain-workflow-archive.mjs';
import { isoDate, shiftDate, ptDate, taipeiDate, urlInProperty } from './weekly-gsc-data.mjs';
import { unseal, reportDir } from './curtain-store.mjs';

const prefix = sop + 'state/observations/';
const stages = ['live_verified', 'observing_7d', 'reviewed_28d', 'completed'];
const choices = ['keep', 'refine', 'expand', 'replace'];
const validQueue = value => /^seo-geo-[a-f0-9]{16}$/.test(value);
const jsonHash = obj => sha(JSON.stringify(obj));
const zoned = s => typeof s === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(s) && Number.isFinite(Date.parse(s));

function fileFor(root, queueId, stage) {
  if (!validQueue(queueId) || ![...stages, 'published'].includes(stage)) throw Error('發布觀察工作識別碼或階段無效');
  return inside(root, prefix + queueId + '/' + stage + '.json');
}

function saveOnce(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + '.' + randomBytes(8).toString('hex') + '.tmp';
  try {
    fs.writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', flush: true });
    fs.linkSync(temp, file);
  } finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
}

function publication(root, source, deep = false) {
  if (!/^Weekly SOP\/state\/legacy\/[0-9a-f]{24}\/manifest\.json$/.test(source.manifest)) throw Error('發布來源位置不符');
  const file = inside(root, source.manifest);
  if (hashFile(file) !== source.sha256) throw Error('發布封存清單雜湊不符');
  const doc = read(file);
  if (!validQueue(doc.queueId) || !stages.includes(doc.status) || doc.issues.length ||
      !doc.checks.length || doc.checks.some(item => !item.ok)) throw Error('原發布證據未通過');
  const payload = inside(root, path.posix.dirname(source.manifest) + '/original');
  if (deep) verifyFiles(payload, doc.files);
  const load = name => {
    const item = doc.files.find(f => f.path === sop + name);
    if (!item || hashFile(inside(payload, item.path)) !== item.sha256) throw Error('發布引用不符 ' + name);
    return read(inside(payload, item.path));
  };
  const state = load(stateFile), queue = load(queueFile), receipt = load('latest/seo-geo-lifecycle-receipt.json');
  const deployment = load('latest/seo-geo-deployment-manifest.json'), live = load('latest/seo-geo-live-verification.json');
  const bound = o => o?.queue_id === doc.queueId && o.cycle_key === doc.cycleKey;
  const deployed = receipt.stages.find(r => r.stage === 'deployed');
  const checked = receipt.stages.find(r => r.stage === 'live_verified');
  const deployedAt = deployed?.evidence?.completed_at;
  const targets = [...new Set(queue.rounds.flatMap(r => r.targets))].sort();
  if (![queue, state, receipt, deployed, checked, live, deployment.deployment_context].every(bound) ||
      deployment.status !== 'success' || deployment.dry_run || deployment.target_host !== 'online.hong-sen.com' ||
      live.status !== 'passed' || live.host !== 'online.hong-sen.com' || !zoned(deployedAt) ||
      Date.parse(deployedAt) !== Date.parse(state.deployed_at) || Date.parse(deployedAt) !== Date.parse(deployment.completed_at) ||
      !targets.length || targets.some(p => !urlInProperty(p)) || jsonHash(targets) !== jsonHash([...receipt.target_pages].sort())) {
    throw Error('發布時間、頁面或驗證收據與原工作不符');
  }
  const marker = doc.files.some(f => f.path === sop + 'latest/seo-geo-adopted.json') ? load('latest/seo-geo-adopted.json') : null;
  const modern = marker?.queueId === doc.queueId && marker?.cycleKey === doc.cycleKey;
  return { queueId: doc.queueId, cycleKey: doc.cycleKey, deployedAt, targets,
    timezone: modern ? 'America/Los_Angeles' : 'Asia/Taipei', day: (modern ? ptDate : taipeiDate)(new Date(deployedAt)),
    verifiedAt: checked.recorded_at, status: doc.status, source,
    actions: queue.rounds.flatMap(r => r.actions.map(a => ({ round: r.round, id: a.action_id, fingerprint: a.fingerprint }))) };
}

export function registerPublication(root, legacy) {
  if (!legacy.verified || !stages.includes(legacy.status)) return;
  const file = fileFor(root, legacy.queueId, 'published');
  if (fs.existsSync(file)) {
    if (read(file).cycleKey !== legacy.cycleKey) throw Error('發布工作編號與週期衝突');
    return;
  }
  const release = publication(root, { manifest: legacy.manifest, sha256: legacy.sha256 });
  try { saveOnce(file, release); } catch (e) {
    if (e.code !== 'EEXIST' || jsonHash(read(file)) !== jsonHash(release)) throw e;
  }
}

function readPublished(root, queueId, deep = false) {
  const file = fileFor(root, queueId, 'published');
  if (!fs.existsSync(file)) return null;
  const release = read(file);
  if (release.queueId !== queueId || jsonHash(release) !== jsonHash(publication(root, release.source, deep))) throw Error('發布觀察來源已變動');
  return release;
}

export function publishedReleases(root) {
  const folder = inside(root, prefix.slice(0, -1));
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter(validQueue).map(id => readPublished(root, id)).filter(Boolean);
}

function chain(root, release) {
  let status = release.status, previous = hashFile(fileFor(root, release.queueId, 'published')), last;
  for (const stage of stages.slice(1)) {
    const file = fileFor(root, release.queueId, stage);
    if (!fs.existsSync(file)) continue;
    const { digest, ...entry } = read(file);
    if (entry.previous !== previous || digest !== jsonHash(entry) || entry.queueId !== release.queueId ||
        entry.cycleKey !== release.cycleKey || entry.status !== stage || stages.indexOf(stage) !== stages.indexOf(status) + 1) {
      throw Error('發布觀察紀錄次序或工作綁定不符');
    }
    previous = hashFile(file);
    last = entry;
    status = stage;
  }
  return { status, previous, last };
}

export function observationStatus(root, queueId) {
  const release = readPublished(root, queueId);
  if (!release) return null;
  const { status } = chain(root, release);
  const next = stages[stages.indexOf(status) + 1] ?? null;
  const days = next === 'observing_7d' ? 7 : 28;
  const requiredEnd = shiftDate(release.day, days);
  const reason = !next ? '已結案' : next === 'completed' ? '已留存 28 天人工決策與摘要，可確認結案' :
    '需取得 ' + shiftDate(release.day, 1) + ' 至 ' + requiredEnd + ' 的 Final 逐日資料及等長前期' +
    (days === 28 ? '，並由人工指定決策與摘要' : '');
  return { queueId, status, next, requiredEnd, reason };
}

function validateDaily(rows, start, length) {
  const dates = new Set(rows?.map(r => r.keys?.[0]));
  if (rows?.length !== length || dates.size !== length || Array.from({ length }, (_, i) => shiftDate(start, i)).some(d => !dates.has(d)) ||
      rows.some(r => !Number.isSafeInteger(r.clicks) || !Number.isSafeInteger(r.impressions) || r.clicks < 0 || r.clicks > r.impressions)) {
    throw Error('固定觀察窗日列缺失、重複或數值不符');
  }
}

export function fixedEvidence(report, release, length) {
  const matching = report.inbox?.releases?.filter(r => r.queueId === release.queueId &&
    Date.parse(r.publishedAt) === Date.parse(release.deployedAt) && r.publishedPT === release.day) || [];
  const current = matching.length === 1 ? matching[0].windows?.find(w => w.length === length) : null;
  const legacy = release.queueId === 'seo-geo-6918ef753d0242d2' && release.timezone === 'Asia/Taipei';
  const facts = {};
  for (const phase of ['before', 'after']) {
    const start = shiftDate(release.day, phase === 'after' ? 1 : -length);
    const end = shiftDate(start, length - 1);
    const rows = legacy ? report.fixed?.filter(r => r.releaseId === '2026-12-10-ctr' && r.phase === phase && r.length === length) : [current?.[phase]];
    const win = rows?.length === 1 ? rows[0] : null;
    if (win?.start !== start || win.end !== end || win.phase !== phase || win.length !== length ||
        win.source !== 'GSC Search Analytics API / web / final' || win.status !== '已取數' ||
        win.pageQueryStatus !== '已取數' || win.daysCoverage?.missingDays?.length !== 0 ||
        win.pages?.length !== release.targets.length) throw Error('缺少本站發布固定窗 ' + start + ' 至 ' + end);
    validateDaily(win.daily, start, length);
    const pages = release.targets.map(page => {
      const item = win.pages.find(p => p.address === page && p.url === new URL(page).pathname);
      if (item?.missingDays?.length !== 0 || item.summary?.partial !== false) throw Error('頁面缺少完整日列 ' + page);
      validateDaily(item.daily, start, length);
      const sum = key => item.daily.reduce((n, row) => n + row[key], 0);
      if (sum('clicks') !== item.summary.clicks || sum('impressions') !== item.summary.impressions) throw Error('發布觀察頁面加總不符 ' + page);
      return { page, summary: item.summary, dailySha256: jsonHash(item.daily), segments: item.segments, cooldown: item.cooldown,
        versionEvidence: item.googleCrawl?.versionEvidence ?? null, interpretation: item.interpretation ?? '僅供趨勢判讀' };
    });
    facts[phase] = { start, end, pages, sha256: jsonHash(win) };
  }
  return facts;
}

export async function advanceObservation({ root, queueId, runId, decision, summary }) {
  const release = readPublished(root, queueId, true);
  if (!release) throw Error('查無已驗證的發布封存');
  const { next, requiredEnd, reason } = observationStatus(root, queueId);
  if (!next) throw Error('此工作已結案');
  const { previous, last } = chain(root, release);
  const folder = reportDir(runId);
  const ref = read(inside(root, sop + 'state/runs.json'))[runId];
  if (ref?.runId !== runId || ref.path !== folder + '/manifest.json') throw Error('發布觀察須指定通過驗證的巡檢批次');
  const { verifyReport } = await import('./curtain-report.mjs');
  const run = await verifyReport(root, ref);
  const manifest = await unseal(root, ref);
  const end = run.metrics?.webEnd;
  if (run.errors !== 0 || !run.download?.downloadId || !manifest.download || jsonHash(manifest.download) !== jsonHash(run.download) ||
      !isoDate(end) || run.download.webEnd !== end || run.download.end !== run.metrics.end || end < requiredEnd) {
    throw Error(reason + '。本批完整日 ' + (end ?? '未取得') + '，巡檢異常須先排除。');
  }
  let evidence;
  if (next === 'completed') {
    if (!last?.decision || !last.summary || decision || summary) throw Error('請沿用已保存的人工決策與摘要結案');
    await verifyReport(root, last.evidence.report);
    evidence = last.evidence;
    decision = last.decision;
    summary = last.summary;
  } else {
    if (next === 'reviewed_28d' && (!choices.includes(decision) || typeof summary !== 'string' || !summary.trim())) {
      throw Error('28 天須指定 keep、refine、expand 或 replace，並附人工摘要');
    }
    if (next === 'observing_7d' && (decision || summary)) throw Error('須先完成 7 天觀察');
    const insights = manifest.files.find(f => f.path === folder + '/insights.json');
    if (!insights) throw Error('本批缺少固定觀察窗證據');
    const data = await unseal(root, insights);
    if (data.dataEnd !== run.metrics.end) throw Error('觀察報告與巡檢資料截止日不符');
    evidence = { report: ref, downloadId: run.download.downloadId, end, insights,
      ...fixedEvidence(data, release, next === 'observing_7d' ? 7 : 28) };
  }
  const entry = { queueId, cycleKey: release.cycleKey, previous, at: new Date().toISOString(), status: next,
    decision: decision || null, summary: summary?.trim() || null, evidence };
  const file = fileFor(root, queueId, next);
  saveOnce(file, { ...entry, digest: jsonHash(entry) });
  return { ...observationStatus(root, queueId), receipt: relative(root, file), sha256: hashFile(file) };
}
