import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import os from 'node:os';
import { readStreamLog } from '../mcp/stream-reader.mjs';
import { parseStream } from '../mcp/stream-parser.mjs';
import { getRunDetail, listRuns, clearFinishedRuns } from '../mcp/store.mjs';
import {
  STREAM_STRINGS,
  buildStreamBlocks,
  patchMessageStream,
  hasStreamContent,
} from '../mcp/ui/message-stream.mjs';
import {
  createStreamState,
  resetStreamState,
  isStreamExpanded,
  toggleStreamExpanded,
  reconcileGroupExpandKeys,
  noteStreamProgress,
} from '../mcp/ui/message-stream-state.mjs';
import { buildQuotaBannerHtml, resolveDetailLanding } from '../mcp/ui/detail-view.mjs';
import { ROLE_PREFS_STRINGS, getRoleMeta, resolveQuotaBannerTarget } from '../mcp/ui/role-prefs.mjs';

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function makeFakeDom() {
  class FakeEl {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase();
      this.className = '';
      this.dataset = {};
      this.attrs = new Map();
      this.children = [];
      this.parentNode = null;
      this._html = '';
    }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    removeAttribute(k) { this.attrs.delete(k); }
    get firstElementChild() { return this.children[0] || null; }
    get nextElementSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return idx >= 0 ? this.parentNode.children[idx + 1] || null : null;
    }
    set innerHTML(v) {
      this._html = String(v);
      this.children = [];
      if (this._html === '<div class="ms-list"></div>') {
        const list = new FakeEl('div');
        list.className = 'ms-list';
        this.appendChild(list);
      }
    }
    get innerHTML() { return this._html; }
    appendChild(child) {
      if (child.parentNode) child.remove();
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    prepend(child) {
      if (child.parentNode) child.remove();
      child.parentNode = this;
      this.children.unshift(child);
      return child;
    }
    insertBefore(child, ref) {
      if (child.parentNode) child.remove();
      child.parentNode = this;
      if (!ref) {
        this.children.push(child);
      } else {
        const idx = this.children.indexOf(ref);
        if (idx >= 0) this.children.splice(idx, 0, child);
        else this.children.push(child);
      }
      return child;
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }
    querySelector(sel) {
      const m = /^:scope > \.([\w-]+)$/.exec(sel);
      if (!m) return null;
      const cls = m[1];
      return this.children.find((c) => c.className.split(/\s+/).includes(cls)) || null;
    }
  }
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: (tag) => new FakeEl(tag) };
  return {
    root: new FakeEl('div'),
    restore: () => { globalThis.document = prevDoc; },
  };
}

test('P1-04 & P2-10: equal-length output/diff updates and locale switches invalidate DOM rows and blocks', (t) => {
  const { root, restore } = makeFakeDom();
  t.after(restore);
  const ss = createStreamState();
  resetStreamState(ss, 'r1', { initialAnchor: 'bottom', status: 'running' });
  ss.expandModes.set('r1:g:exec:10', 'expanded');
  ss.expandModes.set('r1:g:file:20', 'expanded');

  const makeDetail = (output, diff) => ({
    runId: 'r1',
    status: 'running',
    stream: [
      { id: 'r1:g:prompt:0', kind: 'prompt', text: 'Run task', source: 'log' },
      { id: 'r1:g:exec:10', kind: 'exec', summary: 'cmd', command: 'echo hi', status: 'ok', duration: '1ms', output },
      { id: 'r1:g:file:20', kind: 'file', path: '/repo/a.js', displayPath: 'a.js', status: 'M', diff },
    ],
  });
  const baseCtx = {
    streamState: ss,
    escapeHtml,
    renderSimpleMarkdown: (s) => `<p>${escapeHtml(s)}</p>`,
    icon: () => '<svg/>',
  };

  patchMessageStream(root, makeDetail('BEFORE', '-aaa\n+bbb'), {
    ...baseCtx, detail: makeDetail('BEFORE', '-aaa\n+bbb'), dict: STREAM_STRINGS.zh,
  });
  const list = root.children[0];
  const promptEl = list.children[0];
  const groupList = list.children[1].children[1];
  assert.ok(promptEl.innerHTML.includes('任务指令'));
  assert.ok(groupList.children[0].innerHTML.includes('BEFORE'));
  assert.ok(groupList.children[1].innerHTML.includes('+bbb'));

  // Same-length replacements must re-patch both exec output and file diff!
  const d2 = makeDetail('AFTER!', '-aaa\n+ccc');
  patchMessageStream(root, d2, { ...baseCtx, detail: d2, dict: STREAM_STRINGS.zh });
  assert.ok(groupList.children[0].innerHTML.includes('AFTER!'));
  assert.ok(!groupList.children[0].innerHTML.includes('BEFORE'));
  assert.ok(groupList.children[1].innerHTML.includes('+ccc'));

  // Locale switch must update prompt label and group header immediately.
  patchMessageStream(root, d2, { ...baseCtx, detail: d2, dict: STREAM_STRINGS.en });
  assert.ok(promptEl.innerHTML.includes('Task brief'));
  assert.ok(!promptEl.innerHTML.includes('任务指令'));
});

