import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { getPresetsSnapshot, getRoleSnapshot, getRunDetail, listRuns } from '../mcp/store.mjs';

function roleFixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'acw-isolated-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const runs = path.join(root, 'runs');
  return { root, runs, env: { CODEX_WORKER_STATE_DIR: runs } };
}

test('isolated runs keep project grouping and discovery separate from execution paths', (t) => {
  const { runs, root, env } = roleFixture(t);
  fs.mkdirSync(runs);
  const projectPath = path.join(root, 'demo-app');
  const cwd = '/tmp/isolated-worker';
  const logFile = path.join(root, 'isolated.log');
  fs.writeFileSync(logFile, `workdir: ${cwd}\nfile update\nM src/main.js\n`);
  fs.writeFileSync(path.join(runs, 'isolated.json'), JSON.stringify({
    runId: 'isolated', mode: 'exec', status: 'ok', cwd, projectPath, logFile,
  }));

  const listed = listRuns(runs, {}, env);
  const [run] = listed.runs;
  assert.equal(run.cwd, cwd);
  assert.equal(run.projectPath, projectPath);
  assert.equal(run.projectName, 'demo-app');
  assert.equal(run.groupKey, `project:${projectPath}`);
  assert.equal(run.groupTitle, 'demo-app');
  assert.equal(run.title, 'exec · demo-app');
  const detail = getRunDetail(runs, run.runId);
  assert.equal(detail.cwd, cwd);
  assert.equal(detail.editedFiles[0].path, `${cwd}/src/main.js`);
  for (const snapshot of [listed.role, getRoleSnapshot(runs, {}, env), getPresetsSnapshot(runs, env)]) {
    assert.deepEqual(snapshot.knownProjects.map(p => [p.path, p.label]), [[projectPath, 'demo-app']]);
  }
});

test('ordinary worktree runs use the logged workdir for grouping and discovery', (t) => {
  const { runs, root, env } = roleFixture(t);
  fs.mkdirSync(runs);
  const worktree = path.join(root, 'wt');
  const logFile = path.join(root, 'worktree.log');
  fs.writeFileSync(logFile, `workdir: ${worktree}\n`);
  fs.writeFileSync(path.join(runs, 'worktree.json'), JSON.stringify({
    runId: 'worktree', mode: 'exec', status: 'ok', cwd: path.join(root, 'repo'), projectPath: '', logFile,
  }));

  const listed = listRuns(runs, {}, env);
  const [run] = listed.runs;
  assert.equal(run.cwd, worktree);
  assert.equal(run.projectName, 'wt');
  assert.equal(run.groupKey, `project:${worktree}`);
  for (const snapshot of [listed.role, getRoleSnapshot(runs, {}, env), getPresetsSnapshot(runs, env)]) {
    assert.deepEqual(snapshot.knownProjects.map(p => [p.path, p.label]), [[worktree, 'wt']]);
  }
});
