import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { detectFailureReason, parseCodexLog } from './log-parser.mjs';
import { clearRunRecords, readJsonRecord, readRunLogs } from './run-log-loader.mjs';

const RUN_ID_RE = /^[A-Za-z0-9._-]+$/;
const DEFAULT_LIMIT = 40;
export const UI_PREF_VALUES = {
  locale: ['en', 'zh'],
  designDirector: ['auto', 'codex', 'antigravity', 'subagent'],
};
export const PRESET_STAGES = ['plan', 'frontend', 'backend', 'review', 'trim', 'imagegen'];
const VALID_EFFORTS = new Set(['', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra']);
const DEFAULT_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'];
const DEFAULT_MODELS = ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.2-astra'];

function resolveCodexModelsCacheFile(env = process.env) {
  const codexHome = String(env.CODEX_HOME || '').trim();
  if (codexHome) return path.join(codexHome, 'models_cache.json');
  const home = String(env.HOME || os.homedir() || '').trim();
  if (!home) return '';
  return path.join(home, '.codex', 'models_cache.json');
}

export function readCodexModelCatalog(env = process.env) {
  const cacheFile = resolveCodexModelsCacheFile(env);
  if (!cacheFile) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.models) ? raw.models : [];
    const catalog = [];
    const seen = new Set();
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      if (item.visibility === 'hide') continue;
      const slug = String(item.slug || item.id || item.name || '').trim();
      if (!slug || seen.has(slug) || /[\r\n\x00-\x1f]/.test(slug)) continue;
      seen.add(slug);
      const displayName = String(item.display_name || item.displayName || slug).trim() || slug;
      const rawLevels = Array.isArray(item.supported_reasoning_levels)
        ? item.supported_reasoning_levels
        : Array.isArray(item.reasoning_levels)
          ? item.reasoning_levels
          : [];
      const efforts = rawLevels
        .map((lvl) => (typeof lvl === 'string' ? lvl : String(lvl?.effort || '')))
        .map((e) => e.trim())
        .filter((e) => e && VALID_EFFORTS.has(e));
      catalog.push({
        slug,
        displayName,
        efforts: efforts.length > 0 ? Array.from(new Set(efforts)) : DEFAULT_EFFORTS.slice(),
      });
    }
    return catalog;
  } catch {
    return [];
  }
}

const stateSibling = (stateDir, name) => stateDir ? path.join(path.dirname(stateDir), name) : '';

export function resolvePresetsFile(stateDir, env = process.env) {
  if (!Object.hasOwn(env, 'CODEX_WORKER_PRESETS_FILE')) return stateSibling(stateDir, 'presets.json');
  const raw = String(env.CODEX_WORKER_PRESETS_FILE || '').trim();
  return disabledStorage(raw) ? '' : path.resolve(raw);
}

const ROLE_SWAPS = {
  standard: 'swapped', swapped: 'standard', supervisor: 'codex-lead', 'codex-lead': 'supervisor', solo: 'standard',
};
export const ROLE_PROFILES = Object.keys(ROLE_SWAPS);

function roleProfile(value) {
  if (!ROLE_PROFILES.includes(value)) throw new Error('Invalid role profile');
  return value;
}

export function swapRoleProfile(profile) {
  return ROLE_SWAPS[roleProfile(profile)];
}

export function roleEnvOverride(env) {
  const value = String(env.CODEX_WORKER_ROLE ?? '').trim();
  return value ? roleProfile(value) : '';
}

const ROLE_CONTROL = /[\x00-\x1f\x7f]/;
const disabledStorage = value => !value || /^(off|none|0)$/i.test(value);

