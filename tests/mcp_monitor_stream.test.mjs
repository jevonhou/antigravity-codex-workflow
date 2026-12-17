import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { readBoundedFile } from '../mcp/log-parser.mjs';
import { readStreamLog, scanLines } from '../mcp/stream-reader.mjs';
import { parseStream } from '../mcp/stream-parser.mjs';
import {
  budgetStream, computeStreamRevision, computeReportHash, MAX_STREAM_BYTES, MAX_STREAM_ITEMS,
} from '../mcp/stream-budget.mjs';
import { clearFinishedRuns, getRunDetail, listRuns } from '../mcp/store.mjs';
import { buildStreamBlocks, STREAM_STRINGS } from '../mcp/ui/message-stream.mjs';
import {
  createStreamState,
  resetStreamState,
  isStreamExpanded,
  toggleStreamExpanded,
  reconcileGroupExpandKeys,
} from '../mcp/ui/message-stream-state.mjs';

const ids = { runId: 'run', logGen: 'gen' };
function parse(text, options = {}) {
  return parseStream({ ...ids, exists: true, headBuf: Buffer.from(text) }, { ...ids, ...options }).items;
}

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-stream-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const logFile = path.join(dir, 'log');
  const outFile = path.join(dir, 'report');
  function record(patch = {}) {
    const data = { runId: 'run', logFile, outFile, cwd: '/repo', status: 'ok', ...patch };
    fs.writeFileSync(path.join(dir, data.runId + '.json'), JSON.stringify(data));
  }
  return { dir, logFile, outFile, record, detail: () => getRunDetail(dir, 'run') };
}

test('full log keeps CRLFs, real byte positions, status, diffs and non-shell tools', () => {
  const log = [
    'workdir: /repo', 'session id: alpha', 'user', '检查代码', '  保留缩进',
    'hook: BeforeToolUse', 'codex', '先读文件', 'thinking', '检查测试',
    '2026-12-01T00:00Z WARN rmcp::transport: closed', 'exec', '',
    '/bin/zsh -lc "npm test" in /repo', ' succeeded in 1m 2.4s:', '  first', '', '  second',
    'exec', 'git status', ' exited -2 in 12ms:', 'error',
    'file update', 'M src/a.js', 'A /elsewhere/b.js',
    'apply patch', '*** Update File: src/c.js', '@@', '-old', '+new',
    'patch: completed', '/repo/src/c.js', 'mcp: docs starting', 'mcp: docs ready',
    'web_search query', 'image_generation completed in 5s', 'codex', '完成',
    'tokens used', '12,345',
  ].join('\r\n');
  const items = parse(log, { effectiveStatus: 'ok', cwd: '/wrong' });
  assert.deepEqual(items.map(i => i.kind), [
    'prompt', 'message', 'thinking', 'exec', 'exec', 'file', 'file', 'file',
    'tool', 'tool', 'tool', 'message',
  ]);
  assert.equal(items[0].text, '检查代码\r\n  保留缩进');
  assert.equal(items[0].source, 'log');
  assert.equal(items[1].source, 'log');
  assert.equal(items[2].text, '检查测试');
  assert.deepEqual(items[3], {
    id: 'run:gen:exec:' + Buffer.from(log).indexOf('exec\r\n'), kind: 'exec',
    summary: 'npm test', command: '/bin/zsh -lc "npm test" in /repo',
    status: 'ok', duration: '1m 2.4s', output: '  first\r\n\r\n  second',
  });
  assert.equal(items[4].status, 'exit -2');
  assert.equal(items[5].path, '/repo/src/a.js');
  assert.equal(items[5].displayPath, 'src/a.js');
  assert.equal(items[6].displayPath, 'b.js');
  assert.equal(items[7].diff, '@@\r\n-old\r\n+new');
  assert.equal(items[7].status, 'M');
  assert.equal(items[8].name, 'docs');
  assert.equal(items[8].status, 'ok');
  assert.equal(items[9].status, 'unknown');
  assert.equal(items[10].duration, '5s');
  assert.equal(items[11].text, '完成');
});

test('stdout literals, incomplete sections and fenced examples stay in the output', () => {
  const output = [
    'codex', 'file update', 'M fake.ts', 'exec', 'documentation',
    'file update', 'M other.ts', 'ordinary stdout continues',
    'apply patch', 'not a path', 'patch: completed', 'also not a path',
    'tokens used', 'some text', 'succeeded in printing results',
    '```sh', 'exec', 'ls', 'codex', 'literal example', 'file update', 'M fake.ts',
    ' succeeded in 3ms:', 'thinking', 'example', '```', 'codex',
  ].join('\n');
  const items = parse('exec\ncat examples\n succeeded in 1s:\n' + output);
  assert.equal(items.length, 1);
  assert.equal(items[0].output, output);
  assert.equal(items[0].duration, '1s');
  assert.equal(parse('exec\nls\nsucceeded in printing results\n')[0].status, 'running');
  assert.equal(parse('codex\n正文\nexec')[0].text, '正文\nexec');
});