test('P2-01 & P2-02: true leading-item eviction preserves collapse state and 200-cap tracks unread IDs', () => {
  const ss = createStreamState();
  resetStreamState(ss, 'r2', { initialAnchor: 'bottom', status: 'running' });

  const items1 = Array.from({ length: 200 }, (_, i) => `id:${i + 1}`);
  reconcileGroupExpandKeys(ss, [{ key: 'grp:id:1', memberKeys: items1 }]);
  toggleStreamExpanded(ss, 'grp:id:1', true);
  assert.equal(isStreamExpanded(ss, 'grp:id:1', true), false);

  noteStreamProgress(ss, items1, { isLive: true, hasSelection: false });
  ss.scrollMode = 'reading';

  // Evict id:1 completely and append id:201 (length stays 200).
  const items2 = Array.from({ length: 200 }, (_, i) => `id:${i + 2}`);
  assert.ok(!items2.includes('id:1'));
  reconcileGroupExpandKeys(ss, [{ key: 'grp:id:2', memberKeys: items2 }]);
  assert.equal(isStreamExpanded(ss, 'grp:id:2', true), false);

  const added = noteStreamProgress(ss, items2, { isLive: true, hasSelection: false });
  assert.equal(added, 1);
  assert.equal(ss.unreadCount, 1);
});

test('P2-04 & P2-09: failed preview-only run lands on Log tab, and truncated command hides copy button', (t) => {
  const failedPreviewOnly = {
    runId: 'r3',
    status: 'failed',
    stream: [{ id: 'r3:g:prompt:synthetic:0', kind: 'prompt', text: 'Do work', source: 'preview' }],
    report: '',
    tailLines: ['ERROR: sandbox refused'],
  };
  assert.equal(hasStreamContent(failedPreviewOnly), false);
  assert.equal(resolveDetailLanding(failedPreviewOnly, null).tab, 'log');
  assert.equal(resolveDetailLanding(failedPreviewOnly, 'files').tab, 'files');

  const { root, restore } = makeFakeDom();
  t.after(restore);
  const ss = createStreamState();
  resetStreamState(ss, 'r4', { initialAnchor: 'none', status: 'ok' });
  ss.expandModes.set('grp:r4:g:exec:1', 'expanded');
  ss.expandModes.set('r4:g:exec:1', 'expanded');
  const detail = {
    runId: 'r4',
    status: 'ok',
    stream: [
      {
        id: 'r4:g:exec:1',
        kind: 'exec',
        summary: 'long cmd',
        command: 'echo aaaaa…',
        commandTruncated: true,
        status: 'ok',
        duration: '5ms',
        output: '',
      },
    ],
  };
  patchMessageStream(root, detail, {
    detail,
    streamState: ss,
    dict: STREAM_STRINGS.zh,
    escapeHtml,
    renderSimpleMarkdown: (s) => s,
    icon: () => '<svg/>',
  });
  assert.equal(root._msCmdLookup.has('r4:g:exec:1'), false);
  const rowHtml = root.children[0].children[0].children[1].children[0].innerHTML;
  assert.ok(!rowHtml.includes('data-ms-copy-id'));
  assert.ok(rowHtml.includes('命令已精简'));
});

