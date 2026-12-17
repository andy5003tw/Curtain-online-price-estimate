import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { installWorkflow, recoverWorkflow, pendingReview } from './curtain-workflow-transaction.mjs';
import { publishedReleases } from './curtain-workflow-observation.mjs';
import JSZip from 'jszip';
import {
  property, isoDate, shiftDate, windowFor, webDiagnosticDimensions,
  consistentDailyOverlap, sameCounts, totalFromDates, urlInProperty,
} from './weekly-gsc-data.mjs';
import {
  sop, history, windows, dimensions, stateFile, queueFile, filesIn, inside, inventory, hashFile,
  relative, read, sha, verifyFiles, copyFiles, protectLegacy, sourceNames,
} from './curtain-workflow-archive.mjs';
export { protectLegacy, rehearseLegacy } from './curtain-workflow-archive.mjs';
export { advanceObservation, observationStatus } from './curtain-workflow-observation.mjs';
export { publishedReleases };
export { recoverWorkflow };

const execute = promisify(execFile);
const manifestName = 'workflow-bindings.json';
const planHtml = 'latest/seo-geo-action-plan.html';
const windowFile = win => 'latest/' + win + '/weekly-sop-last-run.json';
const lifecycle = 'latest/seo-geo-lifecycle-receipt.json';
const allowedStates = ['empty', 'observation_only', 'live_verified', 'observing_7d', 'reviewed_28d', 'completed'];
const safeId = value => /^[a-f0-9]{8}$/.test(value || '');
const csv = cells => cells.map(value => '"' + String(value ?? '').replaceAll('"', '""') + '"').join(',') + '\r\n';
const baseColumns = [['query'], ['page'], ['query', 'page'], ['date']];
const columns = [...baseColumns, ...webDiagnosticDimensions.slice(1)];

function reportPaths(root, dir) {
  const name = relative(root, dir);
  if (!/^Weekly SOP\/reports\/auto-[a-f0-9]{8}$/.test(name)) throw Error('巡檢報告目錄無效');
  return { runId: name.slice(-8), runtime: inside(root, name + '/workflow'), file: inside(root, name + '/' + manifestName) };
}