test('multiline commands and quoted or unquoted heredocs protect internal markers', () => {
  for (const end of ["'EOF'", '"EOF"', 'EOF']) {
    const cmd = ['cat <<' + end, 'exec', 'pwd', 'codex', 'inside', 'succeeded in 9s:',
      'file update', 'M bad.ts', 'EOF', '  echo next'].join('\n');
    const items = parse('exec\n' + cmd + '\nsucceeded in 2ms:\n  text\n  部分');
    assert.equal(items.length, 1);
    assert.equal(items[0].command, cmd);
    assert.equal(items[0].duration, '2ms');
    assert.equal(items[0].output, '  text\n  部分');
  }
});

test('late results only update a unique running exec, never guess concurrent ownership', () => {
  const single = parse('exec\nls\ncodex\nwaiting\nsucceeded in 1.2s:\nfiles\n');
  assert.deepEqual(single.map(i => i.kind), ['exec', 'message']);
  assert.equal(single[0].output, 'files');
  assert.equal(single[0].status, 'ok');
  const many = parse('exec\ncommand_one\nexec\ncommand_two\nexited 3 in 2s:\nerr\nsucceeded in 1s:\nok\n');
  assert.deepEqual(many.map(i => i.status), ['unknown', 'unknown', 'exit 3', 'ok']);
  assert.ok(many.slice(2).every(i => i.unattributed));
  assert.equal(many[2].output, 'err');
  assert.equal(many[3].output, 'ok');
  assert.equal(parse('succeeded in 1ms:\nfoo')[0].unattributed, true);
  for (const status of ['ok', 'failed', 'stale', 'interrupted']) {
    const items = parse('exec\npwd\nthinking\n计划\nmcp: search starting\n', { effectiveStatus: status });
    assert.deepEqual(items.filter(i => i.status).map(i => i.status),
      Array(2).fill(status === 'interrupted' ? 'interrupted' : 'unknown'));
  }
});

test('exact window, aligned tail, empty log preview, rewrite and incomplete UTF-8', t => {
  const { logFile } = fixture(t);
  const read = () => readStreamLog(logFile, { headBytes: 4, tailBytes: 6 });
  assert.equal(read().exists, false);
  fs.writeFileSync(logFile, '');
  assert.deepEqual(parseStream(read(), { runId: 'r', promptPreview: '预览' }).items, [{
    id: 'r:' + read().logGen + ':prompt:synthetic:0', kind: 'prompt', text: '预览', source: 'preview',
  }]);
  fs.writeFileSync(logFile, '😀123456');
  const full = read();
  assert.equal(full.truncated, false);
  assert.equal(full.headBuf.toString(), '😀123456');
  assert.equal(full.tailBuf.length, 0);
  fs.writeFileSync(logFile, '中😀\ncodex\n');
  const split = read();
  assert.notEqual(split.logGen, full.logGen);
  assert.equal(split.headBuf.toString(), '中');
  assert.equal(split.tailBuf.toString(), 'codex\n');
  assert.equal(split.tailOffset, 8);
  assert.equal(split.omittedBytes, 5);
  assert.equal([...scanLines(split.tailBuf, split.tailOffset)][0].byteOffset, 8);
  fs.writeFileSync(logFile, Buffer.from('文😀').subarray(0, 6));
  assert.equal(read().headBuf.toString(), '文');
  fs.writeFileSync(logFile, '0123456789abc');
  assert.equal(read().tailBuf.length, 0);
});