test('mcp/app.html matches mcp/ui/* sources without writing to disk', () => {
  const htmlPath = path.resolve('mcp/app.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const css = fs.readFileSync(path.resolve('mcp/ui/message-stream.css'), 'utf8').trim();
  assert.ok(html.includes(css), 'mcp/app.html is missing current message-stream.css');
  assert.ok(!html.includes('INLINE_EXTRA_CSS') && !html.includes('INLINE_APP_SCRIPT'));
  if (fs.existsSync(path.resolve('node_modules/esbuild'))) {
    execFileSync(process.execPath, [path.resolve('mcp/ui/build.mjs'), '--check'], { stdio: 'pipe' });
  }
});

test('R2 P1-01: overlapping shared outFile follows finish order and logFile rejects finishedAt leapfrog', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-r2-own-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const outFile = path.join(dir, 'shared.out');
  const logA = path.join(dir, 'a.log');
  const logB = path.join(dir, 'b.log');
  fs.writeFileSync(logA, 'codex\nA\n');
  fs.writeFileSync(logB, 'codex\nB\n');
  fs.writeFileSync(outFile, 'A report');
  fs.writeFileSync(path.join(dir, 'run-a.json'), JSON.stringify({
    version: 1, runId: 'run-a', logFile: logA, outFile, cwd: '/repo', status: 'ok',
    startedAt: '2026-12-01T00:00:01Z', finishedAt: '2026-12-01T00:00:04Z',
  }));
  fs.writeFileSync(path.join(dir, 'run-b.json'), JSON.stringify({
    version: 1, runId: 'run-b', logFile: logB, outFile, cwd: '/repo', status: 'ok',
    startedAt: '2026-12-01T00:00:02Z', finishedAt: '2026-12-01T00:00:03Z',
  }));
  assert.equal(getRunDetail(dir, 'run-a').report, 'A report');
  assert.equal(getRunDetail(dir, 'run-b').report, '');
  assert.equal(getRunDetail(dir, 'run-b').truncatedReason, 'superseded');
  clearFinishedRuns(dir, { runIds: ['run-a'] });
  assert.equal(getRunDetail(dir, 'run-b').report, '');
  assert.equal(getRunDetail(dir, 'run-b').truncatedReason, 'superseded');

  // Same-second shared logFile: updating A's finishedAt after B is cleared cannot reclaim B's log.
  const sharedLog = path.join(dir, 'shared.log');
  fs.writeFileSync(sharedLog, 'session id: s1\ncodex\nB log\n');
  fs.writeFileSync(path.join(dir, 'r-1.json'), JSON.stringify({
    version: 1, runId: 'r-1', sessionId: 's1', logFile: sharedLog, outFile: '', cwd: '/repo', status: 'running',
    startedAt: '2026-12-01T00:01:00Z', finishedAt: null,
  }));
  fs.writeFileSync(path.join(dir, 'r-2.json'), JSON.stringify({
    version: 1, runId: 'r-2', sessionId: 's1', logFile: sharedLog, outFile: '', cwd: '/repo', status: 'ok',
    startedAt: '2026-12-01T00:01:00Z', finishedAt: '2026-12-01T00:01:02Z',
  }));
  clearFinishedRuns(dir, { runIds: ['r-2'] });
  fs.writeFileSync(path.join(dir, 'r-1.json'), JSON.stringify({
    version: 1, runId: 'r-1', sessionId: 's1', logFile: sharedLog, outFile: '', cwd: '/repo', status: 'ok',
    startedAt: '2026-12-01T00:01:00Z', finishedAt: '2026-12-01T00:01:09Z',
  }));
  assert.equal(getRunDetail(dir, 'r-1').truncatedReason, 'superseded');
  assert.deepEqual(getRunDetail(dir, 'r-1').stream, []);
});

