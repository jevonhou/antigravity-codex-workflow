import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseCodexLog, readReportFile, TAIL_BYTES } from './log-parser.mjs';
import { readStreamLog } from './stream-reader.mjs';
import { parseStream, streamHeader } from './stream-parser.mjs';
import { budgetStream, computeReportHash, streamDetail } from './stream-budget.mjs';

const detailLogs = new Map();
const MAX_DETAIL_LOGS = 16;

function readLog(record, effectiveStatus, includeDetail) {
  const { runId, logFile, sessionId, cwd = '', promptPreview = '' } = record;
  let key;
  if (!logFile || typeof logFile !== 'string') return {};
  if (includeDetail) {
    let stat;
    try {
      stat = fs.statSync(logFile);
    } catch {
      return {};
    }
    if (!stat.isFile()) return {};
    key = JSON.stringify([
      runId, logFile, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs,
      effectiveStatus, promptPreview, sessionId, cwd,
    ]);
    const hit = detailLogs.get(key);
    if (hit) {
      detailLogs.delete(key);
      detailLogs.set(key, hit);
      return hit;
    }
  }

  const read = readStreamLog(logFile, {
    includeTimeline: true,
    tailBytes: includeDetail ? undefined : TAIL_BYTES,
  });
  if (!read.exists) return {};
  const { tail, truncated } = read.timeline;
  const parsed = streamHeader(read.headBuf, head => parseCodexLog({ head, tail }, { cwd }));
  const { header } = parsed;
  if (sessionId && header.sessionId && sessionId !== header.sessionId) return { superseded: true };
  const log = { parsed, size: read.size, truncated, mtimeMs: read.mtimeMs };
  if (!includeDetail) return log;

  const { items } = parseStream(read, { runId, cwd, header, promptPreview, effectiveStatus });
  log.stream = budgetStream(items, { runId, logGen: read.logGen });
  detailLogs.set(key, log);
  if (detailLogs.size > MAX_DETAIL_LOGS) detailLogs.delete(detailLogs.keys().next().value);
  return log;
}

export function readJsonRecord(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || typeof data.runId !== 'string') {
      return null;
    }
    return data;
  } catch (err) {
    // A concurrent removal or unrelated JSON is harmless. An I/O failure
    // must not be mistaken for evidence that a path has no older readers.
    if (err instanceof SyntaxError || err.code === 'ENOENT' || err.code === 'EISDIR') return null;
    throw err;
  }
}

const PATH_FIELDS = ['logFile', 'outFile'];
const ownershipFile = dir => path.join(dir, '.path-ownership.json');

function readRecords(dir) {
  const records = new Map();
  for (const name of fs.readdirSync(dir)) {
    if (name.startsWith('.') || !name.endsWith('.json')) continue;
    const record = readJsonRecord(path.join(dir, name));
    if (record) records.set(name, record);
  }
  return records;
}

// Wrapper timestamps are UTC.
// - logFile is truncated at launch, so ownership follows immutable (startedAt, runId)
//   so a later finishedAt update can never reclaim a superseded log path.
// - outFile is written at completion (deliver_report), so ownership follows
//   (finishedAt, startedAt, runId).
function compareFields(a, b, fields) {
  for (const field of fields) {
    const left = String(a[field] || '');
    const right = String(b[field] || '');
    if (left === right) continue;
    if (field !== 'runId') {
      if (!left || !right) return left ? 1 : -1;
      const delta = Date.parse(left) - Date.parse(right);
      if (delta === 0) continue;
      if (Number.isFinite(delta)) return delta;
    }
    return left > right ? 1 : -1;
  }
  return 0;
}

const compareLogRecords = (a, b) => compareFields(a, b, ['startedAt', 'runId']);
const compareOutRecords = (a, b) => compareFields(a, b, ['finishedAt', 'startedAt', 'runId']);
const compareForField = (field, a, b) =>
  field === 'outFile' ? compareOutRecords(a, b) : compareLogRecords(a, b);
const isNewerForField = (field, a, b) => compareForField(field, a, b) > 0;
const compareRecords = (a, b) => compareFields(a, b, ['startedAt', 'finishedAt', 'runId']);
const emptyIndex = () => ({ logFiles: Object.create(null), outFiles: Object.create(null) });

function readOwnership(file) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return emptyIndex();
    throw err;
  }
  const index = emptyIndex();
  for (const key of Object.keys(index)) {
    const entries = data?.[key];
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
      throw new Error('Invalid run path ownership index');
    }
    for (const [name, mark] of Object.entries(entries)) {
      if (typeof mark?.runId !== 'string' || typeof mark.startedAt !== 'string'
          || !(mark.finishedAt === null || typeof mark.finishedAt === 'string')) {
        throw new Error('Invalid run path ownership record');
      }
      index[key][name] = mark;
    }
  }
  return index;
}

function indexRecord(index, record, oldest = false) {
  for (const field of PATH_FIELDS) {
    const name = record[field];
    if (!name) continue;
    const bucket = index[field + 's'];
    const prev = bucket[name];
    if (!prev || (oldest ? isNewerForField(field, prev, record) : isNewerForField(field, record, prev))) {
      bucket[name] = record;
    }
  }
}

const MAX_REPORT_DISPLAY_BYTES = 64 * 1024;
const MAX_HASH_REPORT_BYTES = 4 * 1024 * 1024;