test('over 6 MiB: head cannot leak pending state into tail, append retains absolute IDs', t => {
  const { logFile, record, detail } = fixture(t);
  const header = 'session id: alpha\nuser\n中文\nexec\npwd\n';
  const suffix = '\nstray output\nsucceeded in 1ms:\nnoise\ncodex\n你好\nexec\nls\nsucceeded in 1ms:\n好\n';
  const log = header + '汉'.repeat(2200000) + suffix;
  fs.writeFileSync(logFile, log);
  record({ sessionId: 'alpha' });
  const read = readStreamLog(logFile);
  assert.equal(read.truncated, true);
  assert.ok(read.headBuf.length <= 64 * 1024);
  assert.ok(read.tailBuf.length <= 6 * 1024 * 1024);
  assert.ok(!read.headBuf.toString().includes('\uFFFD'));
  assert.equal(read.tailBuf.toString(), suffix.slice(1));
  assert.equal(read.omittedBytes, read.tailOffset - read.headBuf.length);
  const before = detail();
  assert.equal(before.streamTruncated, true);
  assert.equal(before.truncatedReason, 'log_window');
  assert.deepEqual(before.stream.map(i => i.kind), ['prompt', 'gap', 'message', 'exec']);
  assert.equal(before.stream[0].text, '中文');
  assert.ok(!before.stream[0].truncated);
  assert.equal(before.stream[1].omittedBytes, read.omittedBytes);
  assert.equal(before.stream[2].id, 'run:' + read.logGen + ':message:' + Buffer.from(log).indexOf('codex\n'));
  fs.appendFileSync(logFile, 'codex\n完成\n');
  const after = detail();
  assert.deepEqual(after.stream.slice(0, 4).map(i => i.id), before.stream.map(i => i.id));
  assert.notEqual(after.streamRevision, before.streamRevision);
  fs.writeFileSync(logFile, 'user\n' + '界'.repeat(2200000) + '\ncodex\n新消息\n');
  const changed = detail();
  assert.equal(changed.stream[0].truncated, true);
  assert.ok(!changed.stream[0].text.includes('\uFFFD'));
  assert.equal(changed.stream.at(-1).text, '新消息');
});

function withinBudget(result) {
  assert.ok(result.stream.length <= MAX_STREAM_ITEMS);
  assert.ok(Buffer.byteLength(JSON.stringify(result.stream), 'utf8') <= MAX_STREAM_BYTES);
  assert.match(result.streamRevision, /^[0-9a-f]{16}$/);
  assert.equal(result.streamRevision, computeStreamRevision(
    result.stream, result.streamTruncated, result.truncatedReason,
  ));
}

test('item budget pins prompt, counts omissions, and keeps the latest messages', () => {
  const items = parse('user\n任务\n' + Array.from({ length: 250 }, (_, i) => 'codex\n' + i + '\n').join(''));
  const result = budgetStream(items, ids);
  withinBudget(result);
  assert.equal(result.truncatedReason, 'item_limit');
  assert.equal(result.stream.length, 200);
  assert.equal(result.stream[0].text, '任务');
  assert.deepEqual(result.stream[1], {
    kind: 'gap', reason: 'item_limit', omittedCount: 52, id: 'run:gen:gap:synthetic:1',
  });
  assert.equal(result.stream[2].text, '52');
  assert.equal(result.stream.at(-1).text, '249');
});

test('byte budget counts escapes, preserves recent previews and trims huge Chinese text', () => {
  const log = 'user\n' + '😀'.repeat(2500) + '\nfile update\nM src/main.js\n@@\n+' +
    '改'.repeat(60000) + '\nexec\nls\nsucceeded in 3ms:\n' + '"\\\t'.repeat(30000) +
    '\ncodex\n' + '文'.repeat(33000) + '\n';
  const items = parse(log);
  const result = budgetStream(items, ids);
  withinBudget(result);
  assert.equal(result.truncatedReason, 'byte_budget');
  const [prompt, file, exec, message] = result.stream;
  assert.equal(prompt.truncated, true);
  assert.equal(prompt.text, '😀'.repeat(1000));
  assert.ok(file.diffTruncated && file.diff.length >= 1024);
  assert.ok(exec.outputTruncated && exec.output.length >= 1024);
  assert.ok(message.truncated && message.text.length > 20000);
  assert.equal(items[3].text.length, 33000);
  const single = budgetStream(parse('thinking\n' + '中'.repeat(33000)), ids);
  withinBudget(single);
  assert.equal(single.stream[0].truncated, true);

  const sequential = budgetStream(parse(('exec\nls\nsucceeded in 1ms:\n' + 'x'.repeat(30000) + '\n').repeat(4)), ids);
  withinBudget(sequential);
  assert.ok(sequential.stream[0].outputTruncated);
  assert.ok(sequential.stream.slice(1).every(i => i.output.length === 30000));
});

test('extreme budget merges item and byte omissions without dropping the prompt', () => {
  const items = parse('user\nkeep\nfile update\n' + Array.from({ length: 230 },
    (_, i) => 'M ' + i + 'x'.repeat(900) + '.js\n').join(''));
  const result = budgetStream(items, ids);
  withinBudget(result);
  assert.equal(result.stream[0].text, 'keep');
  assert.equal(result.stream[1].reason, 'byte_budget');
  assert.equal(result.stream[1].omittedCount, items.length - result.stream.length + 1);
  assert.equal(result.stream.at(-1).id, items.at(-1).id);
});