test('R2 P1-02: unclosed stdout fence cannot borrow a later codex reply code fence or swallow terminal reply', () => {
  const withReplyFence = [
    'exec',
    '/bin/zsh -lc "head -n 2 README.md" in /repo',
    ' succeeded in 1ms:',
    '```sh',
    'echo hello',
    'exec',
    '/bin/zsh -lc "pwd" in /repo',
    ' succeeded in 1ms:',
    '/repo',
    'codex',
    'Here is the result',
    '```txt',
    '/repo',
    '```',
    'tokens used',
    '42',
  ].join('\n');
  const items1 = parseStream({ runId: 'r', logGen: 'g', exists: true, headBuf: Buffer.from(withReplyFence) }, { runId: 'r', isFinished: true }).items;
  assert.deepEqual(items1.map((i) => i.kind), ['exec', 'exec', 'message']);
  assert.equal(items1[1].output, '/repo');
  assert.ok(items1[2].text.includes('Here is the result'));

  const directTerminal = [
    'exec',
    '/bin/zsh -lc "head -n 2 README.md" in /repo',
    ' succeeded in 1ms:',
    '```sh',
    'echo hello',
    'codex',
    'All finished cleanly.',
    'tokens used',
    '12',
  ].join('\n');
  const items2 = parseStream({ runId: 'r', logGen: 'g', exists: true, headBuf: Buffer.from(directTerminal) }, { runId: 'r', isFinished: true }).items;
  assert.deepEqual(items2.map((i) => i.kind), ['exec', 'message']);
  assert.equal(items2[1].text, 'All finished cleanly.');
});

test('R2 P1-03: sliding window demotes tentative attribution when an orphan result reveals pre-window concurrency', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-r2-slide-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const logFile = path.join(dir, 'log');
  const body = [
    'user', 'task',
    'exec', 'command_a',
    'exec', 'command_b',
    ' succeeded in 1ms:', 'A',
    'exec', 'command_c --verbose',
    ' exited 42 in 2ms:', 'B',
    ' succeeded in 3ms:', 'C',
    '',
  ].join('\n');
  fs.writeFileSync(logFile, body);
  // Cut tail right before command_c so A and B are evicted outside the window.
  const cutOffset = Buffer.from(body).indexOf('exec\ncommand_c');
  const tailBytes = Buffer.byteLength(body) - cutOffset + 1;
  const rr = readStreamLog(logFile, { headBytes: 16, tailBytes });
  assert.equal(rr.truncated, true);
  const items = parseStream(rr, { runId: 'r', isFinished: true }).items;
  const cmdC = items.find((i) => i.kind === 'exec' && i.command.includes('command_c'));
  assert.equal(cmdC.status, 'unknown');
  assert.equal(cmdC.output, '');
  const unattr = items.filter((i) => i.unattributed);
  assert.deepEqual(unattr.map((i) => [i.status, i.output]), [['exit 42', 'B'], ['ok', 'C']]);
});

test('R2 P2-02: seenIds eviction never drops fixed prompt/gap items still present in the active window', () => {
  const ss = createStreamState();
  resetStreamState(ss, 'r-600', { initialAnchor: 'bottom', status: 'running' });
  const makeIds = (start) => ['prompt:0', 'gap:0', ...Array.from({ length: 198 }, (_, i) => `m:${start + i}`)];
  noteStreamProgress(ss, makeIds(1), { isLive: true, hasSelection: false });
  ss.scrollMode = 'reading';
  for (let step = 2; step <= 450; step += 1) {
    const added = noteStreamProgress(ss, makeIds(step), { isLive: true, hasSelection: false });
    assert.equal(added, 1, `step ${step} should count exactly 1 new item`);
  }
  assert.equal(ss.unreadCount, 449);
});

test('run_state.sh sanitize_single_line truncates multibyte Chinese without broken UTF-8 characters', () => {
  const out = execFileSync('bash', [
    '-c',
    'source skills/codex-worker/scripts/run_state.sh && sanitize_single_line "请你作为世界一流软件工程组织的首席架构师与资深产品体验工程师，对 Luonna PC 端的消息流与伙伴协作体验进行一次严格的只读体检规划" 32',
  ], { encoding: 'utf8' });
  assert.ok(!out.includes('\uFFFD'), `must not contain replacement char: ${out}`);
  assert.ok(out.endsWith('…'));
  assert.ok(Array.from(out).length <= 32);
});

