import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { adoptWorkflow, prepareWorkflow, protectLegacy, rehearseLegacy, workflowInputs, advanceObservation, observationStatus } from '../lib/curtain-workflow.mjs';
import { fixedEvidence, registerPublication } from '../lib/curtain-workflow-observation.mjs';
import { save, sealed } from '../lib/curtain-store.mjs';
import { makeManifest } from '../lib/curtain-report.mjs';
import { archive } from '../lib/weekly-gsc-xlsx.mjs';
import { installWorkflow, recoverWorkflow } from '../lib/curtain-workflow-transaction.mjs';
import { hashFile, inventory, read, queueFile, stateFile } from '../lib/curtain-workflow-archive.mjs';
import { dimensionsByKind, property, shiftDate, taipeiDate, windowFor } from '../lib/weekly-gsc-data.mjs';

const project = fileURLToPath(new URL('../../', import.meta.url));
const end = shiftDate(taipeiDate(new Date()), -4);
const downloadId = 'a2345678';
function fixture(t) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'curtain-flow-'));
  const weekly = path.join(temp, 'Weekly SOP');
  fs.mkdirSync(path.join(weekly, 'latest'), { recursive: true });
  t.after(() => {
    if (path.dirname(temp) !== path.resolve(os.tmpdir()) || !/^curtain-flow-[a-zA-Z0-9]+$/.test(path.basename(temp))) throw Error('unexpected test directory');
    fs.rmSync(temp, { recursive: true, force: true });
  });
  return { root: temp, weekly, dir: path.join(weekly, 'reports/auto-98765432') };
}

function datasets() {
  const result = [];
  for (const days of [7, 28]) for (const prior of [true, false]) {
    const period = windowFor(end, days, prior);
    const dates = Array.from({ length: days }, (_, i) => shiftDate(period.start, i));
    const metric = (keys, clicks, impressions) => ({ keys, clicks, impressions, ctr: clicks / impressions, position: 8 });
    const add = (dimensions, rows) => result.push({ ...period, kind: 'web', scope: 'world', dimensions, rows, status: 'complete' });
    const queries = ['窗簾', '窗簾訂製價格'];
    const pages = [property, property + 'products/custom-curtains/'];
    const values = keys => metric(keys, prior ? 1 : 2, 1000);
    add([], [metric([], days, days * 100)]);
    add(['query'], queries.map(q => values([q])));
    add(['page'], pages.map(p => values([p])));
    add(['query', 'page'], queries.map((q, i) => values([q, pages[i]])));
    add(['date'], dates.map(d => metric([d], 1, 100)));
    if (!prior) {
      add(['date', 'page'], dates.map(d => values([d, property])));
      add(['date', 'country', 'page'], dates.map(d => values([d, 'twn', property])));
      add(['date', 'device', 'page'], dates.map(d => values([d, 'DESKTOP', property])));
      add(['date', 'device', 'query'], dates.map(d => values([d, 'DESKTOP', '窗簾'])));
    }
  }
  return { ready: true, dataState: 'final', source: 'api', searchType: 'web', property, end, webEnd: end, aiEnd: end, downloadId,
    analysisReady: true, coversLastSunday: true, datasets: result };
}

test('workflow requires adjacent global Web periods, genuine query × page and matching daily totals', () => {
  const data = datasets();
  const good = workflowInputs(data);
  assert.equal(good.previous[1].end, shiftDate(end, -28));
  for (const override of [{ property: 'https://hong-sen.com/' }, { dataState: 'all' }, { aiEnd: shiftDate(end, -1) }]) {
    assert.throws(() => workflowInputs({ ...data, ...override }), /共同截止日/);
  }
  const prior = data.datasets.find(d => d.prior && d.days === 28 && d.dimensions.join() === 'query,page');
  prior.end = end;
  assert.throws(() => workflowInputs(data), /期間/);
  prior.end = shiftDate(end, -28);
  prior.scope = 'taiwan';
  assert.equal(workflowInputs(data).previous[1], null);
  data.datasets.find(d => d.dimensions.join() === 'page').rows[0].keys[0] = 'https://hong-sen.com/';
  assert.throws(() => workflowInputs(data), /落點/);
});

