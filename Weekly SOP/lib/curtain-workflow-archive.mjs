// Local-only archive. All paths in its inventory are project relative, including
// the literal brackets in Next.js route names. Never copy the credentials tree.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const sop = 'Weekly SOP/';
export const history = 'history/curtain-online/';
export const queueFile = 'latest/seo-geo-action-queue.json';
export const stateFile = 'latest/seo-geo-action-queue-state.json';
export const windows = ['7d', '28d'];
export const dimensions = ['date', 'date_page', 'device_page', 'country_page', 'device_query'];
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const hashFile = file => sha(fs.readFileSync(file));
export const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
export const portable = p => p.split(path.sep).join('/');
export const relative = (root, p) => portable(path.relative(root, p));
const archivePrefix = sop + 'state/legacy/';
const releases = [
  { id: '2026-12-10-image-release', patch: '2026-12-10-followup/image-metadata.patch' },
  { id: '2026-12-10-article-schema', patch: '2026-12-10-article-schema/article-schema.patch' },
];

export function inside(root, name, seen) {
  if (!name || /[\\:\0]/.test(name) || name.split('/').some(s => !s || s === '.' || s === '..' || /[. ]$/.test(s))) {
    throw Error('不安全的工作路徑');
  }
  let file = root;
  for (const part of name.split('/')) {
    file = path.join(file, part);
    if (seen?.has(file)) continue;
    if (fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) throw Error('工作路徑禁止使用連結或接合點');
    seen?.add(file);
  }
  return file;
}

export function filesIn(root, name, match = () => true) {
  const dir = inside(root, name);
  if (!fs.existsSync(dir)) return [];
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const child = name + '/' + entry.name;
    if (entry.isSymbolicLink()) throw Error('證據目錄內有連結或接合點');
    if (entry.isDirectory()) result.push(...filesIn(root, child, match));
    else if (entry.isFile() && match(child)) result.push(child);
  }
  return result.sort();
}

export function inventory(root, names) {
  const seen = new Set();
  return [...new Set(names)].sort().map(name => {
    const file = inside(root, name, seen);
    const bytes = fs.readFileSync(file);
    return { path: name, sha256: sha(bytes), bytes: bytes.length };
  });
}

export function verifyFiles(root, entries) {
  const seen = new Set();
  for (const entry of entries) {
    if (hashFile(inside(root, entry.path, seen)) !== entry.sha256) throw Error('工作證據雜湊不符 ' + entry.path);
  }
}

export function copyFiles(root, dest, entries) {
  const seen = new Set();
  for (const entry of entries) {
    const target = inside(dest, entry.path, seen);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(inside(root, entry.path, seen), target, fs.constants.COPYFILE_EXCL);
  }
  verifyFiles(dest, entries);
}

export function sourceNames(queue) {
  const names = [...(queue?.source_files || []), ...(queue?.provenance?.monitor_only_source_files || [])].map(v => v.path);
  if (names.some(p => !/^src\/.+\.(?:tsx?|jsx?|css|json)$/.test(p))) throw Error('佇列來源須位於 src');
  return [...new Set(names)].sort();
}