test('revision covers content, status and both truncation fields; report hashes independently', () => {
  const items = parse('exec\nls\n');
  const hash = computeStreamRevision(items, false, '');
  assert.equal(hash, computeStreamRevision(parse('exec\nls\n'), false, ''));
  assert.notEqual(hash, computeStreamRevision(items, true, ''));
  assert.notEqual(hash, computeStreamRevision(items, false, 'superseded'));
  items[0].status = 'ok';
  const finished = computeStreamRevision(items, false, '');
  assert.notEqual(hash, finished);
  items[0].output = 'done';
  assert.notEqual(finished, computeStreamRevision(items, false, ''));
  assert.equal(computeReportHash(''), '');
  assert.equal(computeReportHash('报告'), createHash('sha256').update('报告').digest('hex').slice(0, 16));
});

function observeOpens(t) {
  const opened = [];
  const original = fs.openSync;
  fs.openSync = function(file, flags, ...args) {
    if (flags === 'r') opened.push(file);
    return original.call(this, file, flags, ...args);
  };
  t.after(() => { fs.openSync = original; });
  return opened;
}

test('list skips reports and stream, cache skips log reads but refreshes changed reports', t => {
  const { dir, logFile, outFile, record, detail } = fixture(t);
  fs.writeFileSync(logFile, 'user\n任务\nexec\npwd\n');
  fs.writeFileSync(outFile, '结果');
  record();
  const opened = observeOpens(t);
  const [summary] = listRuns(dir, { env: {} }).runs;
  assert.equal(opened.includes(outFile), false);
  assert.equal(opened.filter(f => f === logFile).length, 1);
  assert.ok(!('stream' in summary));
  opened.length = 0;
  const first = detail();
  assert.equal(opened.filter(f => f === logFile).length, 1);
  assert.deepEqual(Object.fromEntries(Object.keys(summary).map(k => [k, first[k]])), summary);
  assert.equal(first.reportHash, computeReportHash('结果'));
  fs.writeFileSync(outFile, '新结果');
  opened.length = 0;
  const hit = detail();
  assert.ok(!opened.includes(logFile));
  assert.equal(hit.stream, first.stream);
  assert.notEqual(hit.reportHash, first.reportHash);
  assert.equal(hit.streamRevision, first.streamRevision);
  fs.appendFileSync(logFile, 'succeeded in 5ms:\n/tmp\n');
  assert.equal(detail().stream[1].status, 'ok');
  assert.ok(opened.includes(logFile));
});

test('cache invalidates on status, preview, cwd, session, replacement and missing log', t => {
  const { logFile, record, detail } = fixture(t);
  const log = 'session id: a\nexec\nls\nfile update\nM file.txt\n';
  fs.writeFileSync(logFile, log);
  record({ promptPreview: 'start', status: 'running' });
  const live = detail();
  assert.equal(live.stream[0].source, 'preview');
  assert.equal(live.stream[1].status, 'running');
  record({ promptPreview: 'start', status: 'ok' });
  assert.equal(detail().stream[1].status, 'unknown');
  record({ promptPreview: 'changed' });
  assert.equal(detail().stream[0].text, 'changed');
  record({ promptPreview: 'changed', cwd: '/new' });
  assert.equal(detail().stream[2].path, '/new/file.txt');
  record({ sessionId: 'b', promptPreview: 'changed', cwd: '/new' });
  assert.equal(detail().truncatedReason, 'superseded');
  record({ promptPreview: 'changed' });
  fs.writeFileSync(logFile + '.new', log);
  fs.renameSync(logFile + '.new', logFile);
  assert.notEqual(detail().stream[1].id, live.stream[1].id);
  fs.unlinkSync(logFile);
  const missing = detail();
  assert.deepEqual(missing.stream, []);
  assert.equal(missing.streamTruncated, false);
  assert.equal(missing.truncatedReason, '');
});

test('LRU promotes hits and evicts at 16 entries', t => {
  const { logFile, record, detail } = fixture(t);
  fs.writeFileSync(logFile, 'codex\nhello\n');
  const read = index => {
    record({ promptPreview: String(index) });
    return detail().stream;
  };
  const first = read(0);
  const second = read(1);
  for (let i = 2; i < 16; i++) read(i);
  assert.equal(read(0), first);
  read(16);
  assert.equal(read(0), first);
  assert.notEqual(read(1), second);
});

test('superseded logs bypass cached data and disk, session mismatch suppresses all foreign data', t => {
  const { dir, logFile, outFile, record, detail } = fixture(t);
  fs.writeFileSync(logFile, 'workdir: /foreign\nsession id: other\nexec\nls\nfile update\nM x.js\n');
  fs.writeFileSync(outFile, 'foreign report');
  record({ sessionId: 'mine' });
  const opened = observeOpens(t);
  const mismatch = detail();
  assert.equal(mismatch.truncatedReason, 'superseded');
  assert.equal(mismatch.streamTruncated, false);
  assert.deepEqual(mismatch.stream, []);
  assert.equal(mismatch.reportHash, '');
  assert.equal(mismatch.report, '');
  assert.ok(!opened.includes(outFile));
  assert.equal(mismatch.cwd, '/repo');
  assert.equal(listRuns(dir, { env: {} }).runs[0].commandCount, 0);
  for (const field of ['events', 'editedFiles', 'tailLines']) assert.deepEqual(mismatch[field], []);
  record();
  assert.equal(detail().stream.length, 2);
  record({ runId: 'z-newer', outFile: '' });
  opened.length = 0;
  const old = detail();
  assert.equal(old.truncatedReason, 'superseded');
  assert.equal(old.streamTruncated, false);
  assert.equal(old.streamRevision, computeStreamRevision([], false, 'superseded'));
  assert.deepEqual(old.stream, []);
  assert.equal(old.report, '');
  assert.ok(!opened.includes(logFile) && !opened.includes(outFile));
});