async function powerShell(root, script, runtime, args) {
  const file = inside(root, script);
  try {
    const { stdout } = await execute('pwsh', ['-NoLogo', '-NoProfile', '-NonInteractive', '-File', file,
      '-RuntimeRoot', runtime, ...args], { cwd: root, windowsHide: true, timeout: 600000, maxBuffer: 8 * 1024 * 1024 });
    return stdout;
  } catch (e) {
    const detail = String(e.stderr || e.code || '未知原因').replace(/\u001b\[[\d;]*m/g, '').trim().split(/\r?\n/).slice(-3).join(' ');
    throw Error(path.basename(script) + ' 隔離流程失敗 ' + detail.slice(-500));
  }
}

async function projection(root, runtime, queue) {
  const result = JSON.parse(await powerShell(root, 'scripts/get-seo-geo-ui-projection.ps1', runtime, ['-RepoRoot', root]));
  if (!result.consistent || !result.panels?.health?.scripts?.healthy || result.identity.queue_id !== queue.queue_id ||
      result.identity.cycle_key !== queue.cycle_key || result.state !== queue.status) {
    throw Error('佇列與來源核對未通過 ' + (result.panels?.data_trust?.reasons || []).join(', '));
  }
  if (result.actions.ADVANCE_ROUND?.enabled || result.panels.queue.receipt_gate?.passed) throw Error('新佇列不可沿用舊工作驗收');
  return { consistent: true, state: result.state, gate: result.panels.queue.receipt_gate };
}

function validateSet(data, days, prior) {
  const period = windowFor(data.end, days, prior);
  const sets = [];
  for (const dims of [...(prior ? baseColumns : columns), []]) {
    const rows = data.datasets.filter(d => d.kind === 'web' && d.scope === 'world' && d.days === days &&
      d.prior === prior && d.dimensions.join(',') === dims.join(','));
    const ds = rows[0];
    if (rows.length > 1 || (ds && (ds.start !== period.start || ds.end !== period.end || ds.queryFilter))) throw Error('Web 維度出現重複、期間或篩選不符');
    if (ds?.status !== 'complete' || !ds.rows?.length) return null;
    const keys = new Set();
    for (const row of ds.rows) {
      const key = JSON.stringify(row.keys);
      if (!Array.isArray(row.keys) || row.keys.length !== dims.length || keys.has(key) ||
          !row.keys.every((value, i) => typeof value === 'string' && value.trim() &&
            (dims[i] !== 'date' || (isoDate(value) && value >= period.start && value <= period.end)) &&
            (dims[i] !== 'page' || urlInProperty(value))) ||
          !Number.isSafeInteger(row.clicks) || !Number.isSafeInteger(row.impressions) || row.clicks < 0 || row.clicks > row.impressions ||
          (row.impressions && (!Number.isFinite(row.ctr) || Math.abs(row.ctr - row.clicks / row.impressions) > 1e-6 ||
          !Number.isFinite(row.position) || row.position < 1))) throw Error('Web 日期、落點、重複列或指標不符 ' + days + 'd ' + dims.join(' × '));
      keys.add(key);
    }
    sets.push(ds);
  }
  const total = sets.pop(), daily = sets[3];
  if (daily.rows.length !== days || !sameCounts(totalFromDates(daily.rows), total.rows[0])) throw Error('Web 日期不完整或總計有差異');
  return { ...period, sets, daily };
}

export function workflowInputs(data) {
  if (!data?.ready || data.source !== 'api' || data.property !== property || data.searchType !== 'web' ||
      data.dataState !== 'final' || !isoDate(data.end) || !isoDate(data.aiEnd) || !isoDate(data.webEnd) ||
      data.end !== [data.aiEnd, data.webEnd].sort()[0]) throw Error('本批須為本站 API 共同截止日的已結算資料');
  const current = [7, 28].map(days => validateSet(data, days, false));
  const previous = [7, 28].map(days => validateSet(data, days, true));
  if (current.every(Boolean) && (!consistentDailyOverlap(current[0].daily, current[1].daily) ||
    (previous[0] && !consistentDailyOverlap(previous[0].daily, current[1].daily)))) throw Error('Web 前後期重疊日列不同');
  return { current, previous };
}

async function zipInput(runtime, period) {
  const zip = new JSZip();
  // Stable ZIP metadata permits exact reuse checks even when two runs have
  // different run IDs. These files never go into the public export or GSC/.
  const write = (name, body) => zip.file(name + '.csv', body, { date: new Date(period.end + 'T12:00:00Z') });
  write('filters', csv(['Filter', 'Value']) + csv(['Date', period.start + '~' + period.end]));
  for (const { dimensions: dims, rows } of period.sets) {
    const name = dims.length > 2 ? dims.slice(1).join('-') : dims.join('-');
    write(name, csv([...dims, 'clicks', 'impressions', 'ctr', 'position']) + rows.map(row =>
      csv([...row.keys, row.clicks, row.impressions, Number(((row.ctr ?? 0) * 100).toFixed(8)) + '%', row.position])).join(''));
  }
  const file = path.join(runtime, 'inputs', 'gsc-api_' + period.start + '~' + period.end + '_' + period.days + 'd.zip');
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }), { flag: 'wx' });
  return file;
}

function contextNames(weekly) {
  const names = ['config/target-registry.json', 'config/site-config.json'];
  for (const name of [lifecycle, history + 'query-delta-history.json', history + 'ctr-benchmark-history.json',
    history + 'seo-geo-action-history.json']) {
    if (fs.existsSync(inside(weekly, name))) names.push(name);
  }
  for (const sub of ['manual-deployments', 'historical-deployments', ...windows.map(w => w + '/diagnostics/daily')]) {
    names.push(...filesIn(weekly, history + sub, p => /\.(?:csv|json|bin)$/.test(p)));
  }
  return names;
}