test('transaction rolls back both windows, queue and retired receipts byte for byte after gate failure', async t => {
  const { root, weekly, dir } = fixture(t);
  const runtime = path.join(dir, 'workflow');
  const names = [queueFile, stateFile, 'latest/7d/weekly-sop-last-run.json', 'latest/28d/weekly-sop-last-run.json'];
  const previous = [...names, 'latest/seo-geo-validation-receipt.json', 'latest/seo-geo-action-plan.round-3.slim.ai.md'];
  const incoming = [...names, 'reports/curtain-online/new/run-summary.md'];
  for (const [base, group, content] of [[weekly, previous, '\uFEFF舊\r\n'], [runtime, incoming, '新\n']]) {
    for (const name of group) {
      fs.mkdirSync(path.dirname(path.join(base, name)), { recursive: true });
      fs.writeFileSync(path.join(base, name), content + name);
    }
  }
  const before = inventory(weekly, previous);
  const record = { runId: '98765432', downloadId, files: inventory(runtime, incoming), sources: [], context: [], legacy: {},
    summary: { queueId: 'demo', status: 'active', candidates: [] } };
  await assert.rejects(installWorkflow({ root, runtime, record, sha256: 'test', check: async () => {
    assert.equal(hashFile(path.join(weekly, stateFile)), hashFile(path.join(runtime, stateFile)));
    assert.equal(fs.existsSync(path.join(weekly, previous.at(-1))), false);
    throw Error('gate rejected');
  } }), /gate rejected/);
  assert.deepEqual(inventory(weekly, previous), before);
  assert.equal(fs.existsSync(path.join(weekly, incoming.at(-1))), false);
  assert.equal(await recoverWorkflow(root), false);
});

test('an interrupted adoption restores original bytes and protects any subsequent manual changes', async t => {
  const { root, weekly } = fixture(t);
  const id = '98765432-fedcba9876543210';
  const tx = path.join(weekly, 'state/adoptions', id);
  const file = path.join(weekly, stateFile);
  const copy = path.join(tx, 'backup', stateFile);
  fs.mkdirSync(path.dirname(copy), { recursive: true });
  fs.writeFileSync(copy, 'original');
  fs.writeFileSync(file, 'partial');
  const journal = path.join(tx, 'journal.json');
  await save(journal, { id, changes: [{ path: stateFile, current: hashFile(copy), next: hashFile(file) }] });
  const claim = path.join(weekly, 'state/adoption-pending.json');
  await save(claim, { id, pid: spawnSync(process.execPath, ['--version']).pid, sha256: hashFile(journal) });
  fs.writeFileSync(file, 'manual');
  await assert.rejects(recoverWorkflow(root), /再次變更/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'manual');
  fs.writeFileSync(file, 'partial');
  assert.equal(await recoverWorkflow(root), true);
  assert.equal(fs.readFileSync(file, 'utf8'), 'original');
  assert.equal(fs.existsSync(claim), false);
  assert.equal(await recoverWorkflow(root), false);
});

function copyLocalRuntime(root) {
  const names = ['Weekly SOP/run-weekly-window.ps1', 'Weekly SOP/run-seo-geo-cycle.ps1',
    'Weekly SOP/config/site-config.json', 'Weekly SOP/config/target-registry.json',
    ...['gsc-kpi-diff-from-csv.mjs', 'seo-geo-queue-snapshot.ps1', 'seo-geo-manual-policy.ps1', 'manual-deploy-evidence-reader.mjs',
      'seo-geo-historical-deployment.mjs', 'get-seo-geo-ui-projection.ps1', 'get-seo-geo-effective-workflow.ps1',
      'check-seo-geo-queue-provenance.ps1', 'seo-geo-round-gate.mjs', 'invoke-seo-geo-autodeploy.ps1'].map(n => 'scripts/' + n)];
  for (const name of names) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.copyFileSync(path.join(project, name), path.join(root, name));
  }
  fs.cpSync(path.join(project, 'src'), path.join(root, 'src'), { recursive: true });
  const file = path.join(root, 'Weekly SOP/config/target-registry.json');
  const registry = read(file);
  registry.targets.forEach((target, i) => { target.lastChangedAt = shiftDate(end, i < 2 ? -70 : -27); });
  fs.writeFileSync(file, JSON.stringify(registry));
}