// Keep ".." intact until symlinks in the existing prefix have been followed.
function physicalPath(value) {
  let dir = path.isAbsolute(value) ? value : `${process.cwd()}/${value}`;
  const tail = [];
  while (true) {
    try {
      if (fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
        return path.resolve(fs.realpathSync.native(dir), ...tail);
      }
    } catch (err) {
      if (!['ENOENT', 'ENOTDIR', 'EACCES', 'ELOOP'].includes(err.code)) throw err;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return path.resolve(value);
    tail.unshift(path.basename(dir));
    dir = parent;
  }
}

function checkedPath(value) {
  if (ROLE_CONTROL.test(value)) throw new Error('Path must not contain control characters');
  const key = physicalPath(value);
  if (ROLE_CONTROL.test(key)) throw new Error('Physical path must not contain control characters');
  return key;
}

export function resolveRolesFile(stateDir, env = process.env) {
  if (!stateDir || (Object.hasOwn(env, 'CODEX_WORKER_STATE_DIR') &&
    disabledStorage(String(env.CODEX_WORKER_STATE_DIR ?? '').trim()))) return '';
  if (!Object.hasOwn(env, 'CODEX_WORKER_ROLES_FILE')) {
    return stateSibling(checkedPath(stateDir), 'roles.v1.tsv');
  }
  const file = String(env.CODEX_WORKER_ROLES_FILE ?? '').trim();
  return disabledStorage(file) ? '' : checkedPath(file);
}

function rolePath(value) {
  if (typeof value !== 'string' || !path.isAbsolute(value)) {
    throw new Error('Role project path must be absolute without control characters');
  }
  return checkedPath(value);
}

export function readRoles(stateDir, env = process.env) {
  return readRolesFile(resolveRolesFile(stateDir, env));
}

function readRolesFile(file) {
  const empty = { version: 1, revision: 0, global: '', projects: {} };
  if (!file) return empty;
  let data;
  try {
    data = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return empty;
    throw err;
  }
  if (data.includes('\0')) throw new Error('Invalid NUL byte in roles.v1.tsv');
  const [version, rev, global, ...rows] = data.replace(/\n$/, '').split('\n');
  if (version !== 'version\t1' || !/^revision\t\d+$/.test(rev) || !global?.startsWith('global\t')) {
    throw new Error('Invalid roles.v1.tsv header');
  }
  const revision = Number(rev.slice(9));
  if (!Number.isSafeInteger(revision)) throw new Error('Invalid role revision');
  const projects = {};
  for (const row of rows) {
    const fields = row.split('\t');
    if (fields.length !== 3 || fields[0] !== 'project') throw new Error('Invalid role project row');
    projects[rolePath(fields[1])] = roleProfile(fields[2]);
  }
  return { version: 1, revision, global: roleProfile(global.slice(7)), projects };
}

function matchRoleProject(projects, cwd) {
  if (!cwd || !Object.keys(projects).length) return '';
  function match(dir) {
    while (!projects[dir] && dir !== path.dirname(dir)) dir = path.dirname(dir);
    return projects[dir] ? dir : '';
  }
  const direct = match(cwd);
  if (direct || !fs.existsSync(cwd)) return direct;
  // As with presets, only fall back to the main checkout after exhausting local ancestors.
  try {
    const common = execFileSync('git', ['-C', cwd, 'rev-parse', '--git-common-dir'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000,
    }).trimEnd();
    if (path.basename(common) === '.git') {
      return match(physicalPath(path.dirname(path.isAbsolute(common) ? common : `${cwd}/${common}`)));
    }
  } catch {
    // Git is optional and cwd may be outside a checkout.
  }
  return '';
}

function persistedRole(roles, cwd) {
  const projectPath = matchRoleProject(roles.projects, cwd);
  return {
    profile: roles.projects[projectPath] || roles.global || 'standard',
    source: projectPath ? `project:${projectPath}` : roles.global ? 'global' : 'default',
    projectPath,
  };
}

function roleSummary(stateDir, presets, runs, env, cwd) {
  let rolesFile = '';
  let roles = { revision: 0, global: '', projects: {} };
  let envOverride = '';
  let errorMessage = '';
  try {
    rolesFile = resolveRolesFile(stateDir, env);
    roles = readRolesFile(rolesFile);
  } catch (err) {
    errorMessage = err.message;
  }
  try {
    envOverride = roleEnvOverride(env);
  } catch (err) {
    errorMessage ||= err.message;
  }
  const labels = new Map();
  for (const key of Object.keys(roles.projects)) labels.set(key, path.basename(key) || key);
  function addProject(dir, label, replace) {
    if (typeof dir !== 'string' || !path.isAbsolute(dir) || ROLE_CONTROL.test(dir)) return;
    const key = physicalPath(dir);
    if (!ROLE_CONTROL.test(key) && (replace || !labels.has(key))) labels.set(key, label || key);
  }
  for (const [dir, entry] of Object.entries(presets.projects)) addProject(dir, entry.label, true);
  for (const run of runs) addProject(run.projectPath || run.cwd, run.projectName, false);
  const global = roles.global || 'standard';
  const globalSource = roles.global ? 'global' : 'default';
  const target = cwd ? checkedPath(cwd) : '';
  const targetPersisted = persistedRole(roles, target);
  return {
    status: errorMessage ? 'error' : rolesFile ? 'ok' : 'disabled',
    errorMessage,
    rolesFile,
    revision: roles.revision,
    global,
    globalSource,
    globalSwapTarget: swapRoleProfile(global),
    envOverride,
    projects: roles.projects,
    targetPath: target,
    targetPersisted,
    effective: envOverride ? { profile: envOverride, source: 'env', projectPath: '' } : targetPersisted,
    knownProjects: Array.from(labels, ([key, label]) => {
      const { profile, source } = persistedRole(roles, key);
      return {
        path: key, label, role: roles.projects[key] || '',
        persistedProfile: profile, persistedSource: source, swapTarget: swapRoleProfile(profile),
        effectiveProfile: envOverride || profile, effectiveSource: envOverride ? 'env' : source,
      };
    }),
  };
}

export function getRoleSnapshot(stateDir, { cwd = '' } = {}, env = process.env) {
  const { runs } = readRunList(stateDir, { limit: 100 });
  return roleSummary(stateDir, readPresets(stateDir, env), runs, env, cwd);
}

// Both writers publish a nonempty directory. rename cannot replace a live
// owner, even when a different waiter just reclaimed the previous marker.
function publishRoleLock(candidate, lock) {
  const deadline = Date.now() + 2000;
  const retry = new Int32Array(new SharedArrayBuffer(4));
  while (true) {
    try {
      fs.renameSync(candidate, lock);
      return;
    } catch (err) {
      if (!['EEXIST', 'ENOTEMPTY'].includes(err.code)) throw err;
    }
    try {
      const stat = fs.lstatSync(lock);
      if (!stat.isDirectory()) throw new Error('Expected a roles lock directory');
      if (Date.now() - stat.mtimeMs > 10_000) {
        for (const name of fs.readdirSync(lock)) {
          const pid = /^pid-(\d+)$/.exec(name);
          if (!pid || isProcessAlive(Number(pid[1]))) continue;
          const entry = path.join(lock, name);
          if (Date.now() - fs.lstatSync(entry).mtimeMs > 10_000) fs.unlinkSync(entry);
        }
      }
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    if (Date.now() >= deadline) throw new Error('Timed out waiting for roles lock');
    Atomics.wait(retry, 0, 0, 10);
  }
}

function mutateRole(stateDir, { scope, projectPath, expectedRevision }, env, update) {
  roleEnvOverride(env);
  const file = resolveRolesFile(stateDir, env);
  if (!file) throw new Error('Role storage is disabled');
  if (scope !== 'project' && scope !== 'global') throw new Error('Invalid role scope');
  if (scope === 'global' && projectPath !== undefined) throw new Error('Global role forbids projectPath');
  const key = scope === 'project' ? rolePath(projectPath) : '';
  if (expectedRevision !== undefined && (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0)) {
    throw new Error('Invalid expectedRevision');
  }

  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const lock = `${file}.lock`;
  const candidate = fs.mkdtempSync(`${lock}.${process.pid}.`);
  const owner = `pid-${process.pid}`;
  let acquired = false;
  let tmp;
  try {
    fs.writeFileSync(path.join(candidate, owner), '', { flag: 'wx', mode: 0o600 });
    publishRoleLock(candidate, lock);
    acquired = true;
    const roles = readRolesFile(file);
    if (expectedRevision !== undefined && expectedRevision !== roles.revision) {
      return { conflict: true, currentRevision: roles.revision };
    }
    if (roles.revision === Number.MAX_SAFE_INTEGER) throw new Error('Role revision limit reached');
    const profile = update(roles, key);
    if (!key) roles.global = profile;
    else if (profile) roles.projects[key] = profile;
    else delete roles.projects[key];
    roles.global ||= 'standard';
    roles.revision++;
    const lines = ['version\t1', `revision\t${roles.revision}`, `global\t${roles.global}`];
    for (const [dir, value] of Object.entries(roles.projects)) lines.push(`project\t${dir}\t${value}`);
    tmp = `${file}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmp, lines.join('\n') + '\n', { flag: 'wx', mode: 0o600 });
    fs.renameSync(tmp, file);
    return roles;
  } finally {
    if (tmp) fs.rmSync(tmp, { force: true });
    const dir = acquired ? lock : candidate;
    fs.rmSync(path.join(dir, owner), { force: true });
    try {
      fs.rmdirSync(dir);
    } catch (err) {
      if (err.code !== 'ENOENT' && err.code !== 'ENOTEMPTY' && err.code !== 'EEXIST') throw err;
    }
  }
}

export function setRoleOnDisk(stateDir, options, env = process.env) {
  const profile = roleProfile(options.profile);
  return mutateRole(stateDir, options, env, () => profile);
}

export function swapRoleOnDisk(stateDir, options, env = process.env) {
  return mutateRole(stateDir, options, env, (roles, key) =>
    swapRoleProfile(persistedRole(roles, key).profile));
}

export function clearProjectRoleOnDisk(stateDir, options, env = process.env) {
  if (options.scope !== 'project') throw new Error('Only project roles can be cleared');
  return mutateRole(stateDir, options, env, () => '');
}

function emptyStageMap() {
  const out = {};
  for (const stage of PRESET_STAGES) {
    out[stage] = { model: '', effort: '' };
  }
  return out;
}

function sanitizeModelName(raw) {
  const val = String(raw ?? '').trim();
  if (!val) return '';
  if (/[\r\n\x00-\x1f]/.test(val) || val.length > 128) {
    throw new Error(`Invalid model name: ${val.slice(0, 40)}`);
  }
  return val;
}

function sanitizeEffort(raw) {
  const val = String(raw ?? '').trim();
  if (!VALID_EFFORTS.has(val)) {
    throw new Error(`Unsupported effort level: ${val}`);
  }
  return val;
}

function normalizeProjectKey(rawPath) {
  const val = String(rawPath ?? '').trim();
  if (!val || /[\r\n\x00-\x1f]/.test(val)) {
    throw new Error('Project path must be a single-line absolute path');
  }
  if (!path.isAbsolute(val)) {
    throw new Error(`Project path must be absolute: ${val}`);
  }
  const resolved = path.resolve(val);
  return resolved.length > 1 ? resolved.replace(/\/+$/, '') : resolved;
}

function safeMatchesProjectKey(rawKey, key) {
  try {
    return normalizeProjectKey(rawKey) === key;
  } catch {
    return false;
  }
}

function removeProjectPresetAliases(projects, key) {
  let alias;
  for (const rawKey of Object.keys(projects)) {
    if (rawKey === key || !safeMatchesProjectKey(rawKey, key)) continue;
    if (isPlainObject(projects[rawKey])) alias = projects[rawKey];
    delete projects[rawKey];
  }
  return alias;
}

function normalizeStageMap(rawStages, { strict = false } = {}) {
  const result = emptyStageMap();
  if (!rawStages || typeof rawStages !== 'object') return result;
  for (const stage of PRESET_STAGES) {
    const entry = rawStages[stage];
    if (!entry || typeof entry !== 'object') continue;
    if (strict) {
      result[stage] = {
        model: sanitizeModelName(entry.model),
        effort: sanitizeEffort(entry.effort),
      };
    } else {
      let model = '';
      let effort = '';
      try {
        model = sanitizeModelName(entry.model);
      } catch {
        model = '';
      }
      try {
        effort = sanitizeEffort(entry.effort);
      } catch {
        effort = '';
      }
      result[stage] = { model, effort };
    }
  }
  return result;
}

export function readPresets(stateDir, env = process.env) {
  return readPresetsFile(resolvePresetsFile(stateDir, env));
}

function readPresetsFile(presetsFile) {
  const fallback = { version: 1, global: emptyStageMap(), projects: {} };
  if (!presetsFile) return fallback;
  try {
    const raw = JSON.parse(fs.readFileSync(presetsFile, 'utf8'));
    if (!isPlainObject(raw)) throw new Error('Invalid presets file: expected an object');
    const projects = {};
    if (raw.projects && typeof raw.projects === 'object') {
      for (const [rawKey, entry] of Object.entries(raw.projects)) {
        if (!entry || typeof entry !== 'object') continue;
        let key;
        try {
          key = normalizeProjectKey(rawKey);
        } catch {
          continue;
        }
        const label =
          typeof entry.label === 'string' && entry.label.trim()
            ? entry.label.trim().slice(0, 80)
            : path.basename(key) || key;
        projects[key] = {
          label,
          stages: normalizeStageMap(entry.stages, { strict: false }),
        };
      }
    }
    return {
      version: 1,
      global: normalizeStageMap(raw.global, { strict: false }),
      projects,
    };
  } catch {
    return fallback;
  }
}

function readRawPresetsFile(presetsFile) {
  const defaults = { version: 1, global: {}, projects: {} };
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(presetsFile, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return defaults;
    throw err;
  }
  if (!isPlainObject(raw)) throw new Error('Invalid presets file: expected an object');
  if (raw.version !== undefined && raw.version !== 1) {
    throw new Error(`Unsupported presets schema version: ${raw.version}`);
  }
  for (const section of ['global', 'projects']) {
    if (raw[section] !== undefined && !isPlainObject(raw[section])) {
      throw new Error(`Invalid presets file: ${section} must be an object`);
    }
  }
  return { ...defaults, ...raw };
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function normalizeProjectLabel(label, key) {
  return typeof label === 'string' && label.trim()
    ? label.trim().replace(/[\r\n\x00-\x1f]/g, ' ').slice(0, 80)
    : path.basename(key) || key;
}

function normalizeProjectPreset(entry, key) {
  if (!isPlainObject(entry)) {
    throw new Error(`Invalid project preset entry for ${key}`);
  }
  if (entry.stages !== undefined && !isPlainObject(entry.stages)) {
    throw new Error(`Invalid stages object for ${key}`);
  }
  return {
    label: normalizeProjectLabel(entry.label, key),
    stages: normalizeStageMap(entry.stages, { strict: true }),
  };
}

function normalizePresetsPayload(payload) {
  if (!isPlainObject(payload) || !isPlainObject(payload.global) || !isPlainObject(payload.projects)) {
    throw new Error('Invalid presets payload: global and projects objects are required');
  }
  const normalized = {
    version: 1,
    global: normalizeStageMap(payload.global, { strict: true }),
    projects: {},
  };
  for (const [rawKey, entry] of Object.entries(payload.projects)) {
    const key = normalizeProjectKey(rawKey);
    normalized.projects[key] = normalizeProjectPreset(entry, key);
  }
  return normalized;
}

function mutatePresets(stateDir, env, update) {
  const presetsFile = resolvePresetsFile(stateDir, env);
  if (!presetsFile) throw new Error('Presets file is disabled; cannot save presets');
  return updateJsonFile(presetsFile, 'presets', () => update(readRawPresetsFile(presetsFile)));
}

// Hold the lock across the read and patch so concurrent edits to different fields survive.
function updateJsonFile(file, label, getNext) {
  return withJsonLock(file, label, publish => {
    const next = getNext();
    publish(next);
    return next;
  });
}

function withJsonLock(file, label, action) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });

  const lock = `${file}.lock`;
  const candidate = fs.mkdtempSync(`${lock}.${process.pid}.`);
  const owner = path.basename(candidate);
  const staged = path.join(lock, owner);
  const deadline = Date.now() + 500;
  const retry = new Int32Array(new SharedArrayBuffer(4));
  try {
    // A nonempty directory cannot be replaced by rename. Each owner stages its write in
    // a unique file so reclaiming a stale owner also prevents its later commit.
    fs.writeFileSync(path.join(candidate, owner), '', { flag: 'wx', mode: 0o600 });
    while (true) {
      try {
        fs.renameSync(candidate, lock);
        break;
      } catch (err) {
        let windowsDirectoryConflict = false;
        if (process.platform === 'win32' && ['EACCES', 'EPERM', 'EISDIR'].includes(err.code)) {
          const lockStat = fs.statSync(lock, { throwIfNoEntry: false });
          windowsDirectoryConflict = !lockStat || lockStat.isDirectory();
        }
        if (err.code !== 'ENOTEMPTY' && err.code !== 'EEXIST' && !windowsDirectoryConflict) throw err;
      }
      if (Date.now() >= deadline) throw new Error(`Timed out waiting for ${label} lock: ${lock}`);
      try {
        for (const name of fs.readdirSync(lock)) {
          const entry = path.join(lock, name);
          const stat = fs.statSync(entry, { throwIfNoEntry: false });
          if (stat && Date.now() - stat.mtimeMs > 10_000) fs.rmSync(entry, { force: true });
        }
      } catch (err) {
        if (err.code !== 'ENOENT') throw err;
      }
      try { fs.rmdirSync(lock); } catch {}
      Atomics.wait(retry, 0, 0, 10);
    }
    // Keep the owner marker in place across publication and any subsequent removals.
    return action(value => {
      fs.writeFileSync(staged + '.tmp', `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
      const now = new Date();
      fs.utimesSync(staged, now, now); // Fails if another writer reclaimed this owner.
      fs.renameSync(staged + '.tmp', file);
    });
  } finally {
    fs.rmSync(staged + '.tmp', { force: true });
    fs.rmSync(candidate, { recursive: true, force: true });
    fs.rmSync(staged, { force: true });
    try {
      fs.rmdirSync(lock);
    } catch (err) {
      if (err.code !== 'ENOENT' && err.code !== 'ENOTEMPTY' && err.code !== 'EEXIST') throw err;
    }
  }
}