test('detail projects the same legacy window for full and truncated timeline and stream', t => {
  const { logFile } = fixture(t);
  for (const length of [10, 105 * 1024, 6400 * 1024]) {
    fs.writeFileSync(logFile, 'workdir: /demo\n' + 'x'.repeat(length) + '\ncodex\n正文\n');
    const { head, tail, truncated } = readBoundedFile(logFile);
    const read = readStreamLog(logFile, { includeTimeline: true });
    assert.deepEqual(read.timeline, { head, tail, truncated });
  }
});

test('patch and diff paths identify one change, terminal half lines cannot consume tokens', () => {
  const items = parse([
    'apply patch', '*** Begin Patch', '*** Update File: src/a.js', '@@', '+ok',
    '*** End Patch', 'patch: completed', 'src/a.js',
    'file update', 'diff --git a/src/b.js b/src/b.js', '--- a/src/b.js', '+++ b/src/b.js',
    '@@', '-old', '+new', 'codex', '# Summary', 'tokens used', '12',
  ].join('\n'), { cwd: '/repo' });
  assert.deepEqual(items.map(i => i.kind), ['file', 'file', 'message']);
  assert.equal(items[0].diff, '@@\n+ok');
  assert.equal(items[1].path, '/repo/src/b.js');
  assert.match(items[1].diff, /^diff --git/);
  assert.equal(items[2].text, '# Summary\ntokens used\n12');
});

test('moving tail window retains surviving message IDs and ignores incomplete leading lines', t => {
  const { logFile } = fixture(t);
  const initial = 'user\n说明\nexec\nls\n' + '略'.repeat(100) + '\n' +
    '重复内容\n'.repeat(8) + 'codex\n保留这一段\n';
  fs.writeFileSync(logFile, initial);
  const read = () => readStreamLog(logFile, { headBytes: 32, tailBytes: 80 });
  const first = read();
  const before = parseStream(first, ids).items;
  fs.appendFileSync(logFile, 'codex\n新增\n');
  const second = read();
  assert.ok(second.tailOffset > first.tailOffset);
  const after = parseStream(second, ids).items;
  assert.deepEqual(after.map(i => i.kind), ['prompt', 'gap', 'message', 'message']);
  assert.equal(after[2].id, before[2].id);
  assert.equal(after[2].id, 'run:' + first.logGen + ':message:' + Buffer.from(initial).indexOf('codex'));
});

test('apply patch followed by patch: completed handles spaced directory paths cleanly', () => {
  const cwd = '/Users/demo/Agent 画布';
  const items = parse([
    'codex',
    '准备应用补丁。',
    'apply patch',
    'patch: completed',
    `${cwd}/src/chat-service.mjs`,
    'diff --git a/src/chat-service.mjs b/src/chat-service.mjs',
    '@@ -1 +1 @@',
    '-old',
    '+new',
    'codex',
    '补丁已应用。',
  ].join('\n'), { cwd });
  assert.deepEqual(items.map(i => i.kind), ['message', 'file', 'message']);
  assert.equal(items[0].text, '准备应用补丁。');
  assert.equal(items[1].path, `${cwd}/src/chat-service.mjs`);
  assert.equal(items[1].displayPath, 'src/chat-service.mjs');
  assert.match(items[1].diff, /^diff --git/);
  assert.equal(items[2].text, '补丁已应用。');
});