function archiveNames(root, queue) {
  const weekly = path.join(root, sop);
  const names = new Set(sourceNames(queue));
  const add = name => {
    if (fs.existsSync(inside(weekly, name))) names.add(sop + name);
  };
  for (const file of ['config/site-config.json', 'config/target-registry.json']) add(file);
  if (!queue) return names;
  for (const file of ['src/lib/schema.ts', 'src/app/blog/page.tsx']) {
    if (fs.existsSync(inside(root, file))) names.add(file);
  }
  const group = (name, filter) => filesIn(weekly, name, filter).forEach(p => names.add(sop + p));
  for (const entry of fs.readdirSync(path.join(weekly, 'latest'), { withFileTypes: true })) {
    if (entry.isFile() && /^(?:seo-geo-|weekly-sop-last-run|gsc-observation-|gsc-latest-fetch).+\.(?:json|html|md|txt|csv)$/.test(entry.name)) {
      add('latest/' + entry.name);
    }
  }
  add('latest/weekly-sop-last-run.json');
  group('latest/.seo-geo-workflow-backups', p => p.endsWith('.bak'));
  group('history/curtain-online', p => !/\/(ai-visibility|document-recovery)\//.test(p) && /\.(?:csv|json|md|html|txt|bin)$/.test(p));
  for (const win of windows) {
    group('latest/' + win, p => /\.(?:md|json|html)$/.test(p));
    const manifest = path.join(weekly, 'latest', win, 'weekly-sop-last-run.json');
    if (!fs.existsSync(manifest)) continue;
    const m = read(manifest);
    if (/^reports\/curtain-online\/[\w-]+$/.test(m.report_folder)) group(m.report_folder, p => /\.(?:csv|md|html|json)$/.test(p));
    if (/^archive\/curtain-online\/[^:]+\.zip$/i.test(m.archived_input)) add(m.archived_input);
  }
  for (const id of [...releases.map(r => r.id), '2026-12-10-followup', '2026-12-10-closeout', '2026-12-10-keyword-alignment']) {
    group('execution/' + id, p => /\.(?:json|txt|patch|zip)$/.test(p));
  }
  return names;
}

// Reverse only the matching hunks in memory. A patch match alone never proves
// the earlier version. Its original SHA-256 must also match, including EOL/BOM.
function reversePatch(text, patch, file) {
  const body = patch.replaceAll('\r\n', '\n').split(/^diff --git /m).find(b => b.startsWith('a/' + file + ' b/' + file + '\n'));
  if (!body) return;
  const lines = text.split(/\r?\n/);
  const hunks = body.split(/^@@ /m).slice(1);
  if (!hunks.length) return;
  for (const hunk of hunks.reverse()) {
    const [header, ...changes] = hunk.split('\n');
    const bounds = header.match(/^-\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (!bounds) return;
    const start = Number(bounds[1]) - 1;
    const current = changes.filter(v => /^[+ ]/.test(v)).map(v => v.slice(1));
    const original = changes.filter(v => /^[- ]/.test(v)).map(v => v.slice(1));
    if (current.some((line, i) => line !== lines[start + i])) return;
    lines.splice(start, current.length, ...original);
  }
  return lines.join(text.includes('\r\n') ? '\r\n' : '\n');
}

const fingerprint = rows => sha(rows.map(x => x.path + '=' + x.sha256).join('\n'));
const equal = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const sameIds = (x, y) => equal([...(x || [])].sort(), [...(y || [])].sort());

function inspect(root, files, originalRoot) {
  const hashes = new Map(files.map(f => [f.path, f.sha256]));
  const issues = [], checks = [], differences = [], publications = [];
  const doc = name => hashes.has(sop + name) ? read(inside(root, sop + name)) : null;
  const queue = doc(queueFile), state = doc(stateFile);
  const check = (label, ok) => {
    checks.push({ label, ok: !!ok });
    if (!ok) issues.push(label);
  };
  function binding(label, file, expected) {
    const name = file?.startsWith(sop) ? file : sop + file;
    check(label + ' → ' + name, !!expected && hashes.get(name) === expected.toLowerCase());
  }
  const pair = (label, item) => binding(label, item?.path, item?.sha256);
  const identity = item => item?.queue_id === queue?.queue_id && item?.cycle_key === queue?.cycle_key;
  const result = { queueId: state?.queue_id ?? null, cycleKey: state?.cycle_key ?? null, status: state?.status ?? 'empty',
    issues, checks, differences, publications };
  if (!queue && !state) return result;
  check('queue / state', queue && state && identity(state));
  if (!state || !queue) return result;
  for (const key of ['registry', 'action_history', 'snapshot', 'source_files', 'source_fingerprint', 'provenance']) {
    check('queue / state ' + key, equal(queue[key], state[key]));
  }
  pair('registry', queue.registry);
  pair('action history', queue.action_history);
  for (const win of windows) {
    const ref = queue.snapshot?.[win];
    if (!ref) { check(win + ' snapshot', false); continue; }
    binding(win, ref.manifest_path, ref.manifest_sha256);
    const m = doc(ref.manifest_path);
    if (!m) continue;
    check(win + ' run id / input', m.run_id === ref.run_id && m.input_sha256?.toLowerCase() === ref.sha256);
    binding(win + ' ZIP', m.archived_input, m.input_sha256);
    for (const k of ['query', 'page', 'query_page']) {
      pair(win + ' ' + k, ref[k + '_baseline']);
      binding(win, m.baseline?.[k], m.hashes?.[k + '_baseline_after']);
    }
    if (ref.comparison_query_baseline) pair(win + ' comparison', ref.comparison_query_baseline);
    for (const [key, file] of Object.entries(m.comparison_sources ?? {})) {
      binding(win + ' ' + key, file, m.hashes[key.replace('_before', '_baseline_before')]);
    }
    for (const k of dimensions) {
      const d = m.diagnostic_dimensions?.[k];
      if (!d?.available && !ref.diagnostic_history?.[k]?.snapshot) continue;
      pair(win + ' ' + k, d);
      binding(win + ' current ' + k, d?.current_path, d?.sha256);
      for (const attr of ['snapshot', 'daily_history']) {
        pair(win + ' manifest ' + k, m.diagnostic_history?.[k]?.[attr]);
        pair(win + ' queue ' + k, ref.diagnostic_history?.[k]?.[attr]);
      }
    }
  }
  const provenance = queue.provenance;
  check('source_fingerprint', fingerprint(queue.source_files) === queue.source_fingerprint);
  if (provenance?.monitor_only_source_files) {
    check('monitor_only_source_fingerprint', fingerprint(provenance.monitor_only_source_files) === provenance.monitor_only_source_fingerprint);
    for (const set of provenance.monitor_only_source_sets ?? []) check(set.asset_id, fingerprint(set.source_files) === set.source_fingerprint);
  }
  for (const { path: file } of files.filter(f => f.path.endsWith('.page-classification.json'))) {
    const c = doc(file.slice(sop.length));
    binding('manual manifest', c.manifest_path, c.manifest_sha256);
    binding('manual public', c.live_files_path, c.live_files_sha256);
  }
  for (const { path: file } of files.filter(f => f.path.includes('/seo-geo-queue-snapshots/pairs/'))) {
    for (const entry of Object.values(doc(file.slice(sop.length)).files)) pair('queue snapshot', entry);
  }
  const lifecycle = doc('latest/seo-geo-lifecycle-receipt.json');
  const validation = doc('latest/seo-geo-validation-receipt.json');
  const plan = doc('latest/seo-geo-deploy-plan.json');
  const deployment = doc('latest/seo-geo-deployment-manifest.json');
  const live = doc('latest/seo-geo-live-verification.json');
  const published = ['live_verified', 'observing_7d', 'reviewed_28d', 'completed'].includes(state.status);
  if (published || identity(validation)) {
    check('validation', identity(validation) && validation?.status === 'passed');
    if (validation) {
      const round = queue.rounds.find(r => r.round === validation.round);
      check('validation round', round && sameIds(round.action_ids, validation.action_ids) &&
        round.actions.every(a => validation.action_fingerprints.some(x => x.action_id === a.action_id && x.fingerprint === a.fingerprint)));
      check('validation source before', fingerprint(validation.source_files_before) === validation.source_fingerprint_before);
      check('validation source after', fingerprint(validation.source_files_after) === validation.source_fingerprint_after);
      check('validation registry / backup', files.some(f => f.sha256 === validation.registry?.sha256));
      // The original validation writer predates query × page and diagnostics.
      // Validate every field in the receipt and verify newer bindings above.
      check('validation snapshot', windows.every(win => {
        const ref = validation.snapshot?.[win];
        return ref?.run_id && ref.manifest_sha256 && ref.query_baseline && ref.page_baseline &&
          Object.entries(ref).every(([k, v]) => equal(v, queue.snapshot[win][k]));
      }));
      const required = state.rounds.find(r => r.round === validation.round)?.required_validations;
      check('validation commands', required?.length && required.every(command => validation.validation_results?.some(
        r => r.command === command && r.status === 'passed' && r.exit_code === 0)));
    }
  }
  if (published) {
    check('published lifecycle', identity(lifecycle) && lifecycle?.stages?.some(s => s.stage === 'live_verified'));
    for (const k of ['snapshot', 'registry', 'action_history']) check('lifecycle ' + k, equal(lifecycle?.[k], queue[k]));
    const ids = queue.rounds.flatMap(r => r.action_ids);
    check('deployment', identity(deployment?.deployment_context) && sameIds(ids, deployment?.deployment_context?.action_ids) &&
      deployment?.target_host === 'online.hong-sen.com' && deployment.status === 'success' && !deployment.dry_run && deployment.summary.failed === 0);
    check('public readback', identity(live) && sameIds(ids, live?.action_ids) && live?.host === 'online.hong-sen.com' && live.status === 'passed');
    check('deploy plan', identity(plan) && sameIds(ids, plan?.action_ids));
    pair('deploy plan', plan?.validation_receipt);
    const planRef = deployment?.deploy_plan;
    const planPath = path.isAbsolute(planRef?.path || '') ? relative(originalRoot, planRef.path) : planRef?.path;
    binding('deploy receipt', planPath, planRef?.sha256);
    const evidence = doc('latest/' + queue.queue_id + '-live-files.json');
    if (evidence) {
      check('queue public files', identity(evidence) && sameIds(ids, evidence.action_ids) && evidence.summary.failed === 0);
      for (const [key, filename] of Object.entries({
        validation_receipt: 'seo-geo-validation-receipt', deploy_plan: 'seo-geo-deploy-plan',
        dry_run_manifest: 'seo-geo-deployment-dry-run-manifest', deployment_manifest: 'seo-geo-deployment-manifest',
        live_verification: 'seo-geo-live-verification', calculator_browser: queue.queue_id + '-calculator-browser',
      })) binding('queue public files', 'latest/' + filename + '.json', evidence[key + '_sha256']);
      for (const f of evidence.contents.filter(f => f.url)) check('public ' + f.path,
        f.passed && f.http_status === 200 && f.sha256 === f.expected_sha256 && deployment?.files.some(
          d => d.relative_path === f.path && d.sha256 === f.sha256));
    }
    for (const stage of lifecycle?.stages || []) {
      check(stage.stage + ' identity', identity(stage) && identity(stage.binding) && identity(stage.evidence) && sameIds(ids, stage.binding.action_ids));
      binding(stage.stage, queueFile, stage.binding?.queue_sha256);
      if (stage.evidence?.validation_receipt_sha256) binding(stage.stage, 'latest/seo-geo-validation-receipt.json', stage.evidence.validation_receipt_sha256);
      for (const name of ['deployment_manifest', 'live_verification_manifest']) {
        if (stage.evidence?.[name]) pair(stage.stage, stage.evidence[name]);
      }
    }
    const actions = doc(history + 'seo-geo-action-history.json')?.actions ?? [];
    for (const round of queue.rounds) for (const a of round.actions) check('history ' + a.action_id,
      actions.some(x => identity(x) && x.round === round.round && x.action_id === a.action_id && x.fingerprint === a.fingerprint));
  }
  for (const release of releases) {
    const prefix = 'execution/' + release.id + '/';
    const summary = doc(prefix + 'release-summary.json');
    if (!summary) continue;
    const ftp = Object.keys(summary.ftp_manifests ?? {}).concat(Object.values(summary.ftp ?? {}).map(f => f.manifest));
    const manifests = ftp.map(file => doc(prefix + file));
    const http = summary.public_http?.post_release ?? summary.production_http?.after;
    const publicFiles = doc(prefix + http)?.files ?? [];
    const deployed = new Map(manifests.flatMap(m => (m?.files || []).map(f => [f.relative_path, f.sha256])));
    for (const f of publicFiles) {
      const name = f.file || f.path;
      check(release.id + ' ' + name, f.status === 200 && !!f.live_sha256 && f.local_sha256 === f.live_sha256 &&
        (!deployed.has(name) || deployed.get(name) === f.live_sha256));
      deployed.delete(name);
    }
    const ok = summary.status === 'verified' && summary.aggregate_ftp?.failed === 0 && manifests.length > 0 &&
      manifests.every(m => m?.status === 'success' && m.summary.failed === 0 && !m.dry_run && m.target_host === 'online.hong-sen.com') &&
      manifests.reduce((n, m) => n + m.summary.uploaded, 0) === summary.aggregate_ftp.uploaded && !deployed.size && publicFiles.length > 0;
    check(release.id + ' FTP / HTTP', ok);
    if (summary.backup) binding(release.id, prefix + summary.backup.archive, summary.backup.sha256);
    publications.push({ release: release.id, summary: sop + prefix + 'release-summary.json', ok,
      uploaded: summary.aggregate_ftp?.uploaded, publicReadback: sop + prefix + http, patch: sop + 'execution/' + release.patch });
  }
  // Receipt-backed implementation supersedes monitor-only pre-implementation
  // hashes for files shared by both sets (e.g. src/data/products.ts).
  const expected = new Map([...(provenance?.monitor_only_source_files ?? []), ...queue.source_files].map(v => [v.path, v.sha256]));
  for (const [file, previous] of expected) {
    const actual = hashes.get(file);
    if (actual === previous) continue;
    const diff = { path: file, expected: previous, actual, release: null, reproduced: false };
    for (const r of publications) {
      if (!hashes.has(r.patch)) continue;
      const patch = fs.readFileSync(inside(root, r.patch), 'utf8');
      if (!patch.includes('diff --git a/' + file + ' b/' + file)) continue;
      diff.release = r.release;
      const before = reversePatch(fs.readFileSync(inside(root, file), 'utf8'), patch, file);
      diff.reconstructed = before === undefined ? null : sha(before);
      diff.reproduced = r.ok && diff.reconstructed === previous;
    }
    diff.status = diff.reproduced ? 'matched_historical_bytes' : 'needs_review';
    differences.push(diff);
  }
  return result;
}

export async function protectLegacy(root) {
  const queue = inside(root, sop + queueFile);
  const state = inside(root, sop + stateFile);
  if (!fs.existsSync(queue) && !fs.existsSync(state)) return { queueId: null, status: 'empty', count: 0, verified: true, issues: [], differences: [] };
  if (!fs.existsSync(queue) || !fs.existsSync(state)) throw Error('舊佇列與狀態缺件，保留原件並停止切換');
  const files = inventory(root, archiveNames(root, read(queue)));
  const id = sha(JSON.stringify(files)).slice(0, 24);
  const name = archivePrefix + id;
  const folder = inside(root, name);
  const manifest = name + '/manifest.json';
  if (!fs.existsSync(folder)) {
    fs.mkdirSync(path.dirname(folder), { recursive: true });
    const stage = fs.mkdtempSync(path.join(path.dirname(folder), '.partial-'));
    const payload = path.join(stage, 'original');
    copyFiles(root, payload, files);
    const result = inspect(payload, files, root);
    const doc = { schema: 1, at: new Date().toISOString(), ...result, files };
    fs.writeFileSync(path.join(stage, 'manifest.json'), JSON.stringify(doc, null, 2) + '\n', { flag: 'wx' });
    verifyFiles(root, files);
    try { fs.renameSync(stage, folder); } catch (e) { if (!fs.existsSync(folder)) throw e; }
  }
  const file = inside(root, manifest);
  const doc = read(file);
  if (!equal(doc.files, files)) throw Error('舊工作封存目錄與清單不符');
  const payload = inside(root, name + '/original');
  verifyFiles(payload, files);
  const inspected = inspect(payload, files, root);
  for (const [key, value] of Object.entries(inspected)) if (!equal(doc[key], value)) throw Error('舊工作封存核對結果不符 ' + key);
  const { checks, ...summary } = inspected;
  const binding = { ...summary, manifest, sha256: hashFile(file), count: files.length, references: checks.length, verified: !summary.issues.length };
  const { registerPublication } = await import('./curtain-workflow-observation.mjs');
  registerPublication(root, binding);
  return binding;
}

// A rehearsal always restores to a new local directory. It cannot overwrite
// production data or become the active queue.
export async function rehearseLegacy(root, summary) {
  const file = inside(root, summary.manifest);
  if (!summary.manifest.startsWith(archivePrefix) || hashFile(file) !== summary.sha256) throw Error('封存清單有異動');
  const doc = read(file);
  const target = fs.mkdtempSync(path.join(path.dirname(file), 'replay-'));
  copyFiles(path.join(path.dirname(file), 'original'), target, doc.files);
  const audit = inspect(target, doc.files, root);
  if (!equal(audit.checks, doc.checks) || !equal(audit.differences, doc.differences)) throw Error('復原演練與原始引用鏈不符');
  const result = { manifest: summary.manifest, sha256: summary.sha256, target: relative(root, target),
    at: new Date().toISOString(), count: doc.files.length, references: audit.checks.length, issues: audit.issues };
  fs.writeFileSync(path.join(target, 'recovery.json'), JSON.stringify(result, null, 2), { flag: 'wx' });
  return result;
}