export function writePresets(stateDir, payload, env = process.env) {
  return mutatePresets(stateDir, env, () => normalizePresetsPayload(payload));
}

export function resetGlobalPresetsOnDisk(stateDir, env = process.env) {
  return mutatePresets(stateDir, env, (current) => ({ ...current, global: {} }));
}

export function saveGlobalPresetsOnDisk(stateDir, globalStages, env = process.env) {
  return mutatePresets(stateDir, env, (current) => {
    if (!isPlainObject(globalStages)) throw new Error('Invalid presets payload: global object is required');
    return { ...current, global: normalizeStageMap(globalStages, { strict: true }) };
  });
}

export function patchStageFieldOnDisk(stateDir, patch, env = process.env) {
  const { scope, projectPath, label, stage, field, value } = patch;
  if (scope !== 'global' && scope !== 'project') throw new Error('Invalid preset scope');
  if (!PRESET_STAGES.includes(stage)) throw new Error('Invalid preset stage');
  if (field !== 'model' && field !== 'effort') throw new Error('Invalid preset field');
  if (typeof value !== 'string') throw new Error('Preset field value must be a string');
  const normalizedValue = field === 'model' ? sanitizeModelName(value) : sanitizeEffort(value);

  return mutatePresets(stateDir, env, (current) => {
    let stages = current.global;
    if (scope === 'project') {
      const key = normalizeProjectKey(projectPath);
      const alias = removeProjectPresetAliases(current.projects, key);
      const existing = current.projects[key];
      const entry = isPlainObject(existing) ? existing : alias ?? { label: normalizeProjectLabel(label, key) };
      if (!isPlainObject(entry.stages)) entry.stages = {};
      current.projects[key] = entry;
      stages = entry.stages;
    }

    const entry = isPlainObject(stages[stage]) ? stages[stage] : {};
    entry[field] = normalizedValue;
    if (scope === 'global' && !entry.model && !entry.effort &&
        Object.keys(entry).every((key) => key === 'model' || key === 'effort')) {
      delete stages[stage];
    } else {
      stages[stage] = entry;
    }
    return current;
  });
}