test('real isolated import and strategy require opt-in, preserve cooldown, and never borrow a prior receipt', { timeout: 180000 }, async t => {
  const { root, weekly, dir } = fixture(t);
  copyLocalRuntime(root);
  const data = datasets();
  await writeVerifiedWorkbooks(root, data);
  const config = path.join(weekly, 'config/site-config.json');
  fs.writeFileSync(config, JSON.stringify({ ...read(config), dataLagDays: 6 }));
  const args = { root, dir, data, mode: 28, ready: true };
  const first = path.join(weekly, 'reports/auto-01234567');
  const initial = await prepareWorkflow({ ...args, dir: first });
  assert.equal(initial.canAdopt, false);
  assert.equal(initial.effectiveMode, 'weekly');
  assert.match(initial.reason, /首次/);
  assert.doesNotMatch(fs.readFileSync(path.join(first, 'workflow/latest/seo-geo-action-plan.ai.md'), 'utf8'), /PLEASE IMPLEMENT/);
  // Simulate an installation that already has the validated pairs. Keep the
  // first report and actual site files isolated from the new candidate.
  for (const win of ['7d', '28d']) {
    const manifest = 'latest/' + win + '/weekly-sop-last-run.json';
    const m = read(path.join(first, 'workflow', manifest));
    assert.equal(m.final_download.download_id, downloadId);
    assert.equal(m.data_lag_valid, false);
    assert.equal(m.decision_ready, true);
    for (const name of [manifest, m.baseline.query, m.baseline.page, m.baseline.query_page]) {
      fs.mkdirSync(path.dirname(path.join(weekly, name)), { recursive: true });
      fs.copyFileSync(path.join(first, 'workflow', name), path.join(weekly, name));
    }
  }
  const result = await prepareWorkflow(args);
  assert.equal(result.paired, true);
  assert.equal(result.effectiveMode, 'monthly');
  assert.equal(result.canAdopt, true);
  assert.equal(result.candidates.length, 2);
  assert.equal(fs.existsSync(path.join(weekly, stateFile)), false);
  assert.equal((await prepareWorkflow(args)).sha256, result.sha256);
  const adopt = { root, dir, sha256: result.sha256, downloadId };
  await assert.rejects(adoptWorkflow({ ...adopt, downloadId: 'ffffffff' }), /月度分析/);
  await assert.rejects(adoptWorkflow({ ...adopt, sha256: '0'.repeat(64) }), /版本/);
  const source = path.join(root, 'src/app/layout.tsx');
  const original = fs.readFileSync(source);
  fs.appendFileSync(source, '\nchanged');
  await assert.rejects(adoptWorkflow(adopt), /雜湊/);
  fs.writeFileSync(source, original);
  const accepted = await adoptWorkflow(adopt);
  assert.equal(accepted.status, 'active');
  assert.equal(read(path.join(weekly, stateFile)).queue_id, accepted.queueId);
  assert.equal(read(path.join(weekly, stateFile)).active_round, 1);
  assert.equal(fs.existsSync(path.join(weekly, 'latest/seo-geo-validation-receipt.json')), false);
  const archived = await protectLegacy(root);
  assert.deepEqual(archived.issues, []);
  assert.equal(archived.verified, true);
  const replay = await rehearseLegacy(root, archived);
  assert.equal(hashFile(path.join(root, replay.target, 'Weekly SOP', queueFile)), hashFile(path.join(weekly, queueFile)));
  await assert.rejects(adoptWorkflow(adopt), /現有工作/);
  const artifact = path.join(root, path.dirname(archived.manifest), 'original/Weekly SOP', stateFile);
  fs.appendFileSync(artifact, ' ');
  await assert.rejects(protectLegacy(root), /雜湊/);
});

async function writeVerifiedWorkbooks(root, data) {
  for (const days of [7, 28]) for (const kind of ['web', 'ai']) for (const dims of dimensionsByKind[kind]) {
    const web = data.datasets.find(d => d.days === days && !d.prior && d.kind === 'web' && d.dimensions.join() === dims.join());
    if (web && kind === 'web') continue;
    data.datasets.push({ ...windowFor(end, days), scope: 'world', kind, dimensions: dims, status: 'complete', rows:
      web ? web.rows.map(r => ({ ...r, position: null })) : [] });
  }
  const clock = new Date();
  await archive({ root, runId: downloadId, clock, data });
  return clock;
}

async function observedReport(root, dir, runId, insights) {
  const data = datasets();
  const clock = await writeVerifiedWorkbooks(root, data);
  const receipt = 'Weekly SOP/state/archives/' + downloadId + '.json';
  const download = { downloadId, end, webEnd: end, aiEnd: end, day: taipeiDate(clock),
    archive: { path: receipt, sha256: hashFile(path.join(root, receipt)) },
    raw: await sealed(root, path.join(dir, 'raw.json'), data) };
  const summary = { runId, errors: 0, level: 'ok', download, metrics: { end, webEnd: end },
    links: [], artifacts: ['Weekly SOP/reports/auto-' + runId + '/insights.json'] };
  await save(path.join(dir, 'insights.json'), insights);
  await save(path.join(dir, 'summary.json'), summary);
  fs.writeFileSync(path.join(dir, 'index.html'), '<h1>offline</h1>');
  const ref = await makeManifest(root, dir, summary);
  await save(path.join(root, 'Weekly SOP/state/runs.json'), { [runId]: ref });
}