test('final P1-01 & P1-02: partial batch unlink failure keeps survivor blocked and outHash blocks overwritten reports', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-p1-clear-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const outFile = path.join(dir, 'shared.out');
  const logA = path.join(dir, 'a.log');
  const logB = path.join(dir, 'b.log');
  fs.writeFileSync(logA, 'codex\nA\n');
  fs.writeFileSync(logB, 'codex\nB\n');
  fs.writeFileSync(outFile, 'A report');
  const hashA = createHash('sha256').update('A report').digest('hex').slice(0, 16);
  const hashB = createHash('sha256').update('B report').digest('hex').slice(0, 16);

  // Out-of-order finishedAt where B finished later in metadata, but A actually wrote outFile last.
  fs.writeFileSync(path.join(dir, 'run-a.json'), JSON.stringify({
    version: 1, runId: 'run-a', logFile: logA, outFile, outHash: hashA, cwd: '/repo', status: 'ok',
    startedAt: '2026-12-01T00:00:01Z', finishedAt: '2026-12-01T00:00:04Z',
  }));
  fs.writeFileSync(path.join(dir, 'run-b.json'), JSON.stringify({
    version: 1, runId: 'run-b', logFile: logB, outFile, outHash: hashB, cwd: '/repo', status: 'ok',
    startedAt: '2026-12-01T00:00:02Z', finishedAt: '2026-12-01T00:00:05Z',
  }));
  // B's outHash does not match current file bytes -> never returns A's report!
  assert.equal(getRunDetail(dir, 'run-b').report, '');

  // Simulate partial batch clear: A (finished 04) > B (finished 03), both targeted, B unlink fails with EIO.
  fs.writeFileSync(path.join(dir, 'run-b.json'), JSON.stringify({
    version: 1, runId: 'run-b', logFile: logB, outFile, cwd: '/repo', status: 'ok',
    startedAt: '2026-12-01T00:00:02Z', finishedAt: '2026-12-01T00:00:03Z',
  }));
  const origUnlink = fs.unlinkSync;
  t.after(() => { fs.unlinkSync = origUnlink; });
  fs.unlinkSync = (p) => {
    if (String(p).endsWith('run-b.json')) {
      const err = new Error('simulated EIO');
      err.code = 'EIO';
      throw err;
    }
    return origUnlink(p);
  };
  assert.throws(() => clearFinishedRuns(dir, { runIds: ['run-a', 'run-b'] }), /simulated EIO/);
  fs.unlinkSync = origUnlink;
  // A was deleted, B survived -> B must STILL be superseded and cannot read A's report!
  assert.equal(getRunDetail(dir, 'run-b').truncatedReason, 'superseded');
  assert.equal(getRunDetail(dir, 'run-b').report, '');
});

