import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { parseCodexLog, readBoundedFile, stripShellWrapper } from '../mcp/log-parser.mjs';
import {
  clearFinishedRuns,
  getPresetsSnapshot,
  getRunDetail,
  isWrapperInvocationCommand,
  listRuns,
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

    const listed = listRuns(dir, { nowMs: Date.parse('2026-12-02T12:05:00Z') });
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
    const olderDetail = getRunDetail(dir, 'run-live');
    assert.equal(olderDetail.report, '');
    assert.equal(olderDetail.commandCount, 0);

    // Unrelated JSON file in the same directory must never be deleted by clearFinishedRuns
    const unrelatedPath = path.join(dir, 'settings.json');
    fs.writeFileSync(unrelatedPath, JSON.stringify({ theme: 'dark' }), 'utf8');

    // Clear removes finished + stale but keeps live run and never deletes log/out/unrelated files
    const cleared = clearFinishedRuns(dir);
    assert.equal(cleared.removed, 2);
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
  assert.equal(appOnlyTools.length, 7);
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

    // 1. Refuse killing a non-wrapper process even if its argv mentions run_codex.sh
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
      const mismatch = stopRun(runsDir, 'bogus-pid');
      assert.equal(mismatch.stopped, false);
      assert.equal(mismatch.reason, 'process_mismatch');
    } finally {
      decoy.kill('SIGKILL');
    }

    // 2. Real end-to-end stop of a sleeping run_codex.sh wrapper
    const mockCodex = path.join(fakeBin, 'codex');
    fs.writeFileSync(mockCodex, '#!/usr/bin/env bash\necho "workdir: $(pwd -P)"\nexec sleep 15\n', {
      mode: 0o755,
    });
    const wrapper = path.join(REPO_ROOT, 'skills/codex-worker/scripts/run_codex.sh');
    const child = spawn('/bin/bash', [wrapper, '--cwd', repoDir, '--label', 'Stop me', '--prompt', 'wait'], {
      env: {
        ...process.env,
        PATH: `${fakeBin}:${process.env.PATH}`,
        CODEX_WORKER_STATE_DIR: runsDir,
        CODEX_WORKER_ACTIVE: '0',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let runId = '';
    for (let i = 0; i < 60; i += 1) {
      const files = fs.readdirSync(runsDir).filter((f) => f.endsWith('.json') && f !== 'bogus-pid.json');
      if (files.length > 0) {
        runId = files[0].replace(/\.json$/, '');
        break;
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.ok(runId, 'wrapper should write state json promptly');

    const stopped = stopRun(runsDir, runId);
    assert.equal(stopped.stopped, true);

    const exitCode = await new Promise((resolve) => child.on('close', resolve));
    assert.equal(exitCode, 143);

    const detail = getRunDetail(runsDir, runId);
    assert.equal(detail.status, 'interrupted');
    assert.equal(detail.exitCode, 143);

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