async function importPeriod(root, runtime, period, progress, downloadId) {
  const win = period.days + 'd';
  await progress('匯入 Web ' + win + (period.prior ? ' 前期 ' : ' 本期 ') + period.start + ' 至 ' + period.end);
  const input = await zipInput(runtime, period);
  const receipt = downloadId && inside(root, sop + 'state/archives/' + downloadId + '.json');
  const proof = receipt && fs.existsSync(receipt) ? ['-FinalDownloadId', downloadId] : [];
  await powerShell(root, sop + 'run-weekly-window.ps1', runtime, ['-Window', win, '-InputFile', input, '-ImportSource', 'api', ...proof]);
  const file = inside(runtime, windowFile(win));
  const m = read(file);
  const digest = hashFile(input);
  if (m.status !== 'success' || m.property !== property || m.resolved_window !== win || m.import_source !== 'api' ||
      m.start_date !== period.start || m.end_date !== period.end || digest !== m.input_sha256.toLowerCase() ||
      digest !== hashFile(inside(runtime, m.archived_input)) || (proof.length && (m.final_download?.download_id !== downloadId ||
      m.final_download.receipt_sha256.toLowerCase() !== hashFile(receipt)))) throw Error('Web 匯入收據與輸入不符 ' + win);
  if (period.prior) {
    fs.copyFileSync(file, inside(runtime, 'inputs/before-' + win + '.json'), fs.constants.COPYFILE_EXCL);
  } else {
    for (const k of dimensions) {
      const source = m.diagnostic_dimensions[k];
      if (!source?.available || hashFile(inside(runtime, source.path)) !== source.sha256.toLowerCase() ||
          hashFile(inside(runtime, source.current_path)) !== source.sha256.toLowerCase()) throw Error('診斷缺件或有異動 ' + win + ' ' + k);
    }
    for (const p of Object.values(m.latest_reports)) {
      if (!fs.statSync(inside(runtime, p)).size) throw Error('缺少 Web 比較報告 ' + win);
    }
  }
  return m;
}

function verifyPeriods(current, previous) {
  if (current[0].snapshot_family_id !== current[1].snapshot_family_id) throw Error('兩窗的來源或截止日不一致');
  return current.map((m, i) => {
    const before = previous[i], comparison = m.comparison_period;
    if (before && (comparison?.start_date !== before.start_date || comparison.end_date !== before.end_date ||
        comparison.comparison_type !== 'non_overlapping' || comparison.overlap_days !== 0 ||
        m.start_date !== shiftDate(before.end_date, 1) || m.hashes.query_baseline_before !== before.hashes.query_baseline_after ||
        m.hashes.page_baseline_before !== before.hashes.page_baseline_after)) throw Error('前期須緊鄰本期且不得重疊');
    return before && m.decision_ready && !m.baseline.bootstrapped && m.diagnostics_complete && m.data_confidence === 'decision_ready';
  }).every(Boolean);
}

async function establishedBaseline(root) {
  const weekly = path.join(root, sop);
  if (windows.every(win => {
    const file = inside(weekly, windowFile(win));
    if (!fs.existsSync(file)) return false;
    const m = read(file);
    return m.status === 'success' && m.property === property && m.resolved_window === win && m.date_range_complete &&
      ['query', 'page', 'query_page'].every(k => m.baseline?.[k] && hashFile(inside(weekly, m.baseline[k])) === m.hashes[k + '_baseline_after']?.toLowerCase());
  })) return true;
  const good = inside(weekly, 'state/good.json');
  if (!fs.existsSync(good)) return false;
  const { verifyReport } = await import('./curtain-report.mjs');
  const run = await verifyReport(root, read(good));
  return run.errors === 0 && !!run.download?.downloadId;
}

function strategySources(root, queue) {
  const names = new Set(sourceNames(queue));
  for (const file of [sop + 'run-weekly-window.ps1', sop + 'run-seo-geo-cycle.ps1',
    'scripts/check-seo-geo-queue-provenance.ps1', 'scripts/manual-deploy-evidence-reader.mjs',
    'scripts/seo-geo-manual-policy.ps1', 'scripts/seo-geo-round-gate.mjs', 'src/lib/schema.ts']) {
    if (fs.existsSync(inside(root, file))) names.add(file);
  }
  for (const name of filesIn(root, 'out', p => p.endsWith('/index.html'))) names.add(name);
  for (const name of filesIn(root, sop + 'lib', p => /\/curtain-workflow[\w-]*\.mjs$/.test(p))) names.add(name);
  for (const name of filesIn(root, sop + 'state/observations', p => p.endsWith('/published.json'))) names.add(name);
  for (const name of filesIn(root, sop + 'inbox/releases', p => p.endsWith('.json'))) names.add(name);
  for (const name of filesIn(root, sop + 'inbox/gsc/confirmed', p => /\.xlsx$/i.test(p))) names.add(name);
  return [...names].sort();
}