export function addProjectPresetOnDisk(stateDir, projectPath, label, env = process.env) {
  return mutatePresets(stateDir, env, (current) => {
    const key = normalizeProjectKey(projectPath);
    const alias = removeProjectPresetAliases(current.projects, key);
    if (!isPlainObject(current.projects[key])) {
      current.projects[key] = alias ?? { label: normalizeProjectLabel(label, key), stages: {} };
    }
    return current;
  });
}

export function upsertProjectPresetOnDisk(stateDir, projectPath, projectEntry, env = process.env) {
  return mutatePresets(stateDir, env, (current) => {
    const key = normalizeProjectKey(projectPath);
    removeProjectPresetAliases(current.projects, key);
    current.projects[key] = normalizeProjectPreset(projectEntry, key);
    return current;
  });
}

export function removeProjectPresetOnDisk(stateDir, projectPath, env = process.env) {
  return mutatePresets(stateDir, env, (current) => {
    const key = normalizeProjectKey(projectPath);
    removeProjectPresetAliases(current.projects, key);
    delete current.projects[key];
    return current;
  });
}

export function getPresetsSnapshot(stateDir, env = process.env) {
  const presets = readPresets(stateDir, env);
  const listed = listRuns(stateDir, { limit: 100 }, env);
  const projectsMap = new Map();
  const catalogEntries = readCodexModelCatalog(env);
  const catalogMap = new Map();
  for (const entry of catalogEntries) {
    catalogMap.set(entry.slug, entry);
  }
  if (catalogMap.size === 0) {
    for (const slug of DEFAULT_MODELS) {
      catalogMap.set(slug, { slug, displayName: slug, efforts: DEFAULT_EFFORTS.slice() });
    }
  }

  const ensureModel = (slug) => {
    const clean = String(slug || '').trim();
    if (!clean || catalogMap.has(clean)) return;
    catalogMap.set(clean, { slug: clean, displayName: clean, efforts: DEFAULT_EFFORTS.slice() });
  };

  for (const [projPath, entry] of Object.entries(presets.projects)) {
    projectsMap.set(projPath, entry.label || path.basename(projPath) || projPath);
    for (const stage of PRESET_STAGES) {
      if (entry.stages?.[stage]?.model) ensureModel(entry.stages[stage].model);
    }
  }
  for (const stage of PRESET_STAGES) {
    if (presets.global?.[stage]?.model) ensureModel(presets.global[stage].model);
  }
  for (const run of listed.runs) {
    if (run.model) ensureModel(run.model);
    const dir = run.projectPath || run.cwd;
    if (!dir || !path.isAbsolute(dir)) continue;
    const key = dir.length > 1 ? dir.replace(/\/+$/, '') : dir;
    if (!projectsMap.has(key)) projectsMap.set(key, run.projectName || path.basename(key) || key);
  }

  const knownProjects = Array.from(projectsMap.entries()).map(([projPath, label]) => ({
    path: projPath,
    label,
    configured: Object.prototype.hasOwnProperty.call(presets.projects, projPath),
  }));

  const modelCatalog = Array.from(catalogMap.values());
  return {
    presetsFile: resolvePresetsFile(stateDir, env),
    stages: PRESET_STAGES,
    presets,
    knownProjects,
    modelCatalog,
    knownModels: modelCatalog.map((m) => m.slug),
  };
}