// Single-open read + SHA-256 verification eliminates TOCTOU between hash check
// and report display, and fails closed when expectedHash cannot be verified.
function readVerifiedReport(filePath, expectedHash) {
  if (!expectedHash) return { report: readReportFile(filePath), mismatch: false };
  if (!filePath || typeof filePath !== 'string') return { report: '', mismatch: true };
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size === 0 || stat.size > MAX_HASH_REPORT_BYTES) {
      return { report: '', mismatch: true };
    }
    const buf = Buffer.alloc(stat.size);
    let total = 0;
    while (total < stat.size) {
      const n = fs.readSync(fd, buf, total, stat.size - total, total);
      if (n === 0) break;
      total += n;
    }
    if (total === 0) return { report: '', mismatch: true };
    const data = buf.subarray(0, total);
    const actualHash = createHash('sha256').update(data).digest('hex').slice(0, 16);
    if (actualHash !== expectedHash) return { report: '', mismatch: true };
    let sliceLen = Math.min(total, MAX_REPORT_DISPLAY_BYTES);
    if (sliceLen < total) {
      // Back up past any trailing UTF-8 continuation bytes and incomplete lead byte.
      while (sliceLen > 0 && (data[sliceLen] & 0xc0) === 0x80) sliceLen -= 1;
    }
    let text = data.subarray(0, sliceLen).toString('utf8');
    if (total > MAX_REPORT_DISPLAY_BYTES) text += '\n\n...(truncated)';
    return { report: text.trim(), mismatch: false };
  } catch {
    return { report: '', mismatch: true };
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
    }
  }
}

export function readRunLogs(dir) {
  let records;
  try {
    records = readRecords(dir);
  } catch (err) {
    if (!['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(err.code)) throw err;
    records = new Map();
  }
  let latest;
  try {
    latest = readOwnership(ownershipFile(dir));
  } catch {
    // If the persisted owners cannot be verified, expose only state metadata.
    latest = null;
  }
  if (latest) {
    for (const record of records.values()) indexRecord(latest, record);
  }

  function load(record, status, includeDetail) {
    const logSuperseded = !latest || Boolean(
      record.logFile && isNewerForField('logFile', latest.logFiles[record.logFile], record),
    );
    const outSuperseded = !latest || Boolean(
      record.outFile && isNewerForField('outFile', latest.outFiles[record.outFile], record),
    );
    const blocked = logSuperseded || outSuperseded;
    const log = blocked ? { superseded: true } : readLog(record, status, includeDetail);
    if (!includeDetail) return log;

    let report = '';
    let outHashMismatch = false;
    if (status !== 'running' && !log.superseded) {
      const expected = typeof record.outHash === 'string' ? record.outHash : '';
      const verified = readVerifiedReport(record.outFile, expected);
      report = verified.report;
      outHashMismatch = verified.mismatch;
    }
    const detail = {
      ...(log.stream ?? streamDetail([], log.superseded ? 'superseded' : '')),
      editedFiles: log.parsed?.editedFiles ?? [],
      events: log.parsed?.events ?? [],
      tailLines: log.parsed?.tailLines ?? [],
      logTruncated: log.truncated ?? false,
      logBytes: log.size ?? 0,
      logFile: log.superseded ? '' : record.logFile || '',
      outFile: log.superseded || outHashMismatch ? '' : record.outFile || '',
      report,
      reportHash: computeReportHash(report),
    };
    return { ...log, detail };
  }
  return { records, load };
}

export function clearRunRecords(dir, withJsonLock, canRemove) {
  const file = ownershipFile(dir);
  return withJsonLock(file, 'run history', publish => {
    const marks = readOwnership(file);
    const allOldest = emptyIndex();
    const targets = [];
    let kept = 0;
    for (const [name, record] of readRecords(dir)) {
      const valid = record.version === 1 && record.runId + '.json' === name;
      indexRecord(allOldest, record, true);
      if (valid && canRemove(record)) targets.push(record);
      else if (valid) kept++;
    }

    // Publish ownership advances for every target newer than ANY record in dir
    // (including other targets that could survive if a later unlink fails).
    let advanced = false;
    for (const record of targets) {
      for (const field of PATH_FIELDS) {
        const name = record[field];
        const key = field + 's';
        const oldestRef = allOldest[key][name];
        if (!name || !oldestRef || !isNewerForField(field, record, oldestRef)) continue;
        const prev = marks[key][name];
        if (prev && !isNewerForField(field, record, prev)) continue;
        marks[key][name] = {
          runId: record.runId,
          startedAt: String(record.startedAt || ''),
          finishedAt: record.finishedAt ? String(record.finishedAt) : null,
        };
        advanced = true;
      }
    }
    if (advanced) publish(marks);

    let removed = 0;
    for (const record of targets.sort(compareRecords)) {
      try {
        fs.unlinkSync(path.join(dir, record.runId + '.json'));
        removed++;
      } catch (err) {
        if (err.code !== 'ENOENT') throw err;
      }
    }

    // Prune marks only against records that actually remain on disk after unlink.
    const remainingOldest = emptyIndex();
    for (const record of readRecords(dir).values()) {
      indexRecord(remainingOldest, record, true);
    }
    let pruned = false;
    for (const [key, entries] of Object.entries(marks)) {
      const field = key.slice(0, -1);
      for (const [name, owner] of Object.entries(entries)) {
        const survivor = remainingOldest[key][name];
        if (survivor && isNewerForField(field, owner, survivor)) continue;
        delete entries[name];
        pruned = true;
      }
    }
    if (pruned) {
      if (Object.values(marks).some(entries => Object.keys(entries).length)) publish(marks);
      else fs.rmSync(file, { force: true });
    }
    return { removed, kept };
  });
}