test('final P1-03 & P2-02: bare reply fences, code-starting terminal reply, 4-backtick nesting, and linear scaling', () => {
  // 1. Unclosed stdout fence + terminal reply starting directly with ```txt
  const replyStartsWithCode = [
    'exec', '/bin/zsh -lc "head -n 2 README.md" in /repo', ' succeeded in 1ms:',
    '```sh', 'echo hello',
    'codex', '```txt', 'ok', '```', 'tokens used', '8',
  ].join('\n');
  const r1 = parseStream({ runId: 'r', logGen: 'g', exists: true, headBuf: Buffer.from(replyStartsWithCode) }, { runId: 'r', isFinished: true }).items;
  assert.deepEqual(r1.map((i) => i.kind), ['exec', 'message']);
  assert.ok(r1[1].text.includes('```txt'));

  // 2. Unclosed stdout fence + real exec + reply with bare (untagged) code fence
  const bareReplyFence = [
    'exec', '/bin/zsh -lc "head -n 2 README.md" in /repo', ' succeeded in 1ms:',
    '```sh', 'echo hello',
    'exec', '/bin/zsh -lc "pwd" in /repo', ' succeeded in 1ms:', '/repo',
    'codex', 'Here is output:', '```', '/repo', '```', 'tokens used', '42',
  ].join('\n');
  const r2 = parseStream({ runId: 'r', logGen: 'g', exists: true, headBuf: Buffer.from(bareReplyFence) }, { runId: 'r', isFinished: true }).items;
  assert.deepEqual(r2.map((i) => i.kind), ['exec', 'exec', 'message']);
  assert.equal(r2[1].output, '/repo');

  // 3. Legal 4-backtick closed example nesting 3-backtick language block
  const fourTick = [
    'exec', '/bin/zsh -lc "cat doc.md" in /repo', ' succeeded in 1ms:',
    '````md', 'codex', '```js', 'console.log(1)', '```', '````',
    'codex', 'Real reply', 'tokens used', '10',
  ].join('\n');
  const r3 = parseStream({ runId: 'r', logGen: 'g', exists: true, headBuf: Buffer.from(fourTick) }, { runId: 'r', isFinished: true }).items;
  assert.deepEqual(r3.map((i) => i.kind), ['exec', 'message']);
  assert.equal(r3[1].text, 'Real reply');

  // 4. Linear performance with 1,600 repeated codex lines inside a closed fence
  const bigClosed = 'exec\ncat big.md\n succeeded in 1ms:\n```md\n' + 'codex\nexample\n'.repeat(1600) + '```\ncodex\nDone\n';
  const t0 = performance.now();
  const r4 = parseStream({ runId: 'r', logGen: 'g', exists: true, headBuf: Buffer.from(bigClosed) }, { runId: 'r', isFinished: true }).items;
  assert.deepEqual(r4.map((i) => i.kind), ['exec', 'message']);
  assert.ok(performance.now() - t0 < 200, 'fence parsing must stay linear (O(N))');
});

test('final P1-04: normal concurrency inside truncated tail does not demote earlier or later sequential commands', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-p1-conc-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const logFile = path.join(dir, 'log');
  const tailSeq = [
    'exec', 'echo x', ' succeeded in 1ms:', 'X',
    'exec', 'echo a', 'exec', 'echo b', ' succeeded in 1ms:', 'A', ' succeeded in 2ms:', 'B',
    'exec', 'echo d', ' succeeded in 3ms:', 'D', '',
  ].join('\n');
  const body = 'user\ntask\n' + 'pad\n'.repeat(20) + tailSeq;
  fs.writeFileSync(logFile, body);
  const rr = readStreamLog(logFile, { headBytes: 16, tailBytes: Buffer.byteLength(tailSeq) + 4 });
  assert.equal(rr.truncated, true);
  const items = parseStream(rr, { runId: 'r', isFinished: true }).items;
  const byCmd = new Map(items.filter((i) => i.command).map((i) => [i.command, i]));
  assert.equal(byCmd.get('echo x').status, 'ok');
  assert.equal(byCmd.get('echo x').output, 'X');
  assert.equal(byCmd.get('echo a').status, 'unknown');
  assert.equal(byCmd.get('echo b').status, 'unknown');
  assert.equal(byCmd.get('echo d').status, 'ok');
  assert.equal(byCmd.get('echo d').output, 'D');
});