function observation(reason) {
  return { status: 'observation_only', canAdopt: false, reason, rounds: 0, candidates: [], technical: [], optional: [], observations: [] };
}

function candidatesFrom(queue) {
  const item = (round, a) => ({
    round, page: a.page, keyword: a.ownerKeywords?.split(' / ')[0], owner: a.clusterId,
    action: a.actionType, reason: a.reason, actionId: a.action_id, fingerprint: a.fingerprint,
  });
  const result = queue.rounds.flatMap(round => round.actions.map(a => item(round.round, a)));
  if (queue.status === 'observation_only' && queue.mode === 'monthly' && !result.length) {
    for (const action of queue.optional_opportunities) {
      if (action.requires_user_approval && ['single_page_p0_review', 'single_page_alignment_review'].includes(action.review_type)) {
        result.push(item('單頁待核准', action));
      }
    }
  }
  if (queue.rounds.length > 3 || queue.rounds.some(r => r.actions.length < 2 || r.actions.length > 6) ||
      new Set(result.map(a => a.page)).size !== result.length ||
      result.some(a => !a.actionId || !urlInProperty(a.page) || !/^[a-f0-9]{64}$/.test(a.fingerprint))) throw Error('不符合分輪或工作綁定規則');
  return result;
}

function verifyCandidate(root, runtime, record) {
  verifyFiles(root, record.sources);
  verifyFiles(runtime, record.files);
  const queue = read(inside(runtime, queueFile));
  if (queue.queue_id !== record.summary.queueId || queue.cycle_key !== record.summary.cycleKey ||
      JSON.stringify(strategySources(root, queue)) !== JSON.stringify(record.sources.map(f => f.path)) ||
      JSON.stringify(candidatesFrom(queue)) !== JSON.stringify(record.summary.candidates)) throw Error('候選與分析版本不一致');
  return queue;
}

