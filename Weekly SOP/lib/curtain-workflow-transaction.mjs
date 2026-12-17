import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  sop, history, stateFile, queueFile, hashFile, inside, read, relative, copyFiles, verifyFiles,
} from './curtain-workflow-archive.mjs';

const receipt = 'latest/seo-geo-adopted.json';
const pending = 'state/adoption-pending.json';
const lifecycle = 'latest/seo-geo-lifecycle-receipt.json';
const retire = [
  'single-page-approval', 'validation-receipt', 'lifecycle-receipt', 'deploy-plan',
  'deployment-dry-run-manifest', 'deployment-manifest.dry-run', 'deployment-manifest', 'live-verification',
].map(name => 'latest/seo-geo-' + name + '.json');
const hash = file => fs.existsSync(file) ? hashFile(file) : null;
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', flush: true });
const prompt = /^latest\/seo-geo-action-plan\.round-\d+\.slim\.ai\.md$/;
const immutable = /^(?:archive|reports)\/|\/diagnostics\/snapshots\/|\/lifecycle-receipts\//;
const destination = /^(?:latest\/(?:seo-geo-action-(?:queue|plan)[\w.-]*|weekly-sop-last-run\.json|(?:7d|28d)\/[^/]+)|(?:archive|reports)\/curtain-online\/.+|history\/curtain-online\/(?:(?:7d|28d)\/.+|(?:ctr-benchmark-history|query-delta-history|seo-geo-action-history)\.json|lifecycle-receipts\/[\w-]+\.json))$/;

export function pendingReview(weekly, legacy) {
  if (legacy.status !== 'observation_only') return false;
  const file = inside(weekly, receipt);
  if (!fs.existsSync(file)) return false;
  const current = read(file);
  return current.queueId === legacy.queueId && current.needsApproval;
}