test('verified publication has a separate 7d → manual 28d → closeout chain with exact PT windows', async t => {
  const { root, weekly, dir } = fixture(t);
  const queueId = 'seo-geo-0123456789abcdef', cycleKey = 'seo-geo-v2-0123456789abcdef01234567';
  const id = { queue_id: queueId, cycle_key: cycleKey };
  const deployedAt = '2026-03-09T03:30:00Z', day = '2026-03-08';
  const origin = path.join(weekly, 'state/legacy/0123456789abcdef01234567');
  const original = path.join(origin, 'original');
  const docs = {
    [queueFile]: { ...id, rounds: [{ round: 1, targets: [property], actions: [] }] },
    [stateFile]: { ...id, deployed_at: deployedAt, status: 'live_verified' },
    'latest/seo-geo-lifecycle-receipt.json': { ...id, target_pages: [property], stages: [
      { ...id, stage: 'deployed', evidence: { completed_at: deployedAt } },
      { ...id, stage: 'live_verified', recorded_at: '2026-03-09T03:35:00Z' },
    ] },
    'latest/seo-geo-deployment-manifest.json': { status: 'success', dry_run: false,
      deployment_context: id, completed_at: deployedAt, target_host: 'online.hong-sen.com' },
    'latest/seo-geo-live-verification.json': { ...id, host: 'online.hong-sen.com', status: 'passed' },
    'latest/seo-geo-adopted.json': { queueId, cycleKey },
  };
  for (const [name, value] of Object.entries(docs)) await save(path.join(original, 'Weekly SOP', name), value);
  const files = inventory(original, Object.keys(docs).map(name => 'Weekly SOP/' + name));
  const source = await sealed(root, path.join(origin, 'manifest.json'), {
    status: 'live_verified', queueId, cycleKey, files, checks: [{ ok: true }], issues: [],
  });
  registerPublication(root, { queueId, cycleKey, verified: true, status: 'live_verified', manifest: source.path, sha256: source.sha256 });
  assert.equal(observationStatus(root, queueId).requiredEnd, '2026-03-15');
  function fixed(length, phase) {
    const start = shiftDate(day, phase === 'after' ? 1 : -length);
    const daily = Array.from({ length }, (_, i) => ({ keys: [shiftDate(start, i)], clicks: 0, impressions: 1 }));
    return { start, end: shiftDate(start, length - 1), length, phase, source: 'GSC Search Analytics API / web / final',
      pageQueryStatus: '已取數', daysCoverage: { missingDays: [] }, status: '已取數', daily,
      pages: [{ address: property, url: '/', daily, missingDays: [], summary: { partial: false, clicks: 0, impressions: length } }] };
  }
  const windows = [7, 28].map(length => ({ length, before: fixed(length, 'before'), after: fixed(length, 'after') }));
  const insights = { dataEnd: end, inbox: { releases: [{ queueId, publishedAt: deployedAt, publishedPT: day, windows }] } };
  const release = { queueId, deployedAt, day, targets: [property] };
  assert.equal(fixedEvidence(insights, release, 7).after.start, '2026-03-09');
  const wrong = structuredClone(insights);
  wrong.inbox.releases[0].windows[0].before.end = day;
  assert.throws(() => fixedEvidence(wrong, release, 7), /固定窗/);
  const gap = structuredClone(insights);
  gap.inbox.releases[0].windows[1].after.pages[0].missingDays.push('2026-03-17');
  assert.throws(() => fixedEvidence(gap, release, 28), /缺少完整日列/);
  const args = { root, queueId, runId: '98765432' };
  await observedReport(root, dir, args.runId, insights);
  await assert.rejects(advanceObservation({ ...args, decision: 'keep', summary: '不得跳過第一階段' }), /先完成/);
  assert.equal((await advanceObservation(args)).status, 'observing_7d');
  await assert.rejects(advanceObservation(args), /人工摘要/);
  assert.equal((await advanceObservation({ ...args, decision: 'keep', summary: '保留目前頁面，待確認 Google 擷取版本。' })).status, 'reviewed_28d');
  assert.equal((await advanceObservation(args)).status, 'completed');
  await assert.rejects(advanceObservation(args), /已結案/);
  assert.deepEqual(inventory(original, files.map(x => x.path)), files);
  assert.equal(fs.existsSync(path.join(weekly, stateFile)), false);
});