function normalizeWhitespace(text) {
  return String(text || '').trim().replace(/\s+/g, ' ');
}

export function isWrapperInvocationCommand(cmd) {
  const norm = normalizeWhitespace(cmd);
  if (!norm) return false;
  const idx = norm.search(/(?:^|\/)run_codex\.sh(?:\s|$)/);
  if (idx === -1) return false;
  const rawBefore = norm.slice(0, idx);
  if (!rawBefore) return true;
  // Strip optional leading `env [VAR=VAL ...]` and shell launcher (`/bin/bash -e ...`).
  const rest = rawBefore.replace(
    /^(?:(?:\/[^\s/]+)*\/)?(?:env\s+(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*)?(?:(?:\/[^\s/]+)*\/)?(?:ba|z|da|a)?sh(?:\s+-[A-Za-z-]+)*(?:\s+--)?\s+/,
    '',
  );
  if (!rest) return true;
  // Relative script path (e.g. "./skills/.../run_codex.sh" or "scripts/run_codex.sh"):
  // allow when it is a single path token with no whitespace (never matches "vim ./run_codex.sh").
  if (!rest.startsWith('/')) {
    return !/\s/.test(rest);
  }
  // Absolute path (may contain spaces in parent directories): verify script exists on disk.
  const candidate = rest.endsWith('/') ? `${rest}run_codex.sh` : `${rest}/run_codex.sh`;
  try {
    return fs.existsSync(candidate);
  } catch {
    return false;
  }
}

const C_LSTART_RE = /^[A-Z][a-z]{2}\s+[A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}\s+\d{4}$/;
const PS_ROW_RE = /^\s*(\d+)\s+(\S+)\s+([A-Z][a-z]{2}\s+[A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}\s+\d{4})\s+([\s\S]+)$/;
const PS_LSTART_ROW_RE = /^\s*(\d+)\s+([\s\S]+)$/;
const DEAD_PROC_STATE_RE = /^[ZX]/i;

function runPsCommand(args, env) {
  try {
    const stdout = execFileSync('ps', args, {
      encoding: 'utf8',
      timeout: 2000,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 'ok', stdout };
  } catch (err) {
    if (!err?.code && !err?.signal && err?.status === 1 && !String(err.stderr || '').trim()) {
      return { status: 'empty', stdout: '' };
    }
    return { status: 'unavailable', stdout: '' };
  }
}

function classifyLegacyStartTimeMode(expectedStartTime) {
  const want = normalizeWhitespace(expectedStartTime);
  if (!want || want.endsWith(' UTC')) return '';
  return C_LSTART_RE.test(want) ? 'c-local' : 'native';
}

export function snapshotProcesses(
  pids,
  { runPs = runPsCommand, legacyTimeModes = null, strict = false } = {},
) {
  const checkedPids = new Set();
  const livePids = [];
  for (const rawPid of pids) {
    if (!Number.isInteger(rawPid)) continue;
    if (checkedPids.has(rawPid)) continue;
    checkedPids.add(rawPid);
    if (rawPid > 1 && rawPid !== process.pid && isProcessAlive(rawPid)) {
      livePids.push(rawPid);
    }
  }
  const entries = new Map();
  if (livePids.length === 0) {
    return { status: 'ok', entries, checkedPids, strict };
  }

  const baseEnv = { ...process.env, LC_ALL: 'C', TZ: 'UTC' };
  const res = runPs(['-ww', '-p', livePids.join(','), '-o', 'pid=,state=,lstart=,command='], baseEnv);
  if (res.status === 'unavailable') {
    return { status: 'unavailable', entries, checkedPids, strict };
  }
  if (res.status === 'empty') {
    return { status: 'ok', entries, checkedPids, strict };
  }

  for (const line of String(res.stdout || '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = PS_ROW_RE.exec(line);
    if (!match) {
      return { status: 'unavailable', entries: new Map(), checkedPids, strict };
    }
    const pid = Number(match[1]);
    entries.set(pid, {
      state: match[2],
      utcStartTime: `${normalizeWhitespace(match[3])} UTC`,
      legacyStartTimes: { 'c-local': null, native: null },
      legacyUnavailable: { 'c-local': false, native: false },
      command: match[4].trim(),
    });
  }

  if (legacyTimeModes && legacyTimeModes.size > 0) {
    const groups = { 'c-local': [], native: [] };
    for (const [pid, rawModes] of legacyTimeModes.entries()) {
      const entry = entries.get(pid);
      if (!entry || DEAD_PROC_STATE_RE.test(entry.state) || !isWrapperInvocationCommand(entry.command)) {
        continue;
      }
      const modes = typeof rawModes === 'string' ? [rawModes] : rawModes;
      for (const mode of modes || []) {
        if ((mode === 'c-local' || mode === 'native') && !groups[mode].includes(pid)) {
          groups[mode].push(pid);
        }
      }
    }
    for (const mode of ['c-local', 'native']) {
      if (groups[mode].length === 0) continue;
      const env = mode === 'c-local' ? { ...process.env, LC_ALL: 'C' } : process.env;
      const legacyRes = runPs(['-ww', '-p', groups[mode].join(','), '-o', 'pid=,lstart='], env);
      if (legacyRes.status === 'unavailable') {
        for (const pid of groups[mode]) {
          const entry = entries.get(pid);
          if (entry) entry.legacyUnavailable[mode] = true;
        }
        continue;
      }
      if (legacyRes.status === 'empty') {
        for (const pid of groups[mode]) entries.delete(pid);
        continue;
      }
      const seen = new Set();
      let malformed = false;
      for (const line of String(legacyRes.stdout || '').split(/\r?\n/)) {
        if (!line.trim()) continue;
        const match = PS_LSTART_ROW_RE.exec(line);
        if (!match) {
          malformed = true;
          break;
        }
        const pid = Number(match[1]);
        seen.add(pid);
        const entry = entries.get(pid);
        if (entry) entry.legacyStartTimes[mode] = normalizeWhitespace(match[2]);
      }
      if (malformed) {
        for (const pid of groups[mode]) {
          const entry = entries.get(pid);
          if (entry) {
            entry.legacyStartTimes[mode] = null;
            entry.legacyUnavailable[mode] = true;
          }
        }
        continue;
      }
      for (const pid of groups[mode]) {
        if (!seen.has(pid)) entries.delete(pid);
      }
    }
  }

  return { status: 'ok', entries, checkedPids, strict };
}

function collectProcessSnapshot(records, { runPs = runPsCommand, strict = false } = {}) {
  const pids = [];
  const legacyTimeModes = new Map();
  for (const record of records) {
    if (!record || String(record.status || 'unknown') !== 'running') continue;
    if (Number.isInteger(record.wrapperPid)) {
      pids.push(record.wrapperPid);
      const mode = classifyLegacyStartTimeMode(record.wrapperStartTime);
      if (mode) {
        let modes = legacyTimeModes.get(record.wrapperPid);
        if (!modes) {
          modes = new Set();
          legacyTimeModes.set(record.wrapperPid, modes);
        }
        modes.add(mode);
      }
    } else if (Number.isInteger(record.childPid)) {
      pids.push(record.childPid);
    }
  }
  return snapshotProcesses(pids, { runPs, legacyTimeModes, strict });
}

export function inspectRunWrapperProcess(
  pid,
  { expectedStartTime = '', snapshot = null, runPs = runPsCommand } = {},
) {
  if (!Number.isInteger(pid) || pid <= 0) return 'dead';
  if (pid === 1 || pid === process.pid) return 'mismatch';
  if (!isProcessAlive(pid)) return 'dead';

  const want = normalizeWhitespace(expectedStartTime);
  const legacyMode = classifyLegacyStartTimeMode(want);

  let snap = snapshot;
  if (snap) {
    if (snap.checkedPids && !snap.checkedPids.has(pid)) {
      if (snap.strict) return 'unavailable';
      snap = null;
    }
  }
  if (!snap) {
    const legacyTimeModes = legacyMode ? new Map([[pid, new Set([legacyMode])]]) : null;
    snap = snapshotProcesses([pid], { runPs, legacyTimeModes });
  }
  if (snap.status === 'unavailable') return 'unavailable';

  let entry = snap.entries.get(pid);
  if (!entry || DEAD_PROC_STATE_RE.test(entry.state)) return 'dead';
  if (!isWrapperInvocationCommand(entry.command)) return 'mismatch';

  if (want) {
    if (want.endsWith(' UTC')) {
      if (!entry.utcStartTime || entry.utcStartTime !== want) return 'mismatch';
    } else {
      if (entry.legacyUnavailable?.[legacyMode]) return 'unavailable';
      let actual = entry.legacyStartTimes?.[legacyMode] ?? null;
      if (actual === null) {
        if (snap.strict) return 'unavailable';
        const refetched = snapshotProcesses([pid], {
          runPs,
          legacyTimeModes: new Map([[pid, new Set([legacyMode])]]),
        });
        if (refetched.status === 'unavailable') return 'unavailable';
        entry = refetched.entries.get(pid);
        if (!entry || DEAD_PROC_STATE_RE.test(entry.state)) return 'dead';
        if (!isWrapperInvocationCommand(entry.command)) return 'mismatch';
        if (entry.legacyUnavailable?.[legacyMode]) return 'unavailable';
        actual = entry.legacyStartTimes?.[legacyMode] ?? null;
        if (actual === null) return 'unavailable';
      }
      if (!actual || actual !== want) return 'mismatch';
    }
  }
  return 'match';
}

export function stopRun(stateDir, runId, { verifyProcess, processSnapshot = null } = {}) {
  if (!stateDir || typeof runId !== 'string' || !RUN_ID_RE.test(runId)) {
    return { stopped: false, reason: 'invalid_run_id' };
  }
  const filePath = path.join(stateDir, `${runId}.json`);
  const record = readJsonRecord(filePath);
  if (!record || record.version !== 1 || record.runId !== runId) {
    return { stopped: false, reason: 'not_found' };
  }
  const rawStatus = String(record.status || 'unknown');
  if (rawStatus !== 'running') {
    return { stopped: false, reason: 'not_running', status: rawStatus };
  }
  const pid = Number.isInteger(record.wrapperPid) && record.wrapperPid > 0 ? record.wrapperPid : null;
  if (!pid) {
    const effectiveStatus = deriveEffectiveStatus(record, { verifyProcess, processSnapshot });
    if (effectiveStatus !== 'running') {
      return { stopped: false, reason: 'not_running', status: effectiveStatus };
    }
    return { stopped: false, reason: 'process_mismatch' };
  }
  const expectedStartTime = typeof record.wrapperStartTime === 'string' ? record.wrapperStartTime : '';
  if (typeof verifyProcess === 'function') {
    if (!isProcessAlive(pid)) {
      return { stopped: false, reason: 'not_running', status: 'stale' };
    }
    if (!verifyProcess(pid, { expectedStartTime })) {
      return { stopped: false, reason: 'process_mismatch' };
    }
  } else {
    const verdict = inspectRunWrapperProcess(pid, { expectedStartTime, snapshot: processSnapshot });
    if (verdict === 'dead') {
      return { stopped: false, reason: 'not_running', status: 'stale' };
    }
    if (verdict !== 'match') {
      return { stopped: false, reason: 'process_mismatch' };
    }
  }
  try {
    process.kill(pid, 'SIGTERM');
    return { stopped: true, pid };
  } catch (err) {
    if (err && err.code === 'ESRCH') {
      return { stopped: false, reason: 'not_running', status: 'stale' };
    }
    return { stopped: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

export function readUiPrefs(stateDir, forUpdate = false) {
  const prefsFile = stateSibling(stateDir, 'ui-prefs.json');
  const prefs = { locale: '', designDirector: 'auto' };
  if (!prefsFile) return prefs;
  try {
    const raw = JSON.parse(fs.readFileSync(prefsFile, 'utf8'));
    for (const [key, values] of Object.entries(UI_PREF_VALUES)) {
      if (values.includes(raw?.[key])) prefs[key] = raw[key];
    }
  } catch (err) {
    if (forUpdate && err.code !== 'ENOENT' && !(err instanceof SyntaxError)) throw err;
  }
  return prefs;
}

export function writeUiPrefs(stateDir, patch) {
  if (!isPlainObject(patch) || !Object.keys(patch).length) throw new Error('Provide locale or designDirector');
  for (const [key, value] of Object.entries(patch)) {
    if (!Object.hasOwn(UI_PREF_VALUES, key)) throw new Error('Unknown UI preference');
    if (!UI_PREF_VALUES[key].includes(value)) throw new Error(`Unsupported ${key}: ${value}`);
  }
  const prefsFile = stateSibling(stateDir, 'ui-prefs.json');
  if (!prefsFile) {
    if (Object.hasOwn(patch, 'designDirector')) throw new Error('Cannot save designDirector: preference storage is disabled');
    return readUiPrefs(stateDir);
  }
  return updateJsonFile(prefsFile, 'preferences', () => ({ ...readUiPrefs(stateDir, true), ...patch }));
}

export function resolveStateDir(env = process.env) {
  if (Object.prototype.hasOwnProperty.call(env, 'CODEX_WORKER_STATE_DIR')) {
    const raw = String(env.CODEX_WORKER_STATE_DIR || '').trim();
    return disabledStorage(raw) ? '' : checkedPath(raw);
  }
  const xdgState = String(env.XDG_STATE_HOME || '').trim();
  if (xdgState) {
    return checkedPath(`${xdgState}/codex-worker/runs`);
  }
  const home = String(env.HOME || os.homedir() || '').trim();
  if (!home) return '';
  return checkedPath(`${home}/.local/state/codex-worker/runs`);
}

export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    if (err && err.code === 'EPERM') return true;
    return false;
  }
}

function deriveEffectiveStatus(record, { verifyProcess, processSnapshot = null } = {}) {
  const rawStatus = String(record.status || 'unknown');
  if (rawStatus !== 'running') return rawStatus;
  if (Number.isInteger(record.wrapperPid)) {
    const expectedStartTime = typeof record.wrapperStartTime === 'string' ? record.wrapperStartTime : '';
    if (typeof verifyProcess === 'function') {
      return verifyProcess(record.wrapperPid, { expectedStartTime }) ? 'running' : 'stale';
    }
    const verdict = inspectRunWrapperProcess(record.wrapperPid, {
      expectedStartTime,
      snapshot: processSnapshot,
    });
    return verdict === 'match' || verdict === 'unavailable' ? 'running' : 'stale';
  }
  // Legacy records without wrapperPid only carry childPid (which is codex, not run_codex.sh).
  if (Number.isInteger(record.childPid)) {
    const childPid = record.childPid;
    if (childPid <= 1 || childPid === process.pid || !isProcessAlive(childPid)) {
      return 'stale';
    }
    if (typeof verifyProcess === 'function') {
      return verifyProcess(childPid, { expectedStartTime: '' }) ? 'running' : 'stale';
    }
    let snap = processSnapshot;
    if (snap && snap.checkedPids && !snap.checkedPids.has(childPid)) {
      if (snap.strict) return 'running';
      snap = null;
    }
    if (!snap) snap = snapshotProcesses([childPid]);
    if (snap.status === 'unavailable') return 'running';
    const entry = snap.entries.get(childPid);
    if (!entry || DEAD_PROC_STATE_RE.test(entry.state)) return 'stale';
    return 'running';
  }
  return 'running';
}

function computeDurationMs(record, effectiveStatus, nowMs, logMtimeMs = null) {
  const startMs = Date.parse(record.startedAt || '');
  if (!Number.isFinite(startMs)) return null;
  if (effectiveStatus === 'running') {
    return Math.max(0, nowMs - startMs);
  }
  const endMs = Date.parse(record.finishedAt || record.updatedAt || '');
  if (effectiveStatus === 'stale' && Number.isFinite(logMtimeMs) && logMtimeMs > startMs) {
    return Math.max(0, logMtimeMs - startMs);
  }
  if (!Number.isFinite(endMs)) return null;
  return Math.max(0, endMs - startMs);
}

function pickTitle(record, projectName) {
  const label = String(record.label || '').trim();
  if (label) return label;
  const preview = String(record.promptPreview || '').trim();
  if (preview) return preview;
  const mode = String(record.mode || 'exec').trim();
  return projectName ? `${mode} · ${projectName}` : `codex ${mode}`;
}

function buildRunSummary(record, nowMs, load, includeDetail = false, liveness = {}) {
  const effectiveStatus = deriveEffectiveStatus(record, liveness);
  const log = load(record, effectiveStatus, includeDetail);
  const parsed = log.parsed ?? parseCodexLog({});

  const effectiveCwd = parsed.header.workdir || record.cwd || '';
  const effectiveModel = record.model || parsed.header.model || '';
  const effectiveEffort = record.effort || parsed.header.effort || '';
  const effectiveSandbox = parsed.header.sandbox || record.sandbox || '';
  const effectiveSession = record.sessionId || parsed.header.sessionId || '';
  const effectiveTokens =
    typeof record.tokensUsed === 'number' ? record.tokensUsed : parsed.tokensUsed;

  const projectPath = (typeof record.projectPath === 'string' && record.projectPath) || effectiveCwd;
  const projectName = projectPath === '(session default)' ? '' : path.basename(projectPath);

  const conversationId = String(record.conversationId || '').trim();
  const conversationTitle = String(record.conversationTitle || '').trim();
  const taskName = String(record.task || '').trim();

  let groupKind = 'project';
  let groupKey = projectPath ? `project:${projectPath}` : 'project:unknown';
  let groupTitle = projectName || projectPath || 'Workspace';

  if (taskName) {
    groupKind = 'task';
    groupKey = `task:${taskName}`;
    groupTitle = taskName;
  } else if (conversationId) {
    groupKind = 'conversation';
    groupKey = `conv:${conversationId}`;
    groupTitle = conversationTitle || projectName || `Session ${conversationId.slice(0, 8)}`;
  }

  let failureReason = '';
  let activity = log.parsed?.currentActivity ?? '';
  if (effectiveStatus === 'running') {
    activity = parsed.currentActivity;
  } else if (effectiveStatus === 'ok') {
    activity =
      parsed.editedFiles.length > 0
        ? `Completed · ${parsed.editedFiles.length} file${parsed.editedFiles.length === 1 ? '' : 's'} touched`
        : parsed.commandCount > 0
          ? `Completed · ${parsed.commandCount} command${parsed.commandCount === 1 ? '' : 's'} ran`
          : 'Completed';
  } else if (effectiveStatus === 'interrupted') {
    activity = `Interrupted (exit ${record.exitCode ?? '—'})`;
  } else if (effectiveStatus === 'failed') {
    if (!Object.hasOwn(record, 'failureReason')) {
      failureReason = detectFailureReason(parsed.tailLines);
    } else if (typeof record.failureReason === 'string') {
      failureReason = record.failureReason.trim();
    }
    activity = failureReason === 'quota'
      ? 'Quota / rate limit reached'
      : `Failed (exit ${record.exitCode ?? '—'})`;
  } else if (effectiveStatus === 'stale') {
    activity = 'Stopped unexpectedly (no live process)';
  }

  return {
    summary: {
      runId: record.runId,
      title: pickTitle(record, projectName),
      label: record.label || '',
      promptPreview: record.promptPreview || '',
      mode: record.mode || 'exec',
      stage: record.stage || '',
      role: typeof record.role === 'string' ? record.role : '',
      roleSource: typeof record.roleSource === 'string' ? record.roleSource : '',
      model: effectiveModel,
      effort: effectiveEffort,
      sandbox: effectiveSandbox,
      cwd: effectiveCwd,
      projectPath,
      projectName,
      task: taskName,
      conversationId,
      conversationTitle,
      groupKey,
      groupTitle,
      groupKind,
      sessionId: effectiveSession,
      status: effectiveStatus,
      failureReason,
      phase: effectiveStatus === 'running' ? parsed.phase : effectiveStatus,
      exitCode: record.exitCode ?? null,
      tokensUsed: effectiveTokens,
      commandCount: parsed.commandCount,
      editedFileCount: parsed.editedFiles.length,
      currentActivity: activity,
      startedAt: record.startedAt || '',
      finishedAt: record.finishedAt || null,
      durationMs: computeDurationMs(record, effectiveStatus, nowMs, log.mtimeMs),
    },
    detail: log.detail,
  };
}

export function countActivePresets(presets) {
  let count = 0;
  for (const stage of PRESET_STAGES) {
    const g = presets?.global?.[stage];
    if (g?.model || g?.effort) count += 1;
  }
  for (const entry of Object.values(presets?.projects || {})) {
    for (const stage of PRESET_STAGES) {
      const s = entry?.stages?.[stage];
      if (s?.model || s?.effort) count += 1;
    }
  }
  return count;
}

export function listRuns(stateDir, options = {}, env = options.env ?? process.env) {
  const listed = readRunList(stateDir, options);
  const presets = readPresets(stateDir, env);
  listed.activePresetCount = countActivePresets(presets);
  listed.role = roleSummary(stateDir, presets, listed.runs, env, options.cwd);
  return listed;
}

function readRunList(
  stateDir,
  { limit = DEFAULT_LIMIT, nowMs = Date.now(), verifyProcess, processSnapshot = null },
) {
  const result = {
    stateDir,
    updatedAt: new Date(nowMs).toISOString(),
    prefs: readUiPrefs(stateDir),
    counts: { total: 0, running: 0, ok: 0, failed: 0, other: 0 },
    runs: [],
  };
  if (!stateDir || !fs.existsSync(stateDir)) return result;

  const { records, load } = readRunLogs(stateDir);
  const snapshot =
    typeof verifyProcess === 'function'
      ? null
      : processSnapshot ?? collectProcessSnapshot(records.values());
  const liveness = { verifyProcess, processSnapshot: snapshot };

  const summaries = [];
  for (const record of records.values()) {
    summaries.push(buildRunSummary(record, nowMs, load, false, liveness).summary);
  }

  summaries.sort((a, b) => {
    const aRunning = a.status === 'running' ? 0 : 1;
    const bRunning = b.status === 'running' ? 0 : 1;
    if (aRunning !== bRunning) return aRunning - bRunning;
    return String(b.startedAt).localeCompare(String(a.startedAt));
  });

  for (const item of summaries) {
    result.counts.total += 1;
    if (item.status === 'running') result.counts.running += 1;
    else if (item.status === 'ok') result.counts.ok += 1;
    else if (item.status === 'failed') result.counts.failed += 1;
    else result.counts.other += 1;
  }

  const clampedLimit = Math.max(1, Math.min(200, Number(limit) || DEFAULT_LIMIT));
  result.runs = summaries.slice(0, clampedLimit);
  return result;
}

export function getRunDetail(
  stateDir,
  runId,
  { nowMs = Date.now(), verifyProcess, processSnapshot = null } = {},
) {
  if (!stateDir || typeof runId !== 'string' || !RUN_ID_RE.test(runId)) {
    return null;
  }
  const { records, load } = readRunLogs(stateDir);
  const record = records.get(`${runId}.json`);
  if (!record) return null;
  const { summary, detail } = buildRunSummary(record, nowMs, load, true, {
    verifyProcess,
    processSnapshot,
  });
  return { ...summary, ...detail };
}

function precollectRunningSnapshot(stateDir, allowedIds = null) {
  const runningRecords = [];
  let names;
  try {
    names = fs.readdirSync(stateDir);
  } catch {
    return snapshotProcesses([], { strict: true });
  }
  for (const name of names) {
    if (name.startsWith('.') || !name.endsWith('.json')) continue;
    let record;
    try {
      record = readJsonRecord(path.join(stateDir, name));
    } catch {
      continue;
    }
    if (!record || String(record.status || '') !== 'running') continue;
    if (allowedIds && !allowedIds.has(record.runId)) continue;
    runningRecords.push(record);
  }
  return collectProcessSnapshot(runningRecords, { strict: true });
}

export function clearFinishedRuns(
  stateDir,
  { runIds, verifyProcess, processSnapshot = null } = {},
) {
  if (!stateDir || !fs.existsSync(stateDir)) {
    return { removed: 0, kept: 0 };
  }
  const allowedIds = Array.isArray(runIds)
    ? new Set(runIds.filter((id) => typeof id === 'string' && id.length > 0))
    : null;
  // Probe live wrapper PIDs before acquiring the short-lived JSON lock so clearFinishedRuns
  // never blocks the lock on synchronous ps subprocesses. Any running PID spawned after this
  // snapshot is treated conservatively as active (strict: true) and skipped.
  const snapshot =
    typeof verifyProcess === 'function'
      ? null
      : processSnapshot
        ? { ...processSnapshot, strict: true }
        : precollectRunningSnapshot(stateDir, allowedIds);
  const liveness = { verifyProcess, processSnapshot: snapshot };
  const clearableStatuses = new Set(['ok', 'failed', 'interrupted', 'stale']);
  return clearRunRecords(stateDir, withJsonLock, record =>
    (!allowedIds || allowedIds.has(record.runId))
    && clearableStatuses.has(deriveEffectiveStatus(record, liveness)),
  );
}