test('R2 follow-up: reply code block exec example, listRuns skips outFile with outHash, and shasum failure is non-fatal', (t) => {
  // 1. Terminal reply code block containing "succeeded in 1ms:" stays a message
  const replyWithResult = [
    'exec', '/bin/zsh -lc "head -n 2 README.md" in /repo', ' succeeded in 1ms:',
    '```sh', 'echo hello',
    'codex', '```txt', ' succeeded in 1ms:', 'ok', '```', 'tokens used', '8',
  ].join('\n');
  const items = parseStream({ runId: 'r', logGen: 'g', exists: true, headBuf: Buffer.from(replyWithResult) }, { runId: 'r', isFinished: true }).items;
  assert.deepEqual(items.map((i) => i.kind), ['exec', 'message']);
  assert.ok(items[1].text.includes('succeeded in 1ms:'));

  // 2. listRuns does not open outFile even when outHash is present; invalid outHash fails closed
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-r2-list-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const logFile = path.join(dir, 'run.log');
  const outFile = path.join(dir, 'run.out');
  fs.writeFileSync(logFile, 'codex\nhello\n');
  fs.writeFileSync(outFile, 'real report');
  fs.writeFileSync(path.join(dir, 'r1.json'), JSON.stringify({
    version: 1, runId: 'r1', logFile, outFile, outHash: '0000000000000000',
    cwd: '/repo', status: 'ok', startedAt: '2026-12-01T00:00:01Z', finishedAt: '2026-12-01T00:00:02Z',
  }));
  const opened = [];
  const origOpen = fs.openSync;
  t.after(() => { fs.openSync = origOpen; });
  fs.openSync = (p, ...rest) => {
    opened.push(String(p));
    return origOpen(p, ...rest);
  };
  listRuns(dir, { env: {} });
  assert.ok(!opened.includes(outFile), 'listRuns must never open outFile');
  assert.equal(getRunDetail(dir, 'r1').report, '');
  fs.openSync = origOpen;

  // 3. hash_file_sha256_short failure under set -euo pipefail must not abort deliver_report
  const res = execFileSync('bash', [
    '-c',
    `set -euo pipefail; source skills/codex-worker/scripts/run_state.sh; shasum() { return 1; }; sha256sum() { return 1; }; openssl() { return 1; }; EXIT_CODE=0; OUT_USER_SET=0; OUT_FILE="${outFile}"; deliver_report; printf 'ok:%s' "$OUT_HASH"`,
  ], { encoding: 'utf8' });
  assert.equal(res, 'ok:');
});

test('P1-01: Markdown diff context fence and unclosed prompt fence never swallow subsequent stream', () => {
  const mdDiff = [
    'file update',
    'M README.md',
    'diff --git a/README.md b/README.md',
    '@@ -1,4 +1,4 @@',
    ' ```bash',
    '-npm test',
    '+npm run test',
    'codex',
    'Updated README.md',
    'tokens used',
    '5,000',
  ].join('\n');
  const r1 = parseStream({ runId: 'r', logGen: 'g', exists: true, headBuf: Buffer.from(mdDiff) }, { runId: 'r', cwd: '/repo', isFinished: true }).items;
  assert.deepEqual(r1.map((i) => i.kind), ['file', 'message']);
  assert.equal(r1[1].text, 'Updated README.md');

  const unclosedPrompt = [
    'user',
    'Check this snippet:',
    '```ts',
    'const x = 1;',
    'codex',
    'Starting check now.',
    'exec',
    '/bin/zsh -lc "pwd" in /repo',
    ' succeeded in 2ms:',
    '/repo',
  ].join('\n');
  const r2 = parseStream({ runId: 'r', logGen: 'g', exists: true, headBuf: Buffer.from(unclosedPrompt) }, { runId: 'r', cwd: '/repo', isFinished: true }).items;
  assert.deepEqual(r2.map((i) => i.kind), ['prompt', 'message', 'exec']);
  assert.equal(r2[1].text, 'Starting check now.');
  assert.equal(r2[2].output, '/repo');
});

