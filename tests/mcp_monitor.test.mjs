import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { detectFailureReason, parseCodexLog, readBoundedFile, stripShellWrapper } from '../mcp/log-parser.mjs';
import {
  clearFinishedRuns,
  getPresetsSnapshot,
  getRoleSnapshot,
  getRunDetail,
  inspectRunWrapperProcess,
  isWrapperInvocationCommand,
  listRuns,
  readRoles,
  readUiPrefs,
  writeUiPrefs,
  resolveStateDir,
  setRoleOnDisk,
  snapshotProcesses,
  swapRoleOnDisk,
  clearProjectRoleOnDisk,
  swapRoleProfile,
  resetGlobalPresetsOnDisk,
  stopRun,
  upsertProjectPresetOnDisk,
  writePresets,
} from '../mcp/store.mjs';
import { handleRequest } from '../mcp/server.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'acw-mcp-test-'));
}

test('stripShellWrapper unwraps shell -lc commands cleanly', () => {
  assert.equal(
    stripShellWrapper("/bin/zsh -lc 'npm test && git status' in /tmp/demo"),
    'npm test && git status',
  );
  assert.equal(
    stripShellWrapper('/usr/bin/bash -c "rg -n TODO src" in /tmp/demo'),
    'rg -n TODO src',
  );
  assert.equal(
    stripShellWrapper('/bin/zsh -lc "node -e \'import fs from \\"node:fs\\"\'" in /tmp/demo'),
    'node -e \'import fs from "node:fs"\'',
  );
  assert.equal(stripShellWrapper('pytest -q'), 'pytest -q');
});

test('parseCodexLog extracts header, exec timeline, touched files, and tokens while filtering noise', () => {
  const sampleLog = [
    '2026-12-02T11:25:09.498194Z ERROR codex_models_manager::manager: request timed out',
    '2026-12-02T11:25:09.757410Z ERROR rmcp::transport::worker: channel closed',
    'OpenAI Codex v0.172.0',
    '--------',
    'workdir: /workspace/demo-app',
    'model: gpt-6.2-sol',
    'provider: openai',
    'sandbox: workspace-write',
    'reasoning effort: high',
    'session id: 11111111-2222-3333-4444-555555555555',
    '--------',
    'thinking',
    'Checking existing test coverage before editing',
    'exec',
    "/bin/zsh -lc 'npm test' in /workspace/demo-app",
    ' succeeded in 420ms:',
    'hook: PostToolUse',
    'hook: PostToolUse Completed',
    'file update',
    'M /workspace/demo-app/src/server.mjs',
    'A src/helper.mjs',
    'patch: completed',
    'src/extra.mjs',
    'codex',
    'All checks passed and changes are minimal.',
    'tokens used',
    '14,820',
  ].join('\n');

  const parsed = parseCodexLog({ head: sampleLog, tail: sampleLog }, { cwd: '/workspace/demo-app' });
  assert.equal(parsed.header.workdir, '/workspace/demo-app');
  assert.equal(parsed.header.model, 'gpt-6.2-sol');
  assert.equal(parsed.header.effort, 'high');
  assert.equal(parsed.header.sessionId, '11111111-2222-3333-4444-555555555555');
  assert.equal(parsed.commandCount, 1);
  assert.equal(parsed.tokensUsed, 14820);
  assert.equal(parsed.editedFiles.length, 3);
  assert.equal(parsed.editedFiles[0].path, '/workspace/demo-app/src/server.mjs');
  assert.equal(parsed.editedFiles[1].path, '/workspace/demo-app/src/helper.mjs');
  assert.equal(parsed.editedFiles[2].path, '/workspace/demo-app/src/extra.mjs');
  assert.equal(parsed.editedFiles[2].status, '');
  assert.equal(parsed.events[0].kind, 'exec');
  assert.equal(parsed.events[0].summary, 'npm test');
  assert.equal(parsed.events[0].status, 'ok');
  assert.equal(parsed.events[0].duration, '420ms');
  assert.ok(!parsed.tailLines.some((line) => line.includes('PostToolUse')));
  assert.ok(!parsed.tailLines.some((line) => line.includes('codex_models_manager')));
});

test('the wrapper and monitor attribute only the terminal Codex diagnostic', (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const log = path.join(dir, 'codex.log');
  function check(text, expected) {
    const { tailLines } = parseCodexLog({ tail: text });
    assert.equal(detectFailureReason(tailLines), expected, text);
    fs.writeFileSync(log, text);
    const reason = execFileSync('bash', ['-eu', '-c', [
      'source skills/codex-worker/scripts/run_state.sh',
      'LOG_FILE="$1"',
      'if log_has_quota_error; then printf quota; fi',
    ].join('\n'), 'bash', log], { cwd: REPO_ROOT, encoding: 'utf8' });
    assert.equal(reason, expected, text);
  }
  for (const line of [
    '{"error":{"type":"usage_limit_reached"}}', '{"message":"Rate limit exceeded."}',
    'insufficient_quota', 'RATE_LIMIT_EXCEEDED',
    'You exceeded your current quota.', "You've hit your usage limit", 'You reached your usage limit',
    'Your usage limit has been reached', 'Billing hard limit reached', '429 Too Many Requests',
    'HTTP 429 (Too Many Requests)', 'Request failed with status code 429', 'status: 429',
    'Rate limit reached for model on tokens per min (TPM)', 'API error: {"code":"insufficient_quota"}',
    'ERROR: Rate limit exceeded. Please retry later.', 'ERROR: request failed with status 429',
    'Error: unexpected status 429', 'user\nHTTP 401\nOpenAI error: HTTP 429',
    'exec\npwd\nCodex error: request failed\n{"error":{"code":"insufficient_quota"}}',
    'Fatal: request failed\n{\n  "error": {\n    "type": "usage_limit_reached"\n  }\n}',
    '{\n  "error": {\n    "type": "usage_limit_reached"\n  }\n}',
    'ERROR: request failed\n  Rate limit exceeded. Please retry later.',
    'API error:\nRate limit exceeded. Please retry later.',
    'ERROR: HTTP 429\n{"message":"Please retry later."}',
    'ERROR: HTTP 429\n' + '[hook-noise] retry\n'.repeat(90),
    'exec\n' + 'output\n'.repeat(90) + 'ERROR: request failed with status 429',
    'ERROR: 401 Unauthorized\nERROR: HTTP 429\n[mcp-noise] error\n\n[hook-noise] error',
    "You've hit your usage limit\none\ntwo\n+ diff\nthree\nfour",
  ]) {
    check(line, 'quota');
  }
  for (const text of [
    'user\nHTTP 429 usage_limit_reached\nERROR: 401 Unauthorized',
    'user\nHTTP 429 usage_limit_reached',
    'exec\ncat fixture.json\n succeeded in 1ms:\n{"error":{"code":"insufficient_quota"}}\nconnection lost',
    'ERROR: MCP server demo returned HTTP 429\nERROR: 401 Unauthorized',
    'ERROR: MCP tool demo returned HTTP 429', 'MCP server demo: HTTP 429',
    'ERROR: MCP server demo failed\nstatus: 429',
    'ERROR: MCP server demo failed\n{"error":{"code":"insufficient_quota"}}',
    'exec\n' + 'output\n'.repeat(65) + '{"error":{"code":"insufficient_quota"}}\nconnection lost',
    'user\n' + 'prompt\n'.repeat(90) + 'HTTP 429\nconnection lost',
    'file update\nM test.js\nHTTP 429', 'diff --git a/x b/x\n usage_limit_reached',
    'ERROR: HTTP 429\nError: 401 Unauthorized', 'ERROR: HTTP 429\n{"error":{"code":"unauthorized"}}',
    'exec\npwd\nERROR: HTTP 429\n{"error":{"code":"unauthorized"}}',
    'noise\n'.repeat(58) + 'ERROR: HTTP 429\n{"error":{"code":"unauthorized"}}',
    '{"message":"HTTP 429"}\n{"message":"401 Unauthorized"}',
    'ERROR: 401 Unauthorized\nHTTP 429 from unrelated output',
    '[mcp-noise] HTTP 429\n[hook-noise] HTTP 429\ncodex_models_manager::cache: HTTP 429\nrmcp::http: HTTP 429',
    'HTTP 429\none\ntwo\nthree\nfour\nfive',
  ]) {
    check(text, '');
  }
  for (const marker of ['exec', 'thinking', 'codex', 'tokens used']) {
    check('ERROR: HTTP 429\n' + marker + '\nconnection lost', '');
  }
  for (const line of [
    ' + HTTP 429', '+ERROR: unexpected status 429 Too Many Requests', '- error: usage_limit_reached',
    '- usage_limit_reached', 'const msg = "Rate limit reached";',
    'assert.equal(error.code, "insufficient_quota")', '// status: 429', 'HTTP 4290',
    'test_rate_limit_exceeded', 'AssertionError: expected status 429', 'quota check failed',
    "rg 'usage_limit_reached'", "'HTTP 429'", 'response: { status: 429 }',
  ]) {
    check(line, '');
  }
});

test('store prefers recorded failure reasons and checks old logs only for failed runs', (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const quotaLog = 'ERROR: unexpected status 429 Too Many Requests';
  const cases = [
    ['recorded', 'failed', 'quota', '', 'quota'],
    ['other', 'failed', ' network ', quotaLog, 'network'],
    ['legacy', 'failed', undefined, quotaLog, 'quota'],
    ['empty', 'failed', '', 'ERROR: usage_limit_reached', ''],
    ['whitespace', 'failed', '  ', quotaLog, ''],
    ['malformed', 'failed', null, quotaLog, ''],
    ['mixed', 'failed', undefined, quotaLog + '\nERROR: 401 Unauthorized', ''],
    ['ordinary', 'failed', undefined, '+ HTTP 429\n- usage_limit_reached\nTests failed', ''],
    ['ok', 'ok', undefined, quotaLog, ''],
    ['interrupted', 'interrupted', 'quota', quotaLog, ''],
    ['running', 'running', 'quota', quotaLog, ''],
  ];
  for (const [runId, status, failureReason, log] of cases) {
    const logFile = log && path.join(dir, runId + '.log');
    if (log) fs.writeFileSync(logFile, log);
    fs.writeFileSync(path.join(dir, runId + '.json'), JSON.stringify({
      version: 1, runId, status, failureReason, logFile, exitCode: status === 'failed' ? 17 : null,
    }));
  }
  const { runs } = listRuns(dir);
  for (const [id, status, , , expected] of cases) {
    const summary = runs.find(run => run.runId === id);
    assert.equal(summary.failureReason, expected, id);
    assert.equal(getRunDetail(dir, id).failureReason, expected, id);
    if (status === 'failed') {
      assert.equal(summary.currentActivity, expected === 'quota' ? 'Quota / rate limit reached' : 'Failed (exit 17)', id);
    }
  }
});