test('clearing a page of 60 keeps the omitted resume run blocked', t => {
  const { dir, logFile, outFile, record, detail } = fixture(t);
  const mark = path.join(dir, '.path-ownership.json');
  const base = { version: 1, sessionId: 'shared', mode: 'resume' };
  const at = i => new Date(Date.UTC(2026, 11, 1, 0, 0, i)).toISOString();
  record({ ...base, startedAt: at(0) });
  fs.writeFileSync(logFile, 'session id: shared\ncodex\noriginal\n');
  assert.equal(detail().stream[0].text, 'original');
  for (let i = 1; i <= 60; i++) {
    record({ ...base, runId: 'resume-' + i, startedAt: at(i), finishedAt: at(i + 1), outFile: '' });
  }
  fs.writeFileSync(logFile, 'session id: shared\nexec\npwd\nsucceeded in 1ms:\n/new\n');
  fs.writeFileSync(outFile, 'old report');
  const page = listRuns(dir, { env: {}, limit: 60 });
  assert.equal(page.counts.total, 61);
  assert.equal(page.runs[0].commandCount, 1);
  assert.equal(detail().truncatedReason, 'superseded');
  assert.ok(!fs.existsSync(mark));
  const runIds = page.runs.map(run => run.runId);
  assert.deepEqual(clearFinishedRuns(dir, { runIds }), { removed: 60, kept: 1 });
  const opened = observeOpens(t);
  assert.equal(listRuns(dir, { env: {} }).runs[0].commandCount, 0);
  const old = detail();
  assert.equal(old.truncatedReason, 'superseded');
  assert.deepEqual(old.stream, []);
  assert.equal(old.logFile, '');
  assert.equal(old.outFile, '');
  assert.equal(old.report, '');
  assert.ok(!opened.includes(logFile) && !opened.includes(outFile));
  assert.deepEqual(JSON.parse(fs.readFileSync(mark)), {
    logFiles: { [logFile]: { runId: 'resume-60', startedAt: at(60), finishedAt: at(61) } },
    outFiles: {},
  });
  record({ ...base, startedAt: at(62), runId: 'next' });
  assert.equal(getRunDetail(dir, 'next').commandCount, 1);
  clearFinishedRuns(dir, { runIds: ['run'] });
  assert.ok(!fs.existsSync(mark));
  assert.ok(fs.existsSync(logFile) && fs.existsSync(outFile));
});

test('same-second runs sharing only a report use finish time then run ID, even after sequential clears', t => {
  const { dir, logFile, outFile, record } = fixture(t);
  const base = { version: 1, startedAt: '2026-12-01T01:00:00Z', finishedAt: '2026-12-01T01:00:01Z' };
  const later = { ...base, finishedAt: '2026-12-01T01:00:02Z' };
  fs.writeFileSync(outFile, 'latest report');
  for (const [runId, times] of [['z', base], ['a', later], ['b', later]]) {
    fs.writeFileSync(logFile + runId, 'exec\nls\nsucceeded in 1ms:\n' + runId);
    record({ ...times, runId, logFile: logFile + runId });
  }
  const get = id => getRunDetail(dir, id);
  assert.equal(get('b').report, 'latest report');
  for (const runId of ['b', 'a']) {
    for (const older of runId === 'b' ? ['a', 'z'] : ['z']) {
      assert.equal(get(older).truncatedReason, 'superseded');
    }
    clearFinishedRuns(dir, { runIds: [runId] });
    assert.equal(get('z').reportHash, '');
    assert.deepEqual(get('z').stream, []);
    assert.equal(get('z').logBytes, 0);
    assert.ok(listRuns(dir, { env: {} }).runs.every(run => run.commandCount === 0));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, '.path-ownership.json'))), {
      logFiles: {}, outFiles: { [outFile]: { runId: 'b', startedAt: later.startedAt, finishedAt: later.finishedAt } },
    });
  }
  clearFinishedRuns(dir);
  assert.ok(!fs.existsSync(path.join(dir, '.path-ownership.json')));
});

test('ownership advances atomically and an incomplete directory scan cannot erase it', t => {
  const { dir, record, detail } = fixture(t);
  const file = path.join(dir, '.path-ownership.json');
  record({ version: 1 });
  record({ version: 1, runId: 'second' });
  const clear = () => clearFinishedRuns(dir, { runIds: ['second'] });
  const rename = fs.renameSync;
  const publish = t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === file) throw new Error('cannot publish');
    return rename(from, to);
  });
  assert.throws(clear, /cannot publish/);
  publish.mock.restore();
  assert.ok(fs.existsSync(path.join(dir, 'second.json')));
  assert.ok(!fs.existsSync(file));
  assert.equal(clear().removed, 1);
  const saved = fs.readFileSync(file, 'utf8');
  const readdir = fs.readdirSync;
  const scan = t.mock.method(fs, 'readdirSync', (target, ...args) => {
    if (target === dir) throw new Error('cannot scan');
    return readdir(target, ...args);
  });
  assert.throws(clear, /cannot scan/);
  scan.mock.restore();
  assert.equal(fs.readFileSync(file, 'utf8'), saved);
  assert.equal(detail().truncatedReason, 'superseded');
  fs.writeFileSync(file, '{');
  assert.equal(detail().truncatedReason, 'superseded');
  assert.throws(clear, SyntaxError);
  assert.equal(fs.readFileSync(file, 'utf8'), '{');
});