function replace(file, source, sha256) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = path.join(path.dirname(file), '.switch-' + randomBytes(8).toString('hex'));
  fs.copyFileSync(source, temp, fs.constants.COPYFILE_EXCL);
  try {
    if (hashFile(temp) !== sha256) throw Error('採用檔案的雜湊不符 ' + path.basename(file));
    fs.renameSync(temp, file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}

function moveAside(file, transaction, kind, name) {
  const dest = inside(transaction, kind + '/' + name);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (fs.existsSync(dest)) throw Error('採用資料已存在，保留原件');
  fs.renameSync(file, dest);
}

function operations(weekly, runtime, record, transaction) {
  const targets = new Map();
  const add = (name, source, next) => {
    const current = hash(inside(weekly, name));
    if (current === next) return;
    if (current && immutable.test(name)) throw Error('不可覆寫已保存的原始證據 ' + name);
    targets.set(name, { path: name, source, current, next });
  };
  for (const entry of record.files) {
    const name = entry.path;
    if (!destination.test(name)) continue;
    // The prior period is already preserved by this run's ZIP and report.
    // Its day snapshot may belong to an earlier, byte-different API export.
    if (name.includes('/diagnostics/snapshots/') && !name.includes('_' + record.end + '/')) continue;
    add(name, inside(runtime, name), entry.sha256);
  }
  const existing = fs.existsSync(inside(weekly, 'latest')) ? fs.readdirSync(inside(weekly, 'latest')).map(n => 'latest/' + n) : [];
  const incoming = new Set(record.files.map(f => f.path));
  for (const name of [...retire, ...existing.filter(n => prompt.test(n) && !incoming.has(n))]) {
    if (name === lifecycle && fs.existsSync(inside(weekly, name))) {
      const file = inside(weekly, name);
      const old = read(file);
      if (old.queue_id === record.legacy.queueId && old.cycle_key === record.legacy.cycleKey) {
        const saved = history + 'lifecycle-receipts/' + old.queue_id + '__' + old.cycle_key + '.json';
        if (!destination.test(saved)) throw Error('現有收據的工作識別碼無效');
        add(saved, file, hashFile(file));
      }
    }
    add(name, null, null);
  }
  const marker = path.join(transaction, 'adopted.json');
  add(receipt, marker, hashFile(marker));
  // Preserve the lifecycle receipt before retiring its latest alias. Make the
  // execution state visible last, after the new data, queue and prompt files.
  const rank = f => f.path === stateFile ? 4 : f.path === receipt ? 3 : f.path === queueFile ? 2 :
    f.path.startsWith('latest/') ? 1 : 0;
  return [...targets.values()].sort((a, b) => rank(a) - rank(b));
}

function rollback(weekly, transaction, changes) {
  for (const item of changes) {
    if (!destination.test(item.path) && !retire.includes(item.path) && item.path !== receipt) throw Error('復原項目不在工作範圍內');
    const current = hash(inside(weekly, item.path));
    if (current !== item.current && current !== item.next) throw Error('工作檔案在採用中途再次變更，保留兩版並停止復原 ' + item.path);
  }
  for (const item of [...changes].reverse()) {
    const file = inside(weekly, item.path);
    if (hash(file) === item.current) continue;
    if (item.current) replace(file, inside(transaction, 'backup/' + item.path), item.current);
    else moveAside(file, transaction, 'rollback', item.path);
  }
  for (const item of changes) {
    if (hash(inside(weekly, item.path)) !== item.current) throw Error('工作復原回讀未通過 ' + item.path);
  }
  if (!fs.existsSync(path.join(transaction, 'reverted.json'))) write(path.join(transaction, 'reverted.json'), { at: new Date().toISOString() });
}

// Explicit recovery or a repeat Adopt may close an interrupted transaction.
// Status, AutoRun and routine checks must never switch or roll back work.
export async function recoverWorkflow(root) {
  const weekly = path.join(root, sop);
  const file = inside(weekly, pending);
  if (!fs.existsSync(file)) return false;
  const claim = read(file);
  if (!/^[a-f0-9]{8}-[a-f0-9]{16}$/.test(claim.id) || !Number.isSafeInteger(claim.pid) || claim.pid < 1) throw Error('採用復原紀錄無效');
  try { process.kill(claim.pid, 0); throw Error('另一個採用工作仍在執行'); }
  catch (e) { if (e.code !== 'ESRCH') throw e; }
  const transaction = inside(weekly, 'state/adoptions/' + claim.id);
  const journal = inside(transaction, 'journal.json');
  if (hashFile(journal) !== claim.sha256) throw Error('採用復原紀錄有異動');
  if (!fs.existsSync(inside(transaction, 'committed.json'))) rollback(weekly, transaction, read(journal).changes);
  fs.unlinkSync(file);
  return true;
}

export async function installWorkflow({ root, runtime, record, sha256, check }) {
  const weekly = path.join(root, sop);
  const id = record.runId + '-' + randomBytes(8).toString('hex');
  const transaction = inside(weekly, 'state/adoptions/' + id);
  fs.mkdirSync(transaction, { recursive: true });
  const { queueId, cycleKey, status, needsApproval, candidates } = record.summary;
  const adopted = { queueId, cycleKey, status, needsApproval, runId: record.runId, downloadId: record.downloadId,
    binding: sha256, prior: record.legacy.manifest, priorSha256: record.legacy.sha256, at: new Date().toISOString(),
    actions: candidates.map(({ round, actionId, fingerprint }) => ({ round, actionId, fingerprint })) };
  write(path.join(transaction, 'adopted.json'), adopted);
  const changes = operations(weekly, runtime, record, transaction);
  const backup = changes.filter(c => c.current).map(c => ({ path: c.path, sha256: c.current }));
  copyFiles(weekly, path.join(transaction, 'backup'), backup);
  const journal = path.join(transaction, 'journal.json');
  write(journal, { id, changes: changes.map(({ path, current, next }) => ({ path, current, next })) });
  const claim = inside(weekly, pending);
  write(claim, { id, pid: process.pid, sha256: hashFile(journal) });
  try {
    verifyFiles(root, record.sources);
    verifyFiles(weekly, record.context);
    for (const change of changes) {
      const file = inside(weekly, change.path);
      if (hash(file) !== change.current) throw Error('採用期間工作檔案已異動 ' + change.path);
      if (change.next) replace(file, change.source, change.next);
      else moveAside(file, transaction, 'retired', change.path);
    }
    const view = await check();
    verifyFiles(root, record.sources);
    for (const c of changes) if (hash(inside(weekly, c.path)) !== c.next) throw Error('採用回讀未通過 ' + c.path);
    write(path.join(transaction, 'committed.json'), { at: new Date().toISOString(), view });
  } catch (error) {
    rollback(weekly, transaction, changes);
    fs.unlinkSync(claim);
    throw error;
  }
  fs.unlinkSync(claim);
  const file = path.join(transaction, 'adopted.json');
  return { queueId, cycleKey, status, needsApproval, receipt: relative(root, file), sha256: hashFile(file) };
}