export async function prepareWorkflow({ root, dir, data, mode, ready, progress = () => {}, downloadId = data?.downloadId, legacy }) {
  const { runId, runtime, file } = reportPaths(root, dir);
  if (![7, 28].includes(mode) || !safeId(downloadId) || data?.downloadId !== downloadId) throw Error('分析模式或下載批次無效');
  const periods = workflowInputs(data);
  if (periods.current.some(p => !p)) return observation('Web 查詢、網頁、查詢 × 網頁或必要診斷資料不足，保留前次基準。');
  const weekly = path.join(root, sop);
  legacy ??= await protectLegacy(root);
  const key = sha(JSON.stringify([runId, downloadId, mode, ready, legacy.sha256, periods, data.coversLastSunday, data.analysisReady]));
  if (fs.existsSync(file)) {
    const record = read(file);
    if (record.key !== key) throw Error('此分析批次已綁定另一版資料，請另開分析');
    verifyCandidate(root, runtime, record);
    return { ...record.summary, manifest: relative(root, file), sha256: hashFile(file) };
  }
  if (fs.existsSync(runtime)) throw Error('上次隔離分析未完成，保留現場並另開分析');
  fs.mkdirSync(path.join(runtime, 'inputs'), { recursive: true });
  fs.writeFileSync(inside(runtime, 'inputs/releases.json'), JSON.stringify({ releases: publishedReleases(root) }), { flag: 'wx' });
  const context = inventory(weekly, contextNames(weekly));
  copyFiles(weekly, runtime, context);
  const previous = [], current = [];
  for (const period of periods.previous) previous.push(period ? await importPeriod(root, runtime, period, progress) : null);
  for (const period of periods.current) current.push(await importPeriod(root, runtime, period, progress, downloadId));
  const paired = verifyPeriods(current, previous);
  const holds = [];
  if (mode === 7) holds.push('7 天巡檢只列觀察');
  if (!paired) holds.push('前期缺件、初次建立基準或未達 decision_ready');
  if ((mode === 28 && ready !== true) || data.analysisReady !== true || !data.coversLastSunday) holds.push('資料完整性、上週日或對帳仍需確認');
  if (!legacy.verified) holds.push('舊工作引用鏈未通過');
  if (!allowedStates.includes(legacy.status) || pendingReview(weekly, legacy)) holds.push('已有進行中的已採用工作');
  if (!holds.length && !await establishedBaseline(root)) holds.push('首次建立本站雙窗基準，本次只列觀察');
  const effectiveMode = holds.length ? 'weekly' : 'monthly';
  await progress('隔離執行 ' + effectiveMode + '，核對詞頁、冷卻及驗收條件');
  await powerShell(root, sop + 'run-seo-geo-cycle.ps1', runtime, ['-Mode', effectiveMode, '-RequireFinalizedCooldown']);
  // The prior release informs cooldown dates. It is not this queue's receipt.
  if (fs.existsSync(inside(runtime, lifecycle))) fs.renameSync(inside(runtime, lifecycle), inside(runtime, 'inputs/prior-release.json'));
  const queue = read(inside(runtime, queueFile));
  const state = read(inside(runtime, stateFile));
  const candidates = candidatesFrom(queue);
  if (queue.requested_mode !== effectiveMode || queue.mode !== effectiveMode || state.completed_rounds.length ||
      state.copied_rounds.length || (effectiveMode === 'weekly' && (candidates.length || queue.status !== 'observation_only')) ||
      !fs.statSync(inside(runtime, planHtml)).size) throw Error('策略模式或執行狀態有誤');
  const view = await projection(root, runtime, queue);
  verifyFiles(weekly, context);
  const sources = inventory(root, strategySources(root, queue));
  const files = inventory(runtime, ['archive', 'config', 'history', 'inputs', 'latest', 'reports'].flatMap(name => filesIn(runtime, name)));
  const needsApproval = candidates.length > 0 && queue.status === 'observation_only';
  const summary = {
    queueId: queue.queue_id, cycleKey: queue.cycle_key, status: queue.status, effectiveMode, paired,
    canAdopt: effectiveMode === 'monthly' && candidates.length > 0 && (queue.status === 'active' || needsApproval), needsApproval,
    reason: holds.join('、') || (needsApproval ? '採用後仍需在進階介面核准單頁，才能建立實作輪次' :
      candidates.length ? '候選已產生，等待明確採用' : '目前無可直接採用的輪次'),
    rounds: queue.rounds.length, candidates, technical: queue.technical_tasks, optional: queue.optional_opportunities,
    observations: queue.observations, report: relative(root, inside(runtime, planHtml)),
    windows: current.map(m => ({ window: m.resolved_window, start: m.start_date, end: m.end_date, prior: m.comparison_period,
      confidence: m.data_confidence, reports: Object.values(m.latest_reports).map(p => relative(root, inside(runtime, p))) })),
  };
  const record = { schema: 1, runId, downloadId, mode, end: data.end, key, summary, view, legacy, sources, context, files };
  fs.writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
  return { ...summary, manifest: relative(root, file), sha256: hashFile(file) };
}

// Called only after an explicit Adopt action. The coordinator separately checks
// the on-screen version, current download, report, and reconciliation receipt.
export async function adoptWorkflow({ root, dir, sha256, downloadId }) {
  const { runId, runtime, file } = reportPaths(root, dir);
  if (!safeId(downloadId) || hashFile(file) !== sha256) throw Error('候選版本已變動，請重新檢閱');
  const record = read(file);
  if (record.runId !== runId || record.downloadId !== downloadId || record.mode !== 28 ||
      !record.summary.canAdopt || !record.summary.paired || !record.summary.candidates.length) throw Error('未取得可採用的完整月度分析');
  const weekly = path.join(root, sop);
  await recoverWorkflow(root);
  const legacy = await protectLegacy(root);
  if (!legacy.verified || legacy.sha256 !== record.legacy.sha256 || !allowedStates.includes(legacy.status) ||
      pendingReview(weekly, legacy)) throw Error('現有工作、來源或驗收證據已變動，請重新檢閱');
  const queue = verifyCandidate(root, runtime, record);
  if (queue.mode !== 'monthly' || queue.queue_id === legacy.queueId ||
      !windows.every(win => queue.snapshot[win].decision_ready && !queue.snapshot[win].bootstrapped)) throw Error('不可採用觀察資料或重派同一工作');
  for (const win of windows) {
    const current = inside(weekly, windowFile(win));
    if (fs.existsSync(current) && read(current).end_date > record.end) throw Error('不可將分析基準回退到較早的日期');
  }
  verifyFiles(weekly, record.context);
  await projection(root, runtime, queue);
  return installWorkflow({ root, runtime, record, sha256, check: () => projection(root, weekly, queue) });
}