test('readBoundedFile slices large files without loading entire payload', () => {
  const dir = makeTempDir();
  try {
    const file = path.join(dir, 'big.log');
    const head = 'model: gpt-6.2-sol\nsession id: abc\n';
    const middle = 'x'.repeat(200 * 1024);
    const tail = '\ntokens used\n9,999\n';
    fs.writeFileSync(file, head + middle + tail, 'utf8');

    const res = readBoundedFile(file, { headBytes: 1024, tailBytes: 2048 });
    assert.equal(res.exists, true);
    assert.equal(res.truncated, true);
    assert.ok(res.head.includes('model: gpt-6.2-sol'));
    assert.ok(res.tail.includes('9,999'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('store sorts running first, flags stale pids, blocks traversal, and clears only finished runs', () => {
  const dir = makeTempDir();
  try {
    const log1 = path.join(dir, 'run1.log');
    const out1 = path.join(dir, 'run1.out');
    fs.writeFileSync(log1, 'model: gpt-6.2-sol\nexec\n/bin/zsh -lc "npm test" in /tmp\n', 'utf8');
    fs.writeFileSync(out1, 'Final report body', 'utf8');

    // Active run using current live PID
    fs.writeFileSync(
      path.join(dir, 'run-live.json'),
      JSON.stringify({
        version: 1,
        runId: 'run-live',
        label: 'Live worker',
        conversationId: 'conv-12345678',
        conversationTitle: 'Billing API Refactor',
        mode: 'exec',
        model: 'gpt-6.2-sol',
        cwd: '/tmp/proj-a',
        wrapperPid: process.pid,
        logFile: log1,
        outFile: out1,
        status: 'running',
        startedAt: '2026-12-02T10:00:00Z',
      }),
    );

    // Stale run with dead PID
    fs.writeFileSync(
      path.join(dir, 'run-stale.json'),
      JSON.stringify({
        version: 1,
        runId: 'run-stale',
        label: 'Crashed worker',
        mode: 'review',
        model: 'gpt-6.2-astra',
        cwd: '/tmp/proj-b',
        wrapperPid: 99999999,
        logFile: '',
        outFile: '',
        status: 'running',
        startedAt: '2026-12-02T11:00:00Z',
      }),
    );

    // Completed run
    fs.writeFileSync(
      path.join(dir, 'run-done.json'),
      JSON.stringify({
        version: 1,
        runId: 'run-done',
        label: 'Finished worker',
        mode: 'exec',
        model: 'gpt-6.2-sol',
        cwd: '/tmp/proj-a',
        wrapperPid: 123,
        logFile: log1,
        outFile: out1,
        status: 'ok',
        exitCode: 0,
        tokensUsed: 4200,
        startedAt: '2026-12-02T12:00:00Z',
        finishedAt: '2026-12-02T12:01:05Z',
      }),
    );

    const verifyLive = (pid) => pid === process.pid;
    const listed = listRuns(dir, {
      nowMs: Date.parse('2026-12-02T12:05:00Z'),
      verifyProcess: verifyLive,
    });
    assert.equal(listed.counts.total, 3);
    assert.equal(listed.counts.running, 1);
    assert.equal(listed.counts.ok, 1);
    assert.equal(listed.counts.other, 1);
    assert.equal(listed.runs[0].runId, 'run-live');
    assert.equal(listed.runs[0].groupKind, 'conversation');
    assert.equal(listed.runs[0].groupTitle, 'Billing API Refactor');
    assert.equal(listed.runs[1].runId, 'run-done');
    assert.equal(listed.runs[1].groupKind, 'project');
    assert.equal(listed.runs[1].groupTitle, 'proj-a');
    assert.equal(listed.runs[2].runId, 'run-stale');
    assert.equal(listed.runs[2].status, 'stale');

    // Path traversal must be rejected
    assert.equal(getRunDetail(dir, '../escape'), null);
    assert.equal(getRunDetail(dir, 'foo/bar'), null);

    const detail = getRunDetail(dir, 'run-done');
    assert.equal(detail.report, 'Final report body');

    // Older run sharing the same log/out path must not display newer run's report or log
    const olderDetail = getRunDetail(dir, 'run-live', { verifyProcess: verifyLive });
    assert.equal(olderDetail.report, '');
    assert.equal(olderDetail.commandCount, 0);

    // Unrelated JSON file in the same directory must never be deleted by clearFinishedRuns
    const unrelatedPath = path.join(dir, 'settings.json');
    fs.writeFileSync(unrelatedPath, JSON.stringify({ theme: 'dark' }), 'utf8');

    // Scoped clear removes only confirmed finished runIds and never deletes active or unconfirmed runs
    const scopedClear = clearFinishedRuns(dir, { runIds: ['run-done', 'run-live'], verifyProcess: verifyLive });
    assert.equal(scopedClear.removed, 1);
    assert.equal(scopedClear.kept, 2);
    assert.equal(fs.existsSync(path.join(dir, 'run-done.json')), false);
    assert.equal(fs.existsSync(path.join(dir, 'run-stale.json')), true);
    assert.equal(fs.existsSync(path.join(dir, 'run-live.json')), true);

    // Unscoped clear removes remaining finished/stale runs while keeping live run and log/out/unrelated files
    const cleared = clearFinishedRuns(dir, { verifyProcess: verifyLive });
    assert.equal(cleared.removed, 1);
    assert.equal(cleared.kept, 1);
    assert.equal(fs.existsSync(log1), true);
    assert.equal(fs.existsSync(out1), true);
    assert.equal(fs.existsSync(unrelatedPath), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('MCP server exposes SEP-1865 app metadata, app-only tools, and bundled HTML under 10 MiB', () => {
  const initRes = handleRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-06-18' },
  });
  assert.equal(initRes.result.protocolVersion, '2025-06-18');
  assert.ok(initRes.result.capabilities.tools);
  assert.ok(initRes.result.capabilities.resources);

  const unsupportedInitRes = handleRequest({
    jsonrpc: '2.0',
    id: 101,
    method: 'initialize',
    params: { protocolVersion: '2099-01-01' },
  });
  assert.equal(unsupportedInitRes.result.protocolVersion, '2025-11-25');

  const toolsRes = handleRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  const tools = toolsRes.result.tools;
  const openTool = tools.find((t) => t.name === 'open_codex_monitor');
  assert.ok(openTool);
  assert.equal(openTool._meta.ui.resourceUri, 'ui://codex-monitor/app.html');
  assert.deepEqual(openTool._meta['com.google.antigravity/ui'].entrypoints, [
    { type: 'aux_pane', title: 'Codex Monitor' },
    { type: 'global', title: 'Codex Monitor' },
  ]);

  const appOnlyTools = tools.filter((t) => t.name !== 'open_codex_monitor');
  assert.equal(appOnlyTools.length, 9);
  for (const t of appOnlyTools) {
    assert.deepEqual(t._meta.ui.visibility, ['app']);
  }

  const prefsDir = makeTempDir();
  try {
    const runsDir = path.join(prefsDir, 'runs');
    const setRes = handleRequest(
      {
        jsonrpc: '2.0',
        id: 21,
        method: 'tools/call',
        params: { name: 'codex_monitor_set_prefs', arguments: { locale: 'zh' } },
      },
      { CODEX_WORKER_STATE_DIR: runsDir },
    );
    assert.equal(setRes.result.structuredContent.prefs.locale, 'zh');

    const badRes = handleRequest(
      {
        jsonrpc: '2.0',
        id: 22,
        method: 'tools/call',
        params: { name: 'codex_monitor_set_prefs', arguments: { locale: 'fr' } },
      },
      { CODEX_WORKER_STATE_DIR: runsDir },
    );
    assert.equal(badRes.result.isError, true);

    const listRes = handleRequest(
      {
        jsonrpc: '2.0',
        id: 23,
        method: 'tools/call',
        params: { name: 'codex_monitor_list_runs', arguments: {} },
      },
      { CODEX_WORKER_STATE_DIR: runsDir },
    );
    assert.equal(listRes.result.structuredContent.prefs.locale, 'zh');
  } finally {
    fs.rmSync(prefsDir, { recursive: true, force: true });
  }

  const resRead = handleRequest({
    jsonrpc: '2.0',
    id: 3,
    method: 'resources/read',
    params: { uri: 'ui://codex-monitor/app.html' },
  });
  const content = resRead.result.contents[0];
  assert.equal(content.mimeType, 'text/html;profile=mcp-app');
  assert.ok(content.text.startsWith('<!doctype html>'));
  assert.ok(content.text.includes('Third-Party Notices for Bundled Dependencies'));
  assert.ok(!content.text.includes('<!-- INLINE_APP_SCRIPT -->'));
  const scriptMatch = content.text.match(/<script>([\s\S]*)<\/script>/);
  assert.ok(scriptMatch, 'bundled app.html must contain inline script');
  assert.doesNotThrow(() => new Function(scriptMatch[1]), 'bundled script must parse cleanly');
  assert.ok(Buffer.byteLength(content.text, 'utf8') < 10 * 1024 * 1024);
});

test('MCP server stdio process handles both NDJSON and Content-Length framing', async () => {
  const dir = makeTempDir();
  try {
    // 1. NDJSON framing
    const ndjsonRes = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [path.join(REPO_ROOT, 'mcp/server.mjs')], {
        env: { ...process.env, CODEX_WORKER_STATE_DIR: dir },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let out = '';
      child.stdout.on('data', (chunk) => {
        out += chunk.toString('utf8');
      });
      child.on('error', reject);
      child.on('close', () => resolve(out));
      child.stdin.write(
        `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })}\n` +
          `${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'open_codex_monitor', arguments: {} } })}\n`,
      );
      child.stdin.end();
    });
    const lines = ndjsonRes.trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(lines.length, 2);
    assert.equal(lines[1].result.structuredContent.counts.total, 0);

    // 2. Content-Length framing
    const lspRes = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [path.join(REPO_ROOT, 'mcp/server.mjs')], {
        env: { ...process.env, CODEX_WORKER_STATE_DIR: dir },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let out = '';
      child.stdout.on('data', (chunk) => {
        out += chunk.toString('utf8');
      });
      child.on('error', reject);
      child.on('close', () => resolve(out));
      const payload = JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'ping' });
      child.stdin.write(`Content-Length: ${Buffer.byteLength(payload, 'utf8')}\r\n\r\n${payload}`);
      child.stdin.end();
    });
    assert.ok(lspRes.startsWith('Content-Length: '));
    const body = JSON.parse(lspRes.split('\r\n\r\n')[1]);
    assert.equal(body.id, 9);
    assert.deepEqual(body.result, {});

    // 3. Launching via symlinked plugin root must still start stdio server
    const symlinkRoot = path.join(dir, 'linked-plugin');
    fs.symlinkSync(REPO_ROOT, symlinkRoot);
    const linkedRes = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [path.join(symlinkRoot, 'mcp/server.mjs')], {
        env: { ...process.env, CODEX_WORKER_STATE_DIR: dir },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let out = '';
      child.stdout.on('data', (chunk) => {
        out += chunk.toString('utf8');
      });
      child.on('error', reject);
      child.on('close', () => resolve(out));
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 11, method: 'ping' })}\n`);
      child.stdin.end();
    });
    const linkedBody = JSON.parse(linkedRes.trim());
    assert.equal(linkedBody.id, 11);
    assert.deepEqual(linkedBody.result, {});
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function roleFixture(t) {
  const root = fs.realpathSync(makeTempDir());
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const runs = path.join(root, 'runs');
  const env = { CODEX_WORKER_STATE_DIR: runs };
  const call = (name, args = {}) => handleRequest({
    id: 1, method: 'tools/call', params: { name, arguments: args },
  }, env).result;
  return { root, runs, env, call, set: (args) => call('codex_monitor_set_role', args) };
}

test('solo swaps to standard at the selected scope and clear restores inheritance', (t) => {
  const { root, runs, env, set } = roleFixture(t);
  const project = { scope: 'project', projectPath: root };
  const schema = handleRequest({ id: 1, method: 'tools/list' }).result.tools
    .find(tool => tool.name === 'codex_monitor_set_role').inputSchema;
  assert.deepEqual(schema.properties.profile.enum, ['standard', 'swapped', 'supervisor', 'codex-lead', 'solo']);
  assert.equal(set({ scope: 'global', profile: 'solo' }).structuredContent.role.globalSwapTarget, 'standard');
  const swapped = set({ ...project, swap: true, expectedRevision: 1 }).structuredContent.role;
  assert.deepEqual(swapped.effective, { profile: 'standard', source: 'project:' + root, projectPath: root });
  assert.deepEqual(readRoles(runs, env), { version: 1, revision: 2, global: 'solo', projects: { [root]: 'standard' } });
  const cleared = set({ ...project, clearProject: true, expectedRevision: 2 }).structuredContent.role;
  assert.deepEqual(cleared.effective, { profile: 'solo', source: 'global', projectPath: '' });
  assert.equal(set({ scope: 'global', swap: true }).structuredContent.role.global, 'standard');
});

test('role snapshot exposes canonical targetPath and UI role-prefs helper handles preview and error branches', async (t) => {
  const { root, runs, env, call } = roleFixture(t);
  const sub = path.join(root, 'nested', 'app');
  fs.mkdirSync(sub, { recursive: true });
  const link = path.join(root, 'app-link');
  fs.symlinkSync(sub, link);
  const realSub = fs.realpathSync.native(sub);
  assert.equal(call('codex_monitor_set_role', { scope: 'project', projectPath: `${link}/../app/.`, profile: 'solo' }).structuredContent.role.targetPath, realSub);
  const queried = call('codex_monitor_get_role', { cwd: `${link}/.` }).structuredContent;
  assert.equal(queried.targetPath, realSub);
  assert.equal(queried.targetPersisted.profile, 'solo');

  const uiRole = await import('../mcp/ui/role-prefs.mjs');
  const dict = {
    roleGlobal: 'Global', roleTitle: 'Collaboration', presetsScope: 'Scope',
    roleClearProject: 'Clear', roleNextTaskHint: 'Next', roleDisabledHint: 'Disabled',
    roleErrorHint: (m) => `Err: ${m}`, roleEnvBadge: (n) => n, roleEnvMenuNote: (n) => n,
    roleSwapTitle: (n) => `Swap ${n}`, roleStandardName: 'Standard', roleStandardAgy: 'FE',
    roleStandardCodex: 'BE', roleStandardDesc: 'desc', roleSwappedName: 'Swapped',
    roleSwappedAgy: 'BE', roleSwappedCodex: 'FE', roleSwappedDesc: 'desc',
    roleSupervisorName: 'Supervisor', roleSupervisorAgy: 'QA', roleSupervisorCodex: 'Full',
    roleSupervisorDesc: 'desc', roleCodexLeadName: 'Codex Lead', roleCodexLeadAgy: 'Full',
    roleCodexLeadCodex: 'Arch', roleCodexLeadDesc: 'desc',
    ...uiRole.ROLE_PREFS_STRINGS.en,
  };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const previewCtx = uiRole.resolveScopeRole(
    { status: 'ok', global: 'standard', projects: {}, knownProjects: [] },
    realSub,
    dict,
    { path: realSub, profile: 'solo', source: `project:${realSub}` },
  );
  assert.equal(previewCtx.persistedProfile, 'solo');
  assert.equal(previewCtx.swapTarget, 'standard');
  const errCard = uiRole.buildRoleCardHtml({
    ctx: { ...previewCtx, status: 'error', errorMessage: 'bad header' },
    dict, roleScope: '__global__', roleSaving: false, icon: () => '<svg/>', escapeHtml: esc,
  });
  assert.equal(errCard.unavailable, true);
  assert.match(errCard.html, /id="btn-role-menu"/);
  const errSheet = uiRole.buildRolesSheetHtml({
    ctx: { ...previewCtx, status: 'error', errorMessage: 'bad header' },
    dict, designDirector: 'codex', directorSaving: false, storageAvailable: true, roleSaving: false, icon: () => '<svg/>', escapeHtml: esc,
  });
  assert.match(errSheet, /data-pick-director="codex"/);
  assert.match(errSheet, /Solo blocks implicit Codex calls/);
});

test('UI preference defaults handle missing, legacy, malformed and invalid records independently', (t) => {
  const { root, runs } = roleFixture(t);
  const file = path.join(root, 'ui-prefs.json');
  const defaults = { locale: '', designDirector: 'auto' };
  assert.deepEqual(readUiPrefs(runs), defaults);
  assert.deepEqual(readUiPrefs(''), defaults);
  assert.deepEqual(writeUiPrefs('', { locale: 'zh' }), defaults);
  for (const raw of ['{', 'null', '[]', '{"locale":"fr","designDirector":false}']) {
    fs.writeFileSync(file, raw);
    assert.deepEqual(readUiPrefs(runs), defaults);
  }
  for (const raw of ['{"locale":"zh"}', '{"locale":"zh","designDirector":"unknown"}']) {
    fs.writeFileSync(file, raw);
    assert.deepEqual(readUiPrefs(runs), { locale: 'zh', designDirector: 'auto' });
  }
  assert.deepEqual(writeUiPrefs(runs, { designDirector: 'codex' }), { locale: 'zh', designDirector: 'codex' });
  assert.throws(() => writeUiPrefs(runs, { locale: 'en', designDirector: 1 }), /designDirector/);
  assert.deepEqual(readUiPrefs(runs), { locale: 'zh', designDirector: 'codex' });
});

test('set_prefs validates the whole patch, persists both fields and reports storage failures', (t) => {
  const { root, runs, env, call } = roleFixture(t);
  const name = 'codex_monitor_set_prefs';
  const save = patch => call(name, patch);
  const file = path.join(root, 'ui-prefs.json');
  const schema = handleRequest({ id: 1, method: 'tools/list' }).result.tools.find(tool => tool.name === name).inputSchema;
  assert.equal(schema.minProperties, 1);
  assert.equal(schema.additionalProperties, false);
  assert.equal(schema.required, undefined);
  assert.deepEqual(schema.properties.designDirector.enum, ['auto', 'codex', 'antigravity', 'subagent']);
  for (const designDirector of schema.properties.designDirector.enum) {
    assert.deepEqual(save({ designDirector }).structuredContent, { prefs: { locale: '', designDirector } });
    assert.equal(readUiPrefs(runs).designDirector, designDirector);
  }
  assert.deepEqual(save({ locale: 'zh' }).structuredContent.prefs, { locale: 'zh', designDirector: 'subagent' });
  const prefs = { locale: 'en', designDirector: 'antigravity' };
  assert.deepEqual(save(prefs).structuredContent, { prefs });
  assert.deepEqual(call('codex_monitor_list_runs').structuredContent.prefs, prefs);
  const before = fs.readFileSync(file);
  for (const patch of [{}, [], null, { unknown: true }, { locale: 'zh', other: 'x' },
    { locale: null }, { designDirector: ['codex'] }, { locale: 'zh', designDirector: 'other' },
    { locale: 'fr', designDirector: 'auto' }]) {
    assert.equal(save(patch).isError, true, JSON.stringify(patch));
    assert.deepEqual(fs.readFileSync(file), before);
  }
  env.CODEX_WORKER_STATE_DIR = 'off';
  for (const patch of [prefs, { designDirector: 'auto' }]) {
    const error = save(patch);
    assert.equal(error.isError, true);
    assert.match(error.content[0].text, /disabled/);
  }
  env.CODEX_WORKER_STATE_DIR = runs;
  fs.unlinkSync(file);
  fs.mkdirSync(file);
  assert.equal(save(prefs).isError, true);
  assert.deepEqual(fs.readdirSync(root), ['ui-prefs.json']);
});

test('role TSV supports symmetric swaps, nested projects, worktree fallback and clear', (t) => {
  const { root, runs, env, call, set } = roleFixture(t);
  const repo = path.join(root, '项目 A');
  const worktree = path.join(root, 'linked');
  execFileSync('git', ['init', '-q', repo]);
  const git = (...args) => execFileSync('git', ['-C', repo, ...args]);
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '--no-gpg-sign', '--allow-empty', '-m', 'base');
  git('worktree', 'add', '-q', '--detach', worktree);
  fs.mkdirSync(path.join(worktree, 'src'));
  const get = (cwd) => call('codex_monitor_get_role', { cwd }).structuredContent.effective;
  assert.equal(get(repo).source, 'default');
  assert.deepEqual(['standard', 'swapped', 'supervisor', 'codex-lead'].map(swapRoleProfile),
    ['swapped', 'standard', 'codex-lead', 'supervisor']);
  const saved = set({ scope: 'global', profile: 'supervisor', expectedRevision: 0 }).structuredContent;
  assert.equal(saved.conflict, false);
  assert.equal(saved.changed, true);
  const project = { scope: 'project', projectPath: repo + '/src/..' };
  set({ ...project, swap: true, expectedRevision: 1 });
  assert.equal(fs.readFileSync(path.join(root, 'roles.v1.tsv'), 'utf8'),
    `version\t1\nrevision\t2\nglobal\tsupervisor\nproject\t${repo}\tcodex-lead\n`);
  assert.deepEqual(get(worktree + '/src'), { profile: 'codex-lead', source: 'project:' + repo, projectPath: repo });
  set({ scope: 'project', projectPath: repo + '/src/', profile: 'swapped' });
  assert.equal(get(repo + '/src/lib').profile, 'swapped');
  assert.equal(get(repo + '/src2').profile, 'codex-lead');
  assert.equal(get(repo + '-2').source, 'global');
  assert.equal(getRoleSnapshot(runs, { cwd: repo }, { ...env, CODEX_WORKER_ROLE: 'standard' }).effective.source, 'env');
  fs.mkdirSync(runs);
  for (const [runId, cwd] of [['child', repo + '/src/lib'], ['linked', worktree + '/src'], ['other', root]]) {
    fs.writeFileSync(path.join(runs, runId + '.json'), JSON.stringify({ runId, cwd }));
  }
  env.CODEX_WORKER_ROLE = ' \tstandard\n';
  const snap = getRoleSnapshot(runs, {}, env);
  assert.deepEqual(snap, call('codex_monitor_list_runs').structuredContent.role);
  assert.equal(snap.status, 'ok');
  assert.equal(snap.errorMessage, '');
  assert.equal(snap.globalSwapTarget, 'codex-lead');
  assert.equal(snap.envOverride, 'standard');
  assert.deepEqual(snap.effective, { profile: 'standard', source: 'env', projectPath: '' });
  const known = Object.fromEntries(snap.knownProjects.map(p => [p.path, p]));
  assert.deepEqual(known[worktree + '/src'], {
    path: worktree + '/src', label: 'src', role: '',
    persistedProfile: 'codex-lead', persistedSource: 'project:' + repo, swapTarget: 'supervisor',
    effectiveProfile: 'standard', effectiveSource: 'env',
  });
  assert.equal(known[repo + '/src/lib'].persistedSource, 'project:' + repo + '/src');
  assert.equal(known[repo + '/src/lib'].swapTarget, 'standard');
  assert.equal(known[root].persistedSource, 'global');
  assert.equal(known[root].persistedProfile, 'supervisor');
  env.CODEX_WORKER_ROLE = '  ';
  const inherited = listRuns(runs, { cwd: worktree }, env).role;
  assert.deepEqual(inherited.effective, get(worktree));
  assert.deepEqual(call('codex_monitor_list_runs', { cwd: worktree }).structuredContent.role, inherited);
  assert.equal(inherited.knownProjects.find(p => p.path === worktree + '/src').effectiveSource, 'project:' + repo);
  assert.equal(set({ ...project, clearProject: true }).structuredContent.role.effective.profile, 'supervisor');
  assert.deepEqual(readRoles(runs, env).projects, { [repo + '/src']: 'swapped' });

  // Clearing a nested child override under CODEX_WORKER_ROLE still reports inherited parent in targetPersisted
  // while keeping global fields untouched.
  set({ scope: 'global', profile: 'standard' });
  set({ scope: 'project', projectPath: repo, profile: 'supervisor' });
  set({ scope: 'project', projectPath: repo + '/src', profile: 'swapped' });
  env.CODEX_WORKER_ROLE = 'codex-lead';
  const clearedNested = set({ scope: 'project', projectPath: repo + '/src', clearProject: true }).structuredContent.role;
  assert.equal(clearedNested.global, 'standard');
  assert.equal(clearedNested.globalSource, 'global');
  assert.equal(clearedNested.globalSwapTarget, 'swapped');
  assert.equal(clearedNested.effective.profile, 'codex-lead');
  assert.equal(clearedNested.targetPersisted.profile, 'supervisor');
  assert.equal(clearedNested.targetPersisted.source, 'project:' + repo);
});

test('stale role panels and invalid operations leave the override file untouched', (t) => {
  const { root, env, set } = roleFixture(t);
  const file = env.CODEX_WORKER_ROLES_FILE = path.join(root, 'custom.tsv');
  fs.mkdirSync(file + '.lock');
  const abandoned = path.join(file + '.lock', 'pid-99999999');
  fs.writeFileSync(abandoned, '');
  fs.utimesSync(abandoned, 1, 1);
  fs.utimesSync(file + '.lock', 1, 1);
  const rename = fs.renameSync;
  let published = false;
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === file + '.lock') {
      assert.deepEqual(fs.readdirSync(from), [`pid-${process.pid}`]);
      published = true;
    }
    return rename(from, to);
  });
  const fresh = set({ scope: 'global', swap: true }).structuredContent.role;
  assert.equal(published, true);
  assert.equal(fresh.rolesFile, file);
  const before = fs.readFileSync(file);
  const stale = set({ scope: 'global', profile: 'standard', expectedRevision: 0 });
  assert.equal(stale.isError, true);
  assert.deepEqual(stale.structuredContent, { conflict: true, currentRevision: 1, role: fresh });
  for (const args of [
    {}, { clearProject: true }, { swap: false }, { swap: true, profile: 'standard' },
    { swap: true, projectPath: root }, { swap: true, expectedRevision: -1 }, { profile: 'unknown' },
    ...[undefined, 'relative', '/bad\tkey', '/bad\n'].map(projectPath => ({ scope: 'project', projectPath, swap: true })),
  ]) assert.equal(set({ scope: 'global', ...args }).isError, true);
  assert.deepEqual(fs.readFileSync(file), before);
  assert.deepEqual(fs.readdirSync(root), ['custom.tsv']);
});

test('disabling roles or state blocks writes and leaves env/default available', (t) => {
  const { root, runs, env, set } = roleFixture(t);
  for (const flag of [' Off ', 'NONE', '0', path.join(root, 'disabled', 'roles.tsv')]) {
    env.CODEX_WORKER_ROLES_FILE = flag;
    if (path.isAbsolute(flag)) env.CODEX_WORKER_STATE_DIR = ' off ';
    assert.equal(getRoleSnapshot(runs, {}, env).effective.source, 'default');
    const snap = getRoleSnapshot(runs, {}, { ...env, CODEX_WORKER_ROLE: 'supervisor' });
    assert.equal(snap.rolesFile, '');
    assert.equal(snap.status, 'disabled');
    assert.equal(snap.errorMessage, '');
    assert.equal(snap.envOverride, 'supervisor');
    assert.equal(listRuns(runs, {}, env).role.status, 'disabled');
    assert.equal(snap.effective.profile, 'supervisor');
    assert.match(set({ scope: 'global', swap: true }).content[0].text, /disabled/);
  }
  assert.deepEqual(fs.readdirSync(root), []);
});

test('invalid role env prevents all writes and corrupt storage does not hide runs', (t) => {
  const { root, runs, env, call, set } = roleFixture(t);
  env.CODEX_WORKER_ROLES_FILE = ` ${root}/custom/roles.tsv `;
  env.CODEX_WORKER_ROLE = ' unknown ';
  const options = { scope: 'project', projectPath: root, profile: 'standard' };
  for (const mutate of [setRoleOnDisk, swapRoleOnDisk, clearProjectRoleOnDisk]) {
    assert.throws(() => mutate(runs, options, env), /Invalid role profile/);
  }
  assert.equal(set(options).isError, true);
  assert.deepEqual(fs.readdirSync(root), []);
  fs.mkdirSync(runs);
  fs.writeFileSync(path.join(runs, 'done.json'), JSON.stringify({ version: 1, runId: 'done', status: 'ok' }));
  function checkError(pattern) {
    const { role, runs: listed } = call('codex_monitor_list_runs').structuredContent;
    assert.equal(listed[0].runId, 'done');
    assert.equal(role.status, 'error');
    assert.match(role.errorMessage, pattern);
    assert.deepEqual(role, getRoleSnapshot(runs, {}, env));
    const stopped = call('codex_monitor_stop_run', { runId: 'done' }).structuredContent;
    assert.equal(stopped.reason, 'not_running');
    assert.deepEqual(stopped.snapshot.role, role);
  }
  checkError(/Invalid role profile/);
  env.CODEX_WORKER_ROLE = ' swapped ';
  const file = set(options).structuredContent.role.rolesFile;
  assert.equal(file, path.join(root, 'custom/roles.tsv'));
  const before = fs.readFileSync(file);
  env.CODEX_WORKER_ROLE = 'bad';
  assert.equal(set({ scope: 'global', swap: true }).isError, true);
  assert.deepEqual(fs.readFileSync(file), before);
  env.CODEX_WORKER_ROLE = 'swapped';
  for (const bad of ['broken', ...['\0', '\x01', '\x1f', '\x7f'].map(byte =>
    `version\t1\nrevision\t1\nglobal\tstandard\nproject\t/bad${byte}dir\tswapped\n`)]) {
    fs.writeFileSync(file, bad);
    checkError(/Invalid|control characters/);
    assert.equal(set(options).isError, true);
    assert.equal(fs.readFileSync(file, 'utf8'), bad);
  }
});

const wrapperPath = path.join(REPO_ROOT, 'skills/codex-worker/scripts/run_codex.sh');
function roleCliEnv(env) {
  return { PATH: process.env.PATH, CODEX_WORKER_ACTIVE: '0', ...env };
}

test('Bash and Node role writers contend on one nonempty lock without losing revisions', async (t) => {
  const { root, runs, env } = roleFixture(t);
  const lock = path.join(root, 'roles.v1.tsv.lock');
  const marker = `pid-${process.pid}`;
  fs.mkdirSync(lock);
  fs.writeFileSync(path.join(lock, marker), '');
  fs.utimesSync(path.join(lock, marker), 1, 1);
  fs.utimesSync(lock, 1, 1);
  const workers = Array.from({ length: 4 }, () =>
    spawn('/bin/bash', [wrapperPath, '--swap-role'], { env: roleCliEnv(env) }));
  const finished = Promise.all(workers.map(child => new Promise(resolve => child.once('close', resolve))));
  // All Bash contenders must stage their marker outside the occupied directory.
  const stagedOwner = child => fs.readdirSync(root).some(name =>
    name.startsWith(`${path.basename(lock)}.${child.pid}.`) &&
    fs.existsSync(path.join(root, name, path.basename(lock), `pid-${child.pid}`)));
  for (let i = 0; i < 100 && !workers.every(stagedOwner); i++) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.ok(workers.every(stagedOwner));
  assert.deepEqual(fs.readdirSync(lock), [marker]);
  fs.unlinkSync(path.join(lock, marker));
  // Release leaves an empty directory until a waiter atomically replaces it.
  for (let i = 0; i < 5; i++) swapRoleOnDisk(runs, { scope: 'global' }, env);
  assert.deepEqual(await finished, [0, 0, 0, 0]);
  assert.deepEqual(readRoles(runs, env), { version: 1, revision: 9, global: 'swapped', projects: {} });
  assert.deepEqual(fs.readdirSync(root), ['roles.v1.tsv']);
});

test('Node and Bash share physical keys, state siblings and missing suffixes across aliases', (t) => {
  const { root, env, call, set } = roleFixture(t);
  const real = path.join(root, 'real\u200d项目');
  const alias = path.join(root, 'alias');
  fs.mkdirSync(real);
  fs.symlinkSync(real, alias);
  env.CODEX_WORKER_STATE_DIR = ` ${alias}/runs/. `;
  const runs = resolveStateDir(env);
  assert.equal(runs, real + '/runs');
  assert.throws(() => resolveStateDir({ CODEX_WORKER_STATE_DIR: real + '/bad\x7fdir' }), /control characters/);
  const file = path.join(real, 'roles.v1.tsv');
  const cli = (...args) => execFileSync('/bin/bash', [wrapperPath, ...args], { env: roleCliEnv(env), encoding: 'utf8' });
  const get = (cwd) => call('codex_monitor_get_role', { cwd }).structuredContent;
  const header = 'version\t1\nrevision\t3\nglobal\tstandard\n';
  fs.writeFileSync(file, header + `project\t${real}\tswapped\nproject\t${alias}\tsupervisor\n`);
  assert.deepEqual(get(real).projects, { [real]: 'supervisor' });
  assert.match(cli('--get-role', '--cwd', alias), /profile: supervisor/);
  set({ scope: 'project', projectPath: alias, swap: true });
  assert.deepEqual(fs.readFileSync(file, 'utf8').split('\n').slice(3), [`project\t${real}\tcodex-lead`, '']);
  assert.match(cli('--get-role', '--cwd', real), /profile: codex-lead/);
  cli('--clear-role', '--cwd', alias);
  assert.deepEqual(get(real).projects, {});
  cli('--set-role', 'swapped', '--scope', 'project', '--cwd', alias + '/missing/child');
  assert.equal(get(real + '/missing/child').effective.profile, 'swapped');
  assert.equal(get(alias + '/missing/child').effective.projectPath, real + '/missing/child');
  fs.appendFileSync(file, `project\t${alias}/missing/child\tsupervisor\n`);
  set({ scope: 'project', projectPath: real + '/missing/child', clearProject: true });
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /project\t/);
  fs.mkdirSync(runs);
  fs.writeFileSync(path.join(runs, 'one.json'), JSON.stringify({ runId: 'one', cwd: alias }));
  fs.writeFileSync(path.join(real, 'presets.json'), JSON.stringify({ projects: { [real]: { label: 'Custom' } } }));
  const known = get(alias).knownProjects;
  assert.equal(known.length, 1);
  assert.equal(known[0].path, real);
  assert.equal(known[0].label, 'Custom');
});

test('monitor merges role projects, preserves frozen runs and reads pre-frontend presets', (t) => {
  const { root, runs, env, call, set } = roleFixture(t);
  fs.mkdirSync(runs);
  const run = { runId: 'r1', cwd: '/recent', role: 'swapped', roleSource: 'cli' };
  fs.writeFileSync(path.join(runs, 'r1.json'), JSON.stringify(run));
  fs.writeFileSync(path.join(root, 'presets.json'), JSON.stringify({
    version: 1, global: { backend: { effort: 'high' } }, projects: { '/preset': { label: 'Custom' } },
  }));
  set({ scope: 'project', projectPath: '/role', profile: 'supervisor' });
  const home = call('open_codex_monitor').structuredContent;
  assert.equal(home.activePresetCount, 1);
  assert.deepEqual(home.role, listRuns(runs, {}, env).role);
  assert.equal(home.role.revision, 1);
  assert.deepEqual(Object.fromEntries(home.role.knownProjects.map(p => [p.path, [p.label, p.role]])), {
    '/role': ['role', 'supervisor'], '/preset': ['Custom', ''], '/recent': ['recent', ''],
  });
  for (const item of [home.runs[0], getRunDetail(runs, 'r1')]) {
    assert.equal(item.role, run.role);
    assert.equal(item.roleSource, run.roleSource);
  }
  const old = getPresetsSnapshot(runs, env);
  assert.deepEqual(old.stages, ['plan', 'frontend', 'backend', 'review', 'trim', 'imagegen']);
  assert.deepEqual(old.presets.global.frontend, { model: '', effort: '' });
  assert.deepEqual(old.presets.projects['/preset'].stages.frontend, old.presets.global.frontend);
  call('codex_monitor_save_presets', { patchField: { scope: 'global', stage: 'frontend', field: 'model', value: 'ui-model' } });
  assert.equal(getPresetsSnapshot(runs, env).presets.global.frontend.model, 'ui-model');
  assert.equal(listRuns(runs, {}, env).activePresetCount, 2);
});

test('presets store validates, persists, and discovers recent projects and models', () => {
  const root = makeTempDir();
  try {
    const runsDir = path.join(root, 'runs');
    fs.mkdirSync(runsDir, { recursive: true });
    fs.writeFileSync(
      path.join(runsDir, 'r1.json'),
      JSON.stringify({
        version: 1,
        runId: 'r1',
        mode: 'exec',
        model: 'gpt-6.2-sol',
        cwd: '/tmp/sample-proj',
        status: 'ok',
        startedAt: '2026-12-03T01:00:00Z',
      }),
    );

    const isolatedEnv = { CODEX_WORKER_STATE_DIR: runsDir };
    const saved = writePresets(runsDir, {
      global: {
        plan: { model: 'gpt-6.2-sol', effort: 'xhigh' },
        backend: { model: 'gpt-6.2-sol', effort: 'high' },
        review: { model: '', effort: 'xhigh' },
        trim: { model: 'gpt-6.2-sol', effort: 'medium' },
        imagegen: { model: '', effort: '' },
      },
      projects: {
        '/tmp/sample-proj/': {
          label: 'sample-proj',
          stages: {
            review: { model: 'gpt-6.2-astra', effort: 'max' },
          },
        },
      },
    }, isolatedEnv);
    assert.equal(saved.projects['/tmp/sample-proj'].stages.review.model, 'gpt-6.2-astra');

    const snapRes = handleRequest(
      {
        jsonrpc: '2.0',
        id: 31,
        method: 'tools/call',
        params: { name: 'codex_monitor_get_presets', arguments: {} },
      },
      { CODEX_WORKER_STATE_DIR: runsDir },
    );
    const snap = snapRes.result.structuredContent;
    assert.equal(snap.presets.global.plan.effort, 'xhigh');
    assert.equal(snap.presets.projects['/tmp/sample-proj'].stages.review.effort, 'max');
    assert.ok(snap.knownProjects.some((p) => p.path === '/tmp/sample-proj' && p.configured));
    assert.ok(snap.knownModels.includes('gpt-6.2-astra'));

    // listRuns exposes activePresetCount so the monitor header can show an indicator dot
    const listWithPresets = handleRequest(
      {
        jsonrpc: '2.0',
        id: 310,
        method: 'tools/call',
        params: { name: 'codex_monitor_list_runs', arguments: {} },
      },
      { CODEX_WORKER_STATE_DIR: runsDir },
    );
    assert.equal(listWithPresets.result.structuredContent.activePresetCount, 5);

    // Server-side resetGlobal clears only global while preserving latest on-disk projects
    const resetRes = handleRequest(
      {
        jsonrpc: '2.0',
        id: 311,
        method: 'tools/call',
        params: { name: 'codex_monitor_save_presets', arguments: { resetGlobal: true } },
      },
      { CODEX_WORKER_STATE_DIR: runsDir },
    );
    assert.equal(resetRes.result.isError, undefined);
    assert.equal(resetRes.result.structuredContent.presets.global.plan.effort, '');
    assert.equal(
      resetRes.result.structuredContent.presets.projects['/tmp/sample-proj'].stages.review.model,
      'gpt-6.2-astra',
    );

    // Reject relative project paths and invalid effort levels
    const badRes = handleRequest(
      {
        jsonrpc: '2.0',
        id: 32,
        method: 'tools/call',
        params: {
          name: 'codex_monitor_save_presets',
          arguments: {
            global: { plan: { model: 'gpt-6.2-sol', effort: 'turbo' } },
            projects: {},
          },
        },
      },
      { CODEX_WORKER_STATE_DIR: runsDir },
    );
    assert.equal(badRes.result.isError, true);

    // Reject missing required objects (must NOT wipe existing presets)
    const emptyRes = handleRequest(
      {
        jsonrpc: '2.0',
        id: 33,
        method: 'tools/call',
        params: { name: 'codex_monitor_save_presets', arguments: {} },
      },
      { CODEX_WORKER_STATE_DIR: runsDir },
    );
    assert.equal(emptyRes.result.isError, true);
    const afterEmpty = getPresetsSnapshot(runsDir, isolatedEnv);
    assert.equal(afterEmpty.presets.projects['/tmp/sample-proj'].stages.review.model, 'gpt-6.2-astra');

    // Respect CODEX_WORKER_PRESETS_FILE override consistently with run_codex.sh
    const customPresetsFile = path.join(root, 'custom-presets.json');
    const customSaveRes = handleRequest(
      {
        jsonrpc: '2.0',
        id: 34,
        method: 'tools/call',
        params: {
          name: 'codex_monitor_save_presets',
          arguments: {
            global: { backend: { model: 'gpt-6.2-astra', effort: 'high' } },
            projects: {},
          },
        },
      },
      { CODEX_WORKER_STATE_DIR: runsDir, CODEX_WORKER_PRESETS_FILE: customPresetsFile },
    );
    assert.equal(customSaveRes.result.isError, undefined);
    assert.equal(fs.existsSync(customPresetsFile), true);
    const customGetRes = handleRequest(
      {
        jsonrpc: '2.0',
        id: 35,
        method: 'tools/call',
        params: { name: 'codex_monitor_get_presets', arguments: {} },
      },
      { CODEX_WORKER_STATE_DIR: runsDir, CODEX_WORKER_PRESETS_FILE: customPresetsFile },
    );
    assert.equal(customGetRes.result.structuredContent.presets.global.backend.model, 'gpt-6.2-astra');

    // Read visible models and supported efforts from CODEX_HOME/models_cache.json
    const fakeCodexHome = path.join(root, 'codex-home');
    fs.mkdirSync(fakeCodexHome, { recursive: true });
    fs.writeFileSync(
      path.join(fakeCodexHome, 'models_cache.json'),
      JSON.stringify({
        models: [
          {
            slug: 'gpt-6.2-sol',
            display_name: 'GPT-6.2-Sol',
            visibility: 'list',
            supported_reasoning_levels: [{ effort: 'low' }, { effort: 'high' }, { effort: 'ultra' }],
          },
          {
            slug: 'gpt-6-luna',
            display_name: 'GPT-6-Luna',
            visibility: 'list',
            supported_reasoning_levels: [{ effort: 'low' }, { effort: 'max' }],
          },
          {
            slug: 'internal-hidden',
            display_name: 'Hidden',
            visibility: 'hide',
            supported_reasoning_levels: [{ effort: 'low' }],
          },
        ],
      }),
    );
    const catalogRes = handleRequest(
      {
        jsonrpc: '2.0',
        id: 36,
        method: 'tools/call',
        params: { name: 'codex_monitor_get_presets', arguments: {} },
      },
      { CODEX_WORKER_STATE_DIR: runsDir, CODEX_HOME: fakeCodexHome },
    );
    const catalog = catalogRes.result.structuredContent.modelCatalog;
    assert.ok(catalog.some((m) => m.slug === 'gpt-6-luna' && m.displayName === 'GPT-6-Luna'));
    assert.ok(!catalog.some((m) => m.slug === 'internal-hidden'));
    const luna = catalog.find((m) => m.slug === 'gpt-6-luna');
    assert.deepEqual(luna.efforts, ['low', 'max']);

    // Fallback catalog includes gpt-6.3-astra first when models_cache.json is absent
    const emptyCodexHome = path.join(root, 'empty-codex-home');
    fs.mkdirSync(emptyCodexHome, { recursive: true });
    const fallbackRes = handleRequest(
      {
        jsonrpc: '2.0',
        id: 37,
        method: 'tools/call',
        params: { name: 'codex_monitor_get_presets', arguments: {} },
      },
      { CODEX_WORKER_STATE_DIR: runsDir, CODEX_HOME: emptyCodexHome },
    );
    const fallbackCatalog = fallbackRes.result.structuredContent.modelCatalog;
    assert.equal(fallbackCatalog[0].slug, 'gpt-6.3-astra');
    assert.ok(fallbackRes.result.structuredContent.knownModels.includes('gpt-6.3-astra'));

    assert.throws(() =>
      writePresets(runsDir, {
        global: {},
        projects: { 'relative/path': { label: 'bad', stages: {} } },
      }, isolatedEnv),
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a stale panel project save keeps a global reset and sibling project updates', (t) => {
  const root = makeTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const runsDir = path.join(root, 'runs');
  const presetsFile = path.join(root, 'presets.json');
  const env = { CODEX_WORKER_STATE_DIR: runsDir, CODEX_HOME: root };
  const project = path.join(root, 'project');
  const sibling = path.join(root, 'sibling');
  const save = (args) => handleRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'codex_monitor_save_presets', arguments: args },
  }, env).result;
  const readDisk = () => JSON.parse(fs.readFileSync(presetsFile, 'utf8'));

  writePresets(runsDir, {
    global: { plan: { model: 'gpt-6.2-sol' } },
    projects: { [project]: { label: 'Project' }, [sibling]: { label: 'Sibling' } },
  }, env);
  const staleProject = getPresetsSnapshot(runsDir, env).presets.projects[project];

  assert.equal(save({ resetGlobal: true }).isError, undefined);
  assert.equal(save({ upsertProject: { path: sibling, label: 'Updated sibling' } }).isError, undefined);
  const saved = save({
    upsertProject: {
      path: `${project}${path.sep}`,
      label: staleProject.label,
      stages: { ...staleProject.stages, review: { effort: 'high' } },
    },
  });
  assert.equal(saved.isError, undefined);
  assert.deepEqual(readDisk().global, {});
  assert.deepEqual(Object.keys(readDisk().projects).sort(), [project, sibling].sort());
  assert.equal(readDisk().projects[project].stages.review.effort, 'high');
  assert.equal(saved.structuredContent.presets.projects[sibling].label, 'Updated sibling');
});

test('a stale global field edit leaves sibling stages cleared after another panel resets them', (t) => {
  const root = makeTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const runsDir = path.join(root, 'runs');
  const presetsFile = path.join(root, 'presets.json');
  const env = { CODEX_WORKER_STATE_DIR: runsDir, CODEX_HOME: root };
  const save = (args) => handleRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'codex_monitor_save_presets', arguments: args },
  }, env).result;

  writePresets(runsDir, {
    global: { backend: { model: 'old-backend' }, review: { model: 'old-review' } },
    projects: {},
  }, env);
  const stalePanel = getPresetsSnapshot(runsDir, env).presets.global;
  assert.equal(stalePanel.review.model, 'old-review');

  assert.equal(save({ resetGlobal: true }).isError, undefined);
  const patchField = { scope: 'global', stage: 'backend', field: 'effort', value: 'high' };
  assert.equal(save({ patchField }).isError, undefined);
  assert.deepEqual(JSON.parse(fs.readFileSync(presetsFile, 'utf8')).global, { backend: { effort: 'high' } });

  assert.equal(save({ patchField: { ...patchField, value: '' } }).isError, undefined);
  assert.deepEqual(JSON.parse(fs.readFileSync(presetsFile, 'utf8')).global, {});
});

test('project field edits migrate a trailing-slash entry and preserve sibling stages and fields', (t) => {
  const root = makeTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const runsDir = path.join(root, 'runs');
  const presetsFile = path.join(root, 'presets.json');
  const env = { CODEX_WORKER_STATE_DIR: runsDir, CODEX_HOME: root };
  const project = path.join(root, 'project');
  const sibling = path.join(root, 'sibling');
  const entry = {
    label: 'Latest project label',
    stages: { backend: { model: 'latest-backend', effort: 'low' }, review: { model: 'latest-review' } },
  };
  const siblingEntry = { label: 'Sibling', pinned: true, stages: { extra: { effort: 'experimental' } } };
  const initial = {
    version: 1,
    global: { plan: { model: 'global-model' } },
    projects: { [`${project}${path.sep}`]: entry, [`${sibling}${path.sep}`]: siblingEntry },
  };
  fs.writeFileSync(presetsFile, JSON.stringify(initial));
  const save = (args) => handleRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'codex_monitor_save_presets', arguments: args },
  }, env).result;
  const readDisk = () => JSON.parse(fs.readFileSync(presetsFile, 'utf8'));

  assert.equal(save({
    patchField: { scope: 'project', projectPath: project, label: 'Stale label', stage: 'backend', field: 'effort', value: ' high ' },
  }).isError, undefined);
  assert.deepEqual(readDisk(), {
    ...initial,
    projects: {
      [project]: { ...entry, stages: { ...entry.stages, backend: { model: 'latest-backend', effort: 'high' } } },
      [`${sibling}${path.sep}`]: siblingEntry,
    },
  });

  assert.equal(save({ upsertProject: { path: sibling, stages: {} } }).isError, undefined);
  assert.deepEqual(Object.keys(readDisk().projects).sort(), [project, sibling].sort());
});

test('adding a project creates only missing presets and migrates trailing-slash aliases', (t) => {
  const root = makeTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const presetsFile = path.join(root, 'presets.json');
  const env = { CODEX_WORKER_STATE_DIR: path.join(root, 'runs'), CODEX_HOME: root };
  const project = path.join(root, 'project');
  const legacy = path.join(root, 'legacy');
  const added = path.join(root, 'added');
  const existing = { label: 'Configured', pinned: true, stages: { review: { effort: 'high', extra: true } } };
  const alias = { ...existing, label: 'Legacy' };
  fs.writeFileSync(presetsFile, JSON.stringify({
    version: 1,
    projects: { [project]: existing, [`${legacy}${path.sep}`]: alias },
  }));
  const add = (entry) => handleRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'codex_monitor_save_presets', arguments: { addProject: entry } },
  }, env).result;

  for (const key of [project, legacy]) {
    const result = add({ path: key, label: 'Stale label' });
    assert.equal(result.isError, undefined, result.structuredContent?.message);
    const projectPreset = result.structuredContent.presets.projects[key];
    assert.equal(projectPreset.stages.review.effort, 'high');
  }
  assert.equal(add({ path: `${added}${path.sep}` }).isError, undefined);
  assert.deepEqual(JSON.parse(fs.readFileSync(presetsFile, 'utf8')).projects, {
    [project]: existing,
    [legacy]: alias,
    [added]: { label: 'added', stages: {} },
  });
});

test('global-only saves and project removal preserve other scopes and reject ambiguous operations', (t) => {
  const root = makeTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const runsDir = path.join(root, 'runs');
  const presetsFile = path.join(root, 'presets.json');
  const project = path.join(root, 'project');
  const sibling = path.join(root, 'sibling');
  const env = { CODEX_WORKER_STATE_DIR: runsDir, CODEX_HOME: root };
  const initial = {
    version: 1,
    metadata: { source: 'fixture' },
    global: { plan: { model: 'old-model' } },
    projects: {
      [project]: { label: 'Project' },
      [`${project}${path.sep}`]: { label: 'Project alias' },
      [sibling]: { label: 'Sibling', stages: { extra: { effort: 'experimental' } } },
      relative: { label: 'Unparseable legacy key' },
    },
  };
  fs.writeFileSync(presetsFile, JSON.stringify(initial));
  const save = (args) => handleRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'codex_monitor_save_presets', arguments: args },
  }, env).result;

  assert.equal(save({ global: { backend: { model: ' new-model ' } } }).isError, undefined);
  const afterGlobal = JSON.parse(fs.readFileSync(presetsFile, 'utf8'));
  assert.deepEqual(afterGlobal.projects, initial.projects);
  assert.equal(afterGlobal.global.backend.model, 'new-model');
  assert.equal(afterGlobal.global.plan.model, '');

  assert.equal(save({ removeProject: project }).isError, undefined);
  const afterRemoval = fs.readFileSync(presetsFile);
  assert.deepEqual(JSON.parse(afterRemoval), {
    ...initial,
    global: afterGlobal.global,
    projects: { [sibling]: initial.projects[sibling], relative: initial.projects.relative },
  });
  const patch = { scope: 'global', stage: 'backend', field: 'effort', value: 'high' };
  for (const args of [
    { resetGlobal: true, global: {} },
    { resetGlobal: false },
    { global: {}, projects: null },
    { projects: {} },
    { removeProject: 'relative/path' },
    { addProject: { label: 'Missing path' } },
    { addProject: { path: '' } },
    { addProject: { path: project, label: null } },
    { addProject: { path: project, stages: {} } },
    { upsertProject: { path: project, stages: [] } },
    { upsertProject: { path: project, extra: true } },
    { patchField: patch, resetGlobal: true },
    { patchField: { ...patch, extra: true } },
    { patchField: { ...patch, scope: 'other' } },
    { patchField: { ...patch, scope: 'project' } },
    { patchField: { ...patch, projectPath: project } },
    { patchField: { ...patch, label: null } },
    { patchField: { ...patch, stage: 'other' } },
    { patchField: { ...patch, field: 'label' } },
    { patchField: { ...patch, value: 1 } },
    { patchField: { ...patch, value: 'unsupported' } },
    { patchField: { ...patch, field: 'model', value: 'bad\nmodel' } },
  ]) {
    const result = save(args);
    assert.equal(result.isError, true, JSON.stringify(args));
    assert.equal(result.structuredContent.error, 'invalid_presets');
  }
  assert.deepEqual(fs.readFileSync(presetsFile), afterRemoval);
});

test('scoped writes protect future schemas and preserve unknown fields in version 1', (t) => {
  const root = makeTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const presetsFile = path.join(root, 'presets.json');
  const runsDir = path.join(root, 'runs');
  const project = path.join(root, 'project');
  const untouched = path.join(root, 'untouched');
  const future = {
    version: 2,
    global: { plan: { model: 'gpt-6.2-sol' } },
    metadata: { source: 'fixture' },
    projects: {
      [untouched]: {
        label: 'Keep me',
        pinned: true,
        stages: { review: { effort: 'high', extra: true }, future: { model: 'future-model' } },
      },
    },
  };
  const before = Buffer.from(`${JSON.stringify(future, null, 4)}\n`);
  fs.writeFileSync(presetsFile, before);
  for (const mutate of [
    () => resetGlobalPresetsOnDisk(runsDir, {}),
    () => upsertProjectPresetOnDisk(runsDir, project, { label: 'New project' }, {}),
  ]) {
    assert.throws(mutate, /Unsupported presets schema version: 2/);
    assert.deepEqual(fs.readFileSync(presetsFile), before);
  }

  fs.writeFileSync(presetsFile, JSON.stringify({ ...future, version: 1 }));
  resetGlobalPresetsOnDisk(runsDir, {});
  assert.deepEqual(JSON.parse(fs.readFileSync(presetsFile, 'utf8')), {
    ...future,
    version: 1,
    global: {},
  });
});

test('global presets reset preserves a file containing invalid JSON or invalid sections', (t) => {
  const root = makeTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const presetsFile = path.join(root, 'presets.json');
  const runsDir = path.join(root, 'runs');
  fs.writeFileSync(presetsFile, '{"projects":');

  assert.throws(() => resetGlobalPresetsOnDisk(runsDir, {}), SyntaxError);
  assert.equal(fs.readFileSync(presetsFile, 'utf8'), '{"projects":');
  assert.equal(fs.existsSync(`${presetsFile}.lock`), false);

  for (const invalid of ['null', '[]', '{"global":[]}', '{"projects":null}']) {
    fs.writeFileSync(presetsFile, invalid);
    assert.throws(() => resetGlobalPresetsOnDisk(runsDir, {}), /Invalid presets file/);
    assert.equal(fs.readFileSync(presetsFile, 'utf8'), invalid);
  }
});

test('global presets reset preserves an unreadable file', {
  skip: process.getuid?.() === 0 || process.platform === 'win32',
}, (t) => {
  const root = makeTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const presetsFile = path.join(root, 'presets.json');
  const runsDir = path.join(root, 'runs');
  const before = JSON.stringify({ projects: { '/tmp/project': { label: 'Project' } } });
  fs.writeFileSync(presetsFile, before, { mode: 0o600 });

  fs.chmodSync(presetsFile, 0o000);
  try {
    assert.throws(() => resetGlobalPresetsOnDisk(runsDir, {}), { code: 'EACCES' });
  } finally {
    fs.chmodSync(presetsFile, 0o600);
  }
  assert.equal(fs.readFileSync(presetsFile, 'utf8'), before);
});

test('global presets reset waits for a held lock and recovers a stale lock', (t) => {
  const root = makeTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const runsDir = path.join(root, 'runs');
  const lock = path.join(root, 'presets.json.lock');
  const owner = path.join(lock, 'owner');
  const saved = writePresets(runsDir, {
    global: { plan: { model: 'gpt-6.2-sol' } },
    projects: { '/tmp/project': { label: 'Project' } },
  }, {});
  fs.mkdirSync(lock);
  fs.writeFileSync(owner, '');
  assert.throws(() => resetGlobalPresetsOnDisk(runsDir, {}), /Timed out waiting for presets lock/);
  assert.equal(fs.existsSync(owner), true);

  const stale = new Date(Date.now() - 11_000);
  fs.utimesSync(owner, stale, stale);
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === lock && fs.existsSync(to)) {
      throw Object.assign(new Error('Destination directory already exists'), { code: 'EEXIST' });
    }
    return rename(from, to);
  });
  const reset = resetGlobalPresetsOnDisk(runsDir, {});
  assert.deepEqual(reset.projects, saved.projects);
  assert.deepEqual(reset.global, {});
  assert.equal(fs.existsSync(lock), false);
});

test('stopRun refuses non-wrapper processes and cleanly stops a real run_codex.sh process', async () => {
  const root = makeTempDir();
  try {
    const runsDir = path.join(root, 'runs');
    const fakeBin = path.join(root, 'bin');
    const repoDir = path.join(root, 'repo');
    fs.mkdirSync(runsDir, { recursive: true });
    fs.mkdirSync(fakeBin, { recursive: true });
    fs.mkdirSync(repoDir, { recursive: true });

    // 1. Refuse killing a non-wrapper process even if its argv mentions run_codex.sh,
    //    and report reused / system / self PIDs as stale rather than running.
    const decoy = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 15000)', 'run_codex.sh'], {
      stdio: 'ignore',
    });
    try {
      fs.writeFileSync(
        path.join(runsDir, 'bogus-pid.json'),
        JSON.stringify({
          version: 1,
          runId: 'bogus-pid',
          wrapperPid: decoy.pid,
          status: 'running',
          startedAt: '2026-12-03T01:00:00Z',
        }),
      );
      fs.writeFileSync(
        path.join(runsDir, 'pid-one.json'),
        JSON.stringify({
          version: 1,
          runId: 'pid-one',
          wrapperPid: 1,
          status: 'running',
          startedAt: '2026-12-03T01:00:00Z',
        }),
      );
      fs.writeFileSync(
        path.join(runsDir, 'self-pid.json'),
        JSON.stringify({
          version: 1,
          runId: 'self-pid',
          wrapperPid: process.pid,
          status: 'running',
          startedAt: '2026-12-03T01:00:00Z',
        }),
      );
      const staleListed = listRuns(runsDir);
      assert.equal(staleListed.counts.running, 0);
      for (const staleId of ['bogus-pid', 'pid-one', 'self-pid']) {
        assert.equal(getRunDetail(runsDir, staleId).status, 'stale');
      }
      const mismatch = stopRun(runsDir, 'bogus-pid');
      assert.equal(mismatch.stopped, false);
      assert.equal(mismatch.reason, 'process_mismatch');
      assert.equal(clearFinishedRuns(runsDir).removed, 3);
    } finally {
      decoy.kill('SIGKILL');
    }

    // 2. Real end-to-end stop of a sleeping run_codex.sh wrapper under non-C locale + narrow COLUMNS,
    //    plus reused-PID start-time mismatch and legacy start-time compatibility.
    const mockCodex = path.join(fakeBin, 'codex');
    fs.writeFileSync(mockCodex, '#!/usr/bin/env bash\necho "workdir: $(pwd -P)"\nexec sleep 15\n', {
      mode: 0o755,
    });
    const wrapper = path.join(REPO_ROOT, 'skills/codex-worker/scripts/run_codex.sh');
    const child = spawn('/bin/bash', [wrapper, '--cwd', repoDir, '--label', 'Stop me', '--prompt', 'wait'], {
      env: {
        ...process.env,
        PATH: `${fakeBin}:${process.env.PATH}`,
        LC_ALL: 'zh_CN.UTF-8',
        TZ: 'Asia/Shanghai',
        COLUMNS: '80',
        CODEX_WORKER_STATE_DIR: runsDir,
        CODEX_WORKER_ACTIVE: '0',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    try {
      let runId = '';
      for (let i = 0; i < 60; i += 1) {
        const files = fs.readdirSync(runsDir).filter((f) => f.endsWith('.json'));
        if (files.length > 0) {
          runId = files[0].replace(/\.json$/, '');
          break;
        }
        await new Promise((r) => setTimeout(r, 50));
      }
      assert.ok(runId, 'wrapper should write state json promptly');

      const liveRecord = JSON.parse(fs.readFileSync(path.join(runsDir, `${runId}.json`), 'utf8'));
      assert.match(liveRecord.wrapperStartTime, / UTC$/);
      const prevColumns = process.env.COLUMNS;
      process.env.COLUMNS = '80';
      try {
        assert.equal(getRunDetail(runsDir, runId).status, 'running');
      } finally {
        if (prevColumns === undefined) delete process.env.COLUMNS;
        else process.env.COLUMNS = prevColumns;
      }

      // Legacy record with local C-locale lstart (no UTC suffix) still matches live wrapper
      const legacyLocalStart = execFileSync('ps', ['-p', String(liveRecord.wrapperPid), '-o', 'lstart='], {
        encoding: 'utf8',
        env: { ...process.env, LC_ALL: 'C' },
      }).trim().replace(/\s+/g, ' ');
      fs.writeFileSync(
        path.join(runsDir, 'legacy-start.json'),
        JSON.stringify({
          ...liveRecord,
          runId: 'legacy-start',
          wrapperStartTime: legacyLocalStart,
        }),
      );
      assert.equal(getRunDetail(runsDir, 'legacy-start').status, 'running');
      fs.rmSync(path.join(runsDir, 'legacy-start.json'));

      // Same live wrapper PID with an old wrapperStartTime must be flagged stale and clearable
      fs.writeFileSync(
        path.join(runsDir, 'reused-start.json'),
        JSON.stringify({
          ...liveRecord,
          runId: 'reused-start',
          wrapperStartTime: 'Sun Dec 13 01:10:45 2020 UTC',
        }),
      );
      const mixed = listRuns(runsDir);
      assert.equal(mixed.counts.running, 1);
      assert.equal(mixed.runs.find((r) => r.runId === runId).status, 'running');
      assert.equal(mixed.runs.find((r) => r.runId === 'reused-start').status, 'stale');
      assert.equal(stopRun(runsDir, 'reused-start').reason, 'process_mismatch');
      const cleared = clearFinishedRuns(runsDir);
      assert.equal(cleared.removed, 1);
      assert.equal(cleared.kept, 1);
      assert.equal(fs.existsSync(path.join(runsDir, 'reused-start.json')), false);
      assert.equal(fs.existsSync(path.join(runsDir, `${runId}.json`)), true);

      const stopped = stopRun(runsDir, runId);
      assert.equal(stopped.stopped, true);

      const exitCode = await new Promise((resolve) => child.on('close', resolve));
      assert.equal(exitCode, 143);

      const detail = getRunDetail(runsDir, runId);
      assert.equal(detail.status, 'interrupted');
      assert.equal(detail.exitCode, 143);
    } finally {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
      }
    }

    // 3. Space-containing install path must match while editor command must be rejected
    const spacedDir = path.join(root, 'My Plugins', 'codex worker');
    fs.mkdirSync(spacedDir, { recursive: true });
    const spacedScript = path.join(spacedDir, 'run_codex.sh');
    fs.writeFileSync(spacedScript, '#!/usr/bin/env bash\n', { mode: 0o755 });
    assert.equal(isWrapperInvocationCommand(`/bin/bash ${spacedScript} --cwd /tmp`), true);
    assert.equal(isWrapperInvocationCommand('bash ./skills/codex-worker/scripts/run_codex.sh --cwd /tmp'), true);
    assert.equal(isWrapperInvocationCommand('vim ./skills/codex-worker/scripts/run_codex.sh'), false);
    assert.equal(isWrapperInvocationCommand(`/usr/bin/vim ${spacedScript}`), false);
    assert.equal(isWrapperInvocationCommand(`${process.execPath} -e x ${spacedScript}`), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('process snapshot handles zombies, unavailable ps (fail-open vs fail-closed), and legacy childPid/invalid wrapperPid', () => {
  const root = makeTempDir();
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 15000)'], { stdio: 'ignore' });
  try {
    const pid = sleeper.pid;
    const runsDir = path.join(root, 'runs');
    fs.mkdirSync(runsDir, { recursive: true });
    fs.writeFileSync(
      path.join(runsDir, 'run-live.json'),
      JSON.stringify({
        version: 1,
        runId: 'run-live',
        wrapperPid: pid,
        wrapperStartTime: 'Fri Dec 25 13:53:46 2026 UTC',
        status: 'running',
        startedAt: '2026-12-25T13:53:46Z',
      }),
    );
    fs.writeFileSync(
      path.join(runsDir, 'run-zero.json'),
      JSON.stringify({
        version: 1,
        runId: 'run-zero',
        wrapperPid: 0,
        status: 'running',
        startedAt: '2026-12-25T13:53:46Z',
      }),
    );
    fs.writeFileSync(
      path.join(runsDir, 'run-child-only.json'),
      JSON.stringify({
        version: 1,
        runId: 'run-child-only',
        childPid: pid,
        status: 'running',
        startedAt: '2026-12-25T13:53:46Z',
      }),
    );

    // 1. Unavailable ps (e.g. ENOENT, ETIMEDOUT, or malformed output): status/clear fail-open, stopRun fails-closed
    const unavail = snapshotProcesses([pid], { runPs: () => ({ status: 'unavailable', stdout: '' }) });
    assert.equal(unavail.status, 'unavailable');
    assert.equal(inspectRunWrapperProcess(pid, { snapshot: unavail }), 'unavailable');
    const malformed = snapshotProcesses([pid], { runPs: () => ({ status: 'ok', stdout: 'unparseable\n' }) });
    assert.equal(malformed.status, 'unavailable');
    assert.equal(getRunDetail(runsDir, 'run-live', { processSnapshot: unavail }).status, 'running');
    assert.equal(getRunDetail(runsDir, 'run-child-only', { processSnapshot: unavail }).status, 'running');
    assert.equal(getRunDetail(runsDir, 'run-zero', { processSnapshot: unavail }).status, 'stale');
    assert.equal(stopRun(runsDir, 'run-live', { processSnapshot: unavail }).reason, 'process_mismatch');
    assert.equal(stopRun(runsDir, 'run-zero', { processSnapshot: unavail }).reason, 'not_running');
    const clearUnderUnavail = clearFinishedRuns(runsDir, { processSnapshot: unavail });
    assert.equal(clearUnderUnavail.removed, 1); // only run-zero
    assert.equal(clearUnderUnavail.kept, 2);

    // 2. Zombie (Z) or dead (X) states: stale + clearable + stopRun reports not_running (not process_mismatch)
    for (const state of ['Z+', 'X']) {
      const deadSnap = snapshotProcesses([pid], {
        runPs: () => ({
          status: 'ok',
          stdout: `${pid} ${state} Fri Dec 25 13:53:46 2026 /bin/bash ./run_codex.sh\n`,
        }),
      });
      assert.equal(inspectRunWrapperProcess(pid, { snapshot: deadSnap }), 'dead');
      assert.equal(getRunDetail(runsDir, 'run-live', { processSnapshot: deadSnap }).status, 'stale');
      assert.equal(getRunDetail(runsDir, 'run-child-only', { processSnapshot: deadSnap }).status, 'stale');
      const stopped = stopRun(runsDir, 'run-live', { processSnapshot: deadSnap });
      assert.equal(stopped.stopped, false);
      assert.equal(stopped.reason, 'not_running');
      assert.equal(stopped.status, 'stale');
    }

    // 3. Strict snapshot skips newly spawned PIDs not in checkedPids without calling ps
    const strictEmpty = { status: 'ok', entries: new Map(), checkedPids: new Set(), strict: true };
    assert.equal(clearFinishedRuns(runsDir, { processSnapshot: strictEmpty }).removed, 0);
    assert.equal(fs.existsSync(path.join(runsDir, 'run-live.json')), true);

    // 4. Empty ps output (all processes exited cleanly before ps ran) => dead/stale
    const emptySnap = snapshotProcesses([pid], { runPs: () => ({ status: 'empty', stdout: '' }) });
    assert.equal(inspectRunWrapperProcess(pid, { snapshot: emptySnap }), 'dead');
    assert.equal(clearFinishedRuns(runsDir, { processSnapshot: emptySnap }).removed, 2);

    // 5. Legacy secondary ps edge cases: malformed output => unavailable (fail-open / stopRun fail-closed),
    //    vanished PID between primary and legacy ps => dead (stopRun not_running),
    //    and mixed legacy modes (c-local + native) on the same wrapperPid both resolve cleanly.
    fs.writeFileSync(
      path.join(runsDir, 'legacy-clocal.json'),
      JSON.stringify({
        version: 1,
        runId: 'legacy-clocal',
        wrapperPid: pid,
        wrapperStartTime: 'Fri Dec 25 21:53:46 2026',
        status: 'running',
        startedAt: '2026-12-25T13:53:46Z',
      }),
    );
    fs.writeFileSync(
      path.join(runsDir, 'legacy-native.json'),
      JSON.stringify({
        version: 1,
        runId: 'legacy-native',
        wrapperPid: pid,
        wrapperStartTime: '五 12月/25 21:53:46 2026',
        status: 'running',
        startedAt: '2026-12-25T13:53:46Z',
      }),
    );

    const primaryRow = `${pid} S Fri Dec 25 13:53:46 2026 /bin/bash ./run_codex.sh\n`;
    const malformedLegacy = snapshotProcesses([pid], {
      legacyTimeModes: new Map([[pid, new Set(['c-local'])]]),
      runPs: (args) => (args.includes('pid=,lstart=')
        ? { status: 'ok', stdout: 'not-a-pid-line\n' }
        : { status: 'ok', stdout: primaryRow }),
    });
    assert.equal(
      inspectRunWrapperProcess(pid, { expectedStartTime: 'Fri Dec 25 21:53:46 2026', snapshot: malformedLegacy }),
      'unavailable',
    );
    assert.equal(getRunDetail(runsDir, 'legacy-clocal', { processSnapshot: malformedLegacy }).status, 'running');
    assert.equal(stopRun(runsDir, 'legacy-clocal', { processSnapshot: malformedLegacy }).reason, 'process_mismatch');

    const vanishedLegacy = snapshotProcesses([pid], {
      legacyTimeModes: new Map([[pid, new Set(['c-local'])]]),
      runPs: (args) => (args.includes('pid=,lstart=')
        ? { status: 'empty', stdout: '' }
        : { status: 'ok', stdout: primaryRow }),
    });
    assert.equal(
      inspectRunWrapperProcess(pid, { expectedStartTime: 'Fri Dec 25 21:53:46 2026', snapshot: vanishedLegacy }),
      'dead',
    );
    const vanishedStop = stopRun(runsDir, 'legacy-clocal', { processSnapshot: vanishedLegacy });
    assert.equal(vanishedStop.reason, 'not_running');
    assert.equal(vanishedStop.status, 'stale');

    const mixedLegacy = snapshotProcesses([pid], {
      legacyTimeModes: new Map([[pid, new Set(['c-local', 'native'])]]),
      runPs: (args, env) => {
        if (!args.includes('pid=,lstart=')) return { status: 'ok', stdout: primaryRow };
        if (env?.LC_ALL === 'C') return { status: 'ok', stdout: `${pid} Fri Dec 25 21:53:46 2026\n` };
        return { status: 'ok', stdout: `${pid} 五 12月/25 21:53:46 2026\n` };
      },
    });
    assert.equal(getRunDetail(runsDir, 'legacy-clocal', { processSnapshot: mixedLegacy }).status, 'running');
    assert.equal(getRunDetail(runsDir, 'legacy-native', { processSnapshot: mixedLegacy }).status, 'running');

    // Strict snapshot lacking a legacy mode stays fail-open (never misclassifies uncollected mode as mismatch)
    const partialStrict = snapshotProcesses([pid], {
      strict: true,
      legacyTimeModes: new Map([[pid, new Set(['native'])]]),
      runPs: (args) => (args.includes('pid=,lstart=')
        ? { status: 'ok', stdout: `${pid} 五 12月/25 21:53:46 2026\n` }
        : { status: 'ok', stdout: primaryRow }),
    });
    assert.equal(
      inspectRunWrapperProcess(pid, { expectedStartTime: 'Fri Dec 25 21:53:46 2026', snapshot: partialStrict }),
      'unavailable',
    );
    assert.equal(clearFinishedRuns(runsDir, { processSnapshot: partialStrict }).removed, 0);
  } finally {
    sleeper.kill('SIGKILL');
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('plugin.json and mcp_config.json match Antigravity plugin schema', () => {
  const allowedKeys = new Set([
    'name',
    'displayName',
    'version',
    'description',
    'logo',
    'suggestedPrompts',
    'author',
    'homepage',
    'repository',
    'disabled',
  ]);
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'plugin.json'), 'utf8'));
  for (const key of Object.keys(manifest)) {
    assert.ok(allowedKeys.has(key), `unexpected top-level field in plugin.json: ${key}`);
  }
  assert.equal(manifest.name, 'codex-worker');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, manifest.logo)));
  assert.equal(manifest.suggestedPrompts.length, 3);

  const mcpConfig = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'mcp_config.json'), 'utf8'));
  const entry = mcpConfig.mcpServers['codex-monitor'];
  assert.ok(entry);
  assert.equal(entry.command, 'node');
  assert.equal(entry.args[0], '${PLUGIN_ROOT}/mcp/server.mjs');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, 'mcp/server.mjs')));
});