test('clearing all owners together needs no persisted paths', t => {
  const { dir, record } = fixture(t);
  record({ version: 1 });
  record({ version: 1, runId: 'second' });
  assert.deepEqual(clearFinishedRuns(dir), { removed: 2, kept: 0 });
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('list and detail stop metadata before prompt, stdout and patch markers, including beyond 8 KiB', t => {
  const { dir, logFile, record, detail } = fixture(t);
  record({ sessionId: 'mine' });
  for (const section of ['user', 'exec\nls\nsucceeded in 1ms:', 'apply patch in /repo']) {
    fs.writeFileSync(logFile, section + '\nsession id: fake\nworkdir: /wrong\nmodel: fake\nfile update\nM src/a.js\n');
    const [summary] = listRuns(dir, { env: {} }).runs;
    const run = detail();
    for (const value of [summary, run]) {
      assert.equal(value.cwd, '/repo');
      assert.equal(value.model, '');
      assert.equal(value.editedFileCount, 1);
    }
    assert.equal(run.editedFiles[0].path, '/repo/src/a.js');
    assert.equal(run.truncatedReason, '');
  }
  fs.writeFileSync(logFile, 'x'.repeat(9000) + '\nsession id: other\nexec\nls\n' + 'y'.repeat(180000) + '\nexec\npwd\n');
  assert.equal(listRuns(dir, { env: {} }).runs[0].commandCount, 0);
  assert.equal(detail().truncatedReason, 'superseded');
});

test('quoted shifts, invalid delimiters and complete commands cannot swallow later sections', () => {
  for (const command of [
    `/bin/zsh -lc "python -c 'print(1 << 10)'" in /repo`,
    "python -c 'print(1 << bits)'",
    'echo "cat <<LITERAL"',
    'echo 1 << 10',
    '/bin/sh -c "cat <<END" in /repo',
    'cat <<EOF',
  ]) {
    const gap = command === 'cat <<EOF' ? '' : 'continued\n';
    const items = parse('exec\n' + command + '\n' + gap + 'succeeded in 1ms:\n1024\ncodex\nfinished\n');
    assert.equal(items[0].status, 'ok', command);
    assert.equal(items[1].text, 'finished');
  }
  for (const [command, quote] of [
    [`/bin/zsh -lc "cat <<'EOF'`, '"'],
    [String.raw`/bin/zsh -lc "cat <<\"EOF\"`, '"'],
    ["/bin/bash -lc 'cat <<EOF", "'"],
  ]) {
    const cmd = [command, 'exec', 'ls', 'codex', 'inside', 'EOF' + quote + ' in /repo'].join('\n');
    const items = parse('exec\n' + cmd + '\nsucceeded in 3ms:\ndone\n');
    assert.equal(items.length, 1);
    assert.equal(items[0].status, 'ok');
  }
});

test('only unclosed stdout fences recover at strong execution or token boundaries', () => {
  for (const fence of ['```', '~~~']) {
    const prefix = 'exec\nhead -n 5 README.md\nsucceeded in 1ms:\n' + fence + 'sh\ncodex\nexample\n';
    const next = 'exec\n/bin/zsh -lc "pwd" in /repo\nsucceeded in 2ms:\n/repo\n';
    const reply = 'codex\nfinished\n';
    const closed = parse(prefix + next + 'tokens used\n42\n' + fence + '\n' + reply);
    assert.deepEqual(closed.map(item => item.kind), ['exec', 'message']);
    assert.ok(closed[0].output.includes(next));
    for (const boundary of [next, 'exited 7 in 2s:\nfailed\n', 'tokens used\n42\n']) {
      const items = parse(prefix + boundary + reply);
      assert.equal(items[0].output, fence + 'sh\ncodex\nexample');
      assert.equal(items.at(-1).text, 'finished');
      if (boundary === next) assert.equal(items[1].output, '/repo');
      if (boundary.startsWith('exited')) assert.equal(items[1].unattributed, true);
    }
  }
});

test('late parallel results cannot attach to a new command until ambiguity drains', () => {
  const items = parse([
    'exec', 'command_a', 'exec', 'command_b', 'succeeded in 1ms:', 'A',
    'exec', 'command_c', 'exited 42 in 2ms:', 'B', 'succeeded in 3ms:', 'C',
    'exec', 'command_d', 'succeeded in 4ms:', 'D', '',
  ].join('\n'));
  assert.deepEqual(items.filter(i => i.command).map(i => i.status), ['unknown', 'unknown', 'unknown', 'ok']);
  assert.deepEqual(items.filter(i => i.unattributed).map(i => [i.status, i.output]),
    [['ok', 'A'], ['exit 42', 'B'], ['ok', 'C']]);
  assert.equal(items.at(-1).output, 'D');
});

test('spaced git paths retain the entire name and deduplicate file updates', () => {
  const file = 'docs/my file.md';
  const items = parse(`file update\nM ${file}\ndiff --git a/${file} b/${file}\n@@\n+ok\n`, { cwd: '/repo' });
  assert.equal(items.length, 1);
  assert.equal(items[0].path, '/repo/' + file);
  assert.match(items[0].diff, /^diff --git/);
});

test('first complete line stabilizes generation and early IDs across 256 bytes', t => {
  const { logFile } = fixture(t);
  fs.writeFileSync(logFile, 'partial');
  const read = () => readStreamLog(logFile);
  assert.match(read().logGen, /-pending$/);
  fs.appendFileSync(logFile, ' header\nuser\nhello\ncodex\nfirst\n');
  const before = read();
  fs.appendFileSync(logFile, 'codex\n' + '中'.repeat(200) + '\n');
  const after = read();
  assert.equal(before.logGen, after.logGen);
  assert.deepEqual(parseStream(after, ids).items.slice(0, 2).map(i => i.id),
    parseStream(before, ids).items.map(i => i.id));
});

test('tool failures replace the active summary and status or stand alone', () => {
  for (const result of ['failed', 'error', 'unavailable']) {
    const line = 'mcp: docs ' + result + ' in 2s';
    for (const prefix of ['', 'mcp: docs starting\n']) {
      const items = parse(prefix + line + '\n');
      assert.equal(items.length, 1);
      assert.equal(items[0].status, 'error');
      assert.equal(items[0].summary, line);
      assert.equal(items[0].duration, '2s');
    }
  }
});

test('byte budget flags clipped commands without mutating the source item', () => {
  const items = parse('exec\necho ' + '中'.repeat(40000) + '\nsucceeded in 1ms:\n');
  const result = budgetStream(items, ids);
  withinBudget(result);
  assert.equal(result.stream[0].commandTruncated, true);
  assert.ok(result.stream[0].command.length < items[0].command.length);
  assert.equal(items[0].commandTruncated, undefined);
});

test('buildStreamBlocks groups consecutive actions, deduplicates files, and merges identical final report', () => {
  const detail = {
    runId: 'r-ui',
    status: 'ok',
    report: 'All done.\n\n- Verified',
    stream: [
      { id: 'r-ui:g:prompt:0', kind: 'prompt', text: 'Fix bug', source: 'log' },
      { id: 'r-ui:g:message:10', kind: 'message', text: 'Checking repo.' },
      { id: 'r-ui:g:exec:30', kind: 'exec', summary: 'git status', command: 'git status', status: 'ok', duration: '12ms', output: '' },
      { id: 'r-ui:g:file:60', kind: 'file', path: '/repo/a.mjs', displayPath: 'a.mjs', status: 'M' },
      { id: 'r-ui:g:file:90', kind: 'file', path: '/repo/a.mjs', displayPath: 'a.mjs', status: 'M' },
      { id: 'r-ui:g:message:120', kind: 'message', text: 'All done.\r\n\r\n- Verified' },
    ],
  };
  const { blocks } = buildStreamBlocks(detail, STREAM_STRINGS.zh);
  assert.deepEqual(blocks.map(b => b.kind), ['prompt', 'message', 'action-group', 'final-report']);
  assert.equal(blocks[2].summary.cmdCount, 1);
  assert.equal(blocks[2].summary.fileCount, 1);
  assert.equal(blocks[3].isMerged, true);

  // Distinct trailing message must NOT be overwritten by report.
  const distinct = buildStreamBlocks({ ...detail, report: 'Final summary report' }, STREAM_STRINGS.en);
  assert.deepEqual(distinct.blocks.map(b => b.kind), ['prompt', 'message', 'action-group', 'message', 'final-report']);
  assert.equal(distinct.blocks[4].isMerged, false);
});

test('three-state expand preserves explicit user collapse and reconciles evicted group head', () => {
  const ss = createStreamState();
  resetStreamState(ss, 'r-1', { initialAnchor: 'bottom' });
  assert.equal(isStreamExpanded(ss, 'grp:a', true), true);
  toggleStreamExpanded(ss, 'grp:a', true);
  assert.equal(isStreamExpanded(ss, 'grp:a', true), false);
  reconcileGroupExpandKeys(ss, [{ key: 'grp:b', memberKeys: ['b', 'a'] }]);
  assert.equal(isStreamExpanded(ss, 'grp:b', true), false);
});

test('built mcp/app.html contains message stream styles and bundled runtime', () => {
  const html = fs.readFileSync(path.resolve('mcp/app.html'), 'utf8');
  assert.ok(html.includes('.ms-group-toggle'));
  assert.ok(html.includes('stream-root'));
  assert.ok(!html.includes('INLINE_EXTRA_CSS'));
  assert.ok(!html.includes('INLINE_APP_SCRIPT'));
});