test('buildQuotaBannerHtml resolves run project scope safely without coupling to sidebar roleScope', () => {
  const dict = { ...ROLE_PREFS_STRINGS.zh, roleGlobal: '全局' };
  const opts = (roleData, roleSaving = false) => ({ roleData, roleSaving, dict, escapeHtml });

  // Choice subtitles surface quota positioning directly in role selector (P2-02).
  assert.match(getRoleMeta('supervisor', dict).choiceSub, /省 AGY 额度/);
  assert.match(getRoleMeta('codex-lead', dict).choiceSub, /省 Codex 额度/);

  // Non-quota or non-failed runs show no banner.
  assert.equal(
    buildQuotaBannerHtml({ status: 'failed', failureReason: '', projectPath: '/repo-a' }, opts({ status: 'ok', global: 'standard', projects: {} })),
    '',
  );
  assert.equal(
    buildQuotaBannerHtml({ status: 'ok', failureReason: 'quota', projectPath: '/repo-a' }, opts({ status: 'ok', global: 'standard', projects: {} })),
    '',
  );

  // Repo A has supervisor override while global is solo: banner must target repo A, not claim already solo.
  const repoAOverride = {
    status: 'ok',
    global: 'solo',
    projects: { '/repo-a': 'supervisor', '/repo-b': 'standard' },
    knownProjects: [
      { path: '/repo-a', label: 'repo-a', role: 'supervisor', persistedProfile: 'supervisor', effectiveProfile: 'supervisor' },
      { path: '/repo-b', label: 'repo-b', role: 'standard', persistedProfile: 'standard', effectiveProfile: 'standard' },
    ],
  };
  const htmlA = buildQuotaBannerHtml(
    { status: 'failed', failureReason: 'quota', projectPath: '/repo-a', projectName: 'repo-a' },
    opts(repoAOverride),
  );
  assert.match(htmlA, /id="btn-quota-switch-solo"/);
  assert.match(htmlA, /data-quota-solo-scope="\/repo-a"/);
  assert.match(htmlA, /将「repo-a」切至 AGY Solo/);

  // Repo A already solo while global is standard: must show already-solo for repo A and never offer a global switch.
  const repoASolo = {
    status: 'ok',
    global: 'standard',
    projects: { '/repo-a': 'solo' },
    knownProjects: [
      { path: '/repo-a', label: 'repo-a', role: 'solo', persistedProfile: 'solo', effectiveProfile: 'solo' },
    ],
  };
  const htmlASolo = buildQuotaBannerHtml(
    { status: 'failed', failureReason: 'quota', projectPath: '/repo-a', projectName: 'repo-a' },
    opts(repoASolo),
  );
  assert.doesNotMatch(htmlASolo, /btn-quota-switch-solo/);
  assert.match(htmlASolo, /「repo-a」已处于 AGY Solo/);

  // Nested subdirectory stays bound to the active parent override regardless of knownProjects eviction.
  const nestedDetail = {
    status: 'failed',
    failureReason: 'quota',
    projectPath: '/repo-a/packages/web',
    projectName: 'web',
  };
  const withSubInKnown = {
    ...repoAOverride,
    knownProjects: [
      ...repoAOverride.knownProjects,
      { path: '/repo-a/packages/web', label: 'web', role: '', persistedProfile: 'supervisor', effectiveProfile: 'supervisor' },
    ],
  };
  const htmlSubInKnown = buildQuotaBannerHtml(nestedDetail, opts(withSubInKnown));
  const htmlSubEvicted = buildQuotaBannerHtml(nestedDetail, opts(repoAOverride));
  assert.equal(htmlSubInKnown, htmlSubEvicted);
  assert.match(htmlSubInKnown, /data-quota-solo-scope="\/repo-a"/);
  assert.match(htmlSubInKnown, /将「repo-a」切至 AGY Solo/);
  const subTarget = resolveQuotaBannerTarget(nestedDetail, withSubInKnown, dict);
  assert.equal(subTarget.scope, '/repo-a');
  assert.equal(subTarget.label, 'repo-a');
  assert.equal(subTarget.canSwitchSolo, true);

  // Unknown project path when project overrides exist asks user to pick scope via role sheet instead of guessing global.
  const htmlAmbiguous = buildQuotaBannerHtml(
    { status: 'failed', failureReason: 'quota', cwd: '(session default)' },
    opts(repoAOverride),
  );
  assert.doesNotMatch(htmlAmbiguous, /btn-quota-switch-solo/);
  assert.match(htmlAmbiguous, /id="btn-role-menu"/);
  assert.match(htmlAmbiguous, /选择角色范围/);

  // Unknown project path with no project overrides offers explicit global switch.
  const htmlGlobal = buildQuotaBannerHtml(
    { status: 'failed', failureReason: 'quota', cwd: '' },
    opts({ status: 'ok', global: 'standard', projects: {} }),
  );
  assert.match(htmlGlobal, /data-quota-solo-scope="__global__"/);
  assert.match(htmlGlobal, /将全局切至 AGY Solo/);

  // Environment override disables switch button.
  const htmlEnv = buildQuotaBannerHtml(
    { status: 'failed', failureReason: 'quota', projectPath: '/repo-a', projectName: 'repo-a' },
    opts({ status: 'ok', global: 'standard', envOverride: 'standard', projects: {} }),
  );
  assert.doesNotMatch(htmlEnv, /btn-quota-switch-solo/);
  assert.doesNotMatch(htmlEnv, /已处于 AGY Solo/);
});
